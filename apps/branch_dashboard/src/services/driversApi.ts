import { staffFetch } from './staffApi';

export type ApiBranchDriver = {
  id: string;
  driver_code: string;
  full_name: string;
  phone: string | null;
  vehicle_type: string | null;
  vehicle_registration: string | null;
  rating: number | string | null;
  is_online: boolean;
  status: string;
};

export type ApiBranchDelivery = {
  id: string;
  driver_id: string | null;
  status: string;
  delivery_address: string;
  estimated_minutes: number | null;
  created_at: string;
  orders: {
    order_number: string;
    customer_name: string;
    total: number | string;
  };
};

type DriversResponse = {
  success: boolean;
  message?: string;
  data: {
    drivers: ApiBranchDriver[];
    deliveries: ApiBranchDelivery[];
  };
};

export async function getBranchDrivers() {
  const response = await staffFetch('/staff/drivers');
  const payload = (await response.json()) as DriversResponse;
  if (!response.ok || !payload.success) {
    throw new Error(payload.message ?? 'Failed to load branch drivers');
  }
  return payload.data;
}
