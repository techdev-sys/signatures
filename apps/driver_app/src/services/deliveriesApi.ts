import { API_URL } from './apiConfig';
import { driverAuthenticatedFetch } from './driverAuthApi';

export type ApiOrderItem = {
  id: string;
  quantity: number;
  item_name: string;
  variant_name: string | null;
  unit_price: number | string;
  total_price: number | string;
};

export type ApiBranch = {
  id: string;
  name: string;
  address: string;
};

export type ApiDeliveryOrder = {
  order_number: string;
  customer_name: string;
  customer_phone: string | null;
  delivery_address: string | null;
  total: number | string;
  payment_method: string | null;
  created_at: string;
  branch_id: string;

  branches: ApiBranch;

  order_items: ApiOrderItem[];
};

export type ApiDelivery = {
  id: string;
  order_id: string;
  driver_id: string | null;

  status: string;

  delivery_address: string;

  distance_km: number | null;
  estimated_minutes: number | null;

  earnings: number | string;

  created_at: string;
  accepted_at?: string | null;
  picked_up_at?: string | null;
  delivered_at?: string | null;

  orders: ApiDeliveryOrder;
};

export type ApiDriver = {
  id: string;
  driver_code: string;
  full_name: string;
  branch_id: string;
  is_online: boolean;
  status: string;
};

type AvailableDeliveriesResponse = {
  success: boolean;
  count: number;

  driver: ApiDriver;

  data: ApiDelivery[];
};

export async function getAvailableDeliveries(): Promise<AvailableDeliveriesResponse> {
  const response = await driverAuthenticatedFetch(
    `${API_URL}/deliveries/available`,
  );

  const data =
    (await response.json()) as AvailableDeliveriesResponse;

  if (!response.ok || !data.success) {
    throw new Error(
      'Failed to load available deliveries',
    );
  }

  return data;
}

export async function getActiveDeliveries(): Promise<AvailableDeliveriesResponse> {
  const response = await driverAuthenticatedFetch(
    `${API_URL}/deliveries/active`,
  );

  const data =
    (await response.json()) as AvailableDeliveriesResponse;

  if (!response.ok || !data.success) {
    throw new Error(
      'Failed to load active deliveries',
    );
  }

  return data;
}

export async function getCompletedDeliveries(): Promise<AvailableDeliveriesResponse> {
  const response = await driverAuthenticatedFetch(
    `${API_URL}/deliveries/completed`,
  );

  const data =
    (await response.json()) as AvailableDeliveriesResponse;

  if (!response.ok || !data.success) {
    throw new Error(
      'Failed to load completed deliveries',
    );
  }

  return data;
}

export async function acceptDeliveryApi(
  deliveryId: string,
) {
  const response = await driverAuthenticatedFetch(
    `${API_URL}/deliveries/${deliveryId}/accept`,
    {
      method: 'POST',
    },
  );

  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(
      data.message ??
      'Failed to accept delivery',
    );
  }

  return data.data;
}

export type DriverDeliveryStatus =
  | 'arrived_at_restaurant'
  | 'picked_up'
  | 'on_the_way'
  | 'delivered';

export async function updateDeliveryStatusApi(
  deliveryId: string,
  status: DriverDeliveryStatus,
) {
  const response = await driverAuthenticatedFetch(
    `${API_URL}/deliveries/${deliveryId}/status`,
    {
      method: 'PATCH',

      headers: {
        'Content-Type':
          'application/json',
      },

      body: JSON.stringify({
        status,
      }),
    },
  );

  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(
      data.message ??
      'Failed to update delivery',
    );
  }

  return data.data;
}
