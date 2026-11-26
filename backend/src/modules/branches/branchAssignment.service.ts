import { branchRoutingByCode } from '../../config/branchRouting.js';
import { supabase } from '../../database/supabase.js';

export type DeliveryLocation = {
  latitude: number;
  longitude: number;
};

export type BranchAssignmentItem = {
  itemName: string;
  quantity: number;
};

export type RecommendedBranch = {
  id: string;
  name: string;
  code: string;
  address: string | null;
  city: string | null;
  distanceKm: number;
  estimatedTravelMinutes: number;
};

function toRadians(value: number) {
  return (value * Math.PI) / 180;
}

export function distanceInKilometres(
  from: DeliveryLocation,
  to: DeliveryLocation,
) {
  const earthRadiusKm = 6371;
  const latitudeDelta = toRadians(
    to.latitude - from.latitude,
  );
  const longitudeDelta = toRadians(
    to.longitude - from.longitude,
  );
  const fromLatitude = toRadians(from.latitude);
  const toLatitude = toRadians(to.latitude);

  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(fromLatitude) *
      Math.cos(toLatitude) *
      Math.sin(longitudeDelta / 2) ** 2;

  return (
    2 *
    earthRadiusKm *
    Math.asin(Math.sqrt(haversine))
  );
}

function normaliseItemName(value: string) {
  return value.trim().toLocaleLowerCase();
}

export async function recommendBranchForOrder(
  deliveryLocation: DeliveryLocation,
  items: BranchAssignmentItem[],
) {
  const requestedItemNames = [
    ...new Set(
      items
        .filter((item) => item.quantity > 0)
        .map((item) => normaliseItemName(item.itemName)),
    ),
  ];

  if (requestedItemNames.length === 0) {
    throw new Error(
      'At least one cart item is required to select a branch',
    );
  }

  const { data: branches, error: branchError } =
    await supabase
      .from('branches')
      .select(`
        id,
        name,
        code,
        address,
        city,
        is_open,
        accepting_orders
      `)
      .eq('is_open', true)
      .eq('accepting_orders', true);

  if (branchError) {
    throw new Error(
      `Failed to load branches: ${branchError.message}`,
    );
  }

  const serviceableBranches = (branches ?? [])
    .map((branch) => {
      const routing = branchRoutingByCode[branch.code];

      if (!routing) {
        return null;
      }

      const distanceKm = distanceInKilometres(
        deliveryLocation,
        routing,
      );

      if (distanceKm > routing.serviceRadiusKm) {
        return null;
      }

      return {
        ...branch,
        distanceKm,
        estimatedTravelMinutes: Math.max(
          1,
          Math.ceil(
            (distanceKm /
              routing.averageTravelSpeedKph) *
              60,
          ),
        ),
      };
    })
    .filter(
      (
        branch,
      ): branch is NonNullable<typeof branch> =>
        branch !== null,
    );

  if (serviceableBranches.length === 0) {
    throw new Error(
      'No Signatures branch currently serves this delivery location',
    );
  }

  const { data: menuItems, error: menuError } =
    await supabase
      .from('menu_items')
      .select('id, branch_id, name, is_available')
      .in(
        'branch_id',
        serviceableBranches.map((branch) => branch.id),
      );

  if (menuError) {
    throw new Error(
      `Failed to check menu availability: ${menuError.message}`,
    );
  }

  const availableNamesByBranch = new Map<
    string,
    Set<string>
  >();

  for (const menuItem of menuItems ?? []) {
    if (!menuItem.branch_id || !menuItem.is_available) {
      continue;
    }

    const availableNames =
      availableNamesByBranch.get(menuItem.branch_id) ??
      new Set<string>();

    availableNames.add(normaliseItemName(menuItem.name));
    availableNamesByBranch.set(
      menuItem.branch_id,
      availableNames,
    );
  }

  const rankedBranches: RecommendedBranch[] =
    serviceableBranches
      .filter((branch) => {
        const availableNames =
          availableNamesByBranch.get(branch.id) ??
          new Set<string>();

        return requestedItemNames.every((itemName) =>
          availableNames.has(itemName),
        );
      })
      .sort(
        (left, right) =>
          left.estimatedTravelMinutes -
            right.estimatedTravelMinutes ||
          left.distanceKm - right.distanceKm,
      )
      .map((branch) => ({
        id: branch.id,
        name: branch.name,
        code: branch.code,
        address: branch.address,
        city: branch.city,
        distanceKm: Number(branch.distanceKm.toFixed(1)),
        estimatedTravelMinutes:
          branch.estimatedTravelMinutes,
      }));

  if (rankedBranches.length === 0) {
    throw new Error(
      'No open branch can fulfil every item in this cart',
    );
  }

  return {
    selected: rankedBranches[0],
    alternatives: rankedBranches.slice(1),
  };
}
