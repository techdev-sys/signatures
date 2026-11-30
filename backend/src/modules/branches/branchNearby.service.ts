import { branchRoutingByCode } from '../../config/branchRouting.js';
import { supabase } from '../../database/supabase.js';
import { distanceInKilometres, type DeliveryLocation } from './branchAssignment.service.js';

/*
 * Time estimates. These are rough, explainable numbers, not promises:
 * - kitchen time starts at BASE_PREP_MINUTES and grows with the orders the
 *   branch is already cooking (confirmed or preparing), up to a cap;
 * - travel uses the straight-line distance stretched by ROAD_FACTOR (roads
 *   are never straight) at the branch's configured average speed;
 * - HANDOVER_MINUTES covers the driver collecting the order.
 */
const BASE_PREP_MINUTES = 15;
const MINUTES_PER_QUEUED_ORDER = 3;
const MAX_PREP_MINUTES = 60;
const ROAD_FACTOR = 1.3;
const HANDOVER_MINUTES = 5;

export type DishStatus = 'available' | 'sold_out' | 'not_on_menu';

export type NearbyBranch = {
  id: string;
  code: string;
  name: string;
  address: string | null;
  city: string | null;
  phone: string | null;
  isOpen: boolean;
  acceptingOrders: boolean;
  latitude: number | null;
  longitude: number | null;
  serviceRadiusKm: number | null;
  /** Straight-line distance, one decimal. Null when the branch has no map position. */
  distanceKm: number | null;
  /** True when the customer's location is inside the branch's delivery radius. */
  delivers: boolean;
  /** Only present when a dish was asked about. */
  dishStatus?: DishStatus;
  prepMinutes: number;
  /** Kitchen + handover + travel. Null when the branch can't deliver there. */
  deliveryMinutes: number | null;
  /** When a collection order would be ready. */
  pickupMinutes: number;
};

export type NearbyResult = {
  branches: NearbyBranch[];
  /** Code of the branch we suggest, or null when none can serve this request. */
  recommendedCode: string | null;
  /** How the recommended branch would serve the customer. */
  recommendedFor: 'delivery' | 'pickup' | null;
};

const normalise = (value: string) => value.trim().toLocaleLowerCase();

export async function findNearbyBranches(
  here: DeliveryLocation,
  dish?: string,
): Promise<NearbyResult> {
  const { data: branches, error } = await supabase
    .from('branches')
    .select('id, code, name, address, city, phone, is_open, accepting_orders');
  if (error) throw new Error(`Failed to load branches: ${error.message}`);

  const branchIds = (branches ?? []).map((branch) => branch.id);

  // Orders each kitchen is working on right now (counts only).
  const queue = new Map<string, number>();
  if (branchIds.length) {
    const { data: active, error: queueError } = await supabase
      .from('orders')
      .select('branch_id')
      .in('branch_id', branchIds)
      .in('status', ['confirmed', 'preparing']);
    if (queueError) throw new Error(`Failed to load kitchen queues: ${queueError.message}`);
    for (const order of active ?? []) {
      queue.set(order.branch_id, (queue.get(order.branch_id) ?? 0) + 1);
    }
  }

  // Which branches carry the dish, matched by name like the rest of the app.
  const dishByBranch = new Map<string, DishStatus>();
  const wanted = dish ? normalise(dish) : null;
  if (wanted && branchIds.length) {
    const { data: items, error: menuError } = await supabase
      .from('menu_items')
      .select('branch_id, name, is_available')
      .in('branch_id', branchIds);
    if (menuError) throw new Error(`Failed to check menus: ${menuError.message}`);
    for (const item of items ?? []) {
      if (!item.branch_id || normalise(item.name) !== wanted) continue;
      if (item.is_available) dishByBranch.set(item.branch_id, 'available');
      else if (!dishByBranch.has(item.branch_id)) dishByBranch.set(item.branch_id, 'sold_out');
    }
  }

  const result: NearbyBranch[] = (branches ?? []).map((branch) => {
    const routing = branchRoutingByCode[branch.code];
    const distanceKm = routing ? distanceInKilometres(here, routing) : null;
    const delivers = routing !== undefined && distanceKm !== null && distanceKm <= routing.serviceRadiusKm;
    const prepMinutes = Math.min(
      MAX_PREP_MINUTES,
      BASE_PREP_MINUTES + (queue.get(branch.id) ?? 0) * MINUTES_PER_QUEUED_ORDER,
    );
    const travelMinutes = routing && distanceKm !== null
      ? Math.max(1, Math.ceil(((distanceKm * ROAD_FACTOR) / routing.averageTravelSpeedKph) * 60))
      : null;

    return {
      id: branch.id,
      code: branch.code,
      name: branch.name,
      address: branch.address,
      city: branch.city,
      phone: branch.phone,
      isOpen: branch.is_open,
      acceptingOrders: branch.accepting_orders,
      latitude: routing?.latitude ?? null,
      longitude: routing?.longitude ?? null,
      serviceRadiusKm: routing?.serviceRadiusKm ?? null,
      distanceKm: distanceKm === null ? null : Number(distanceKm.toFixed(1)),
      delivers,
      ...(wanted ? { dishStatus: dishByBranch.get(branch.id) ?? 'not_on_menu' } : {}),
      prepMinutes,
      deliveryMinutes: delivers && travelMinutes !== null ? prepMinutes + HANDOVER_MINUTES + travelMinutes : null,
      pickupMinutes: prepMinutes,
    };
  });

  // Fastest delivery first, then nearest; unmapped branches last.
  result.sort((a, b) =>
    (a.deliveryMinutes ?? Infinity) - (b.deliveryMinutes ?? Infinity)
    || (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity)
    || a.name.localeCompare(b.name));

  const canServe = (branch: NearbyBranch) =>
    branch.isOpen && branch.acceptingOrders && (!wanted || branch.dishStatus === 'available');

  const forDelivery = result.find((branch) => canServe(branch) && branch.delivers);
  if (forDelivery) {
    return { branches: result, recommendedCode: forDelivery.code, recommendedFor: 'delivery' };
  }

  // Nobody delivers there: suggest the nearest branch to collect from.
  const forPickup = result
    .filter((branch) => canServe(branch) && branch.distanceKm !== null)
    .sort((a, b) => a.distanceKm! - b.distanceKm!)[0];

  return {
    branches: result,
    recommendedCode: forPickup?.code ?? null,
    recommendedFor: forPickup ? 'pickup' : null,
  };
}
