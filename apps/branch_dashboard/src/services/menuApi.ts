export type ApiMenuItem = {
  id: string;
  branch_id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price: string | number;
  image_url: string | null;
  is_available: boolean;
  is_alcoholic: boolean;
  created_at: string;
  updated_at: string;
};

export type MenuItemInput = {
  name: string;
  description?: string;
  price: number;
  imageUrl?: string;
  isAvailable?: boolean;
  isAlcoholic?: boolean;
};

type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data: T;
};

export type BranchMenuResponse = {
  success: boolean;
  message?: string;
  count: number;
  branch: {
    id: string;
    name: string;
    code: string;
    is_open: boolean;
    accepting_orders: boolean;
  };
  data: ApiMenuItem[];
};

import { staffFetch } from './staffApi';

async function readResponse<T>(response: Response) {
  const data = (await response.json()) as ApiResponse<T>;

  if (!response.ok || !data.success) {
    throw new Error(data.message ?? 'Menu request failed');
  }

  return data.data;
}

export async function getBranchMenu() {
  const response = await staffFetch('/staff/menu');
  const data = (await response.json()) as BranchMenuResponse;

  if (!response.ok || !data.success) {
    throw new Error(data.message ?? 'Failed to load branch menu');
  }

  return data;
}

export async function createMenuItem(input: MenuItemInput) {
  const response = await staffFetch(
    '/staff/menu',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
  );

  return readResponse<ApiMenuItem>(response);
}

export async function updateMenuItem(
  menuItemId: string,
  input: Partial<MenuItemInput>,
) {
  const response = await staffFetch(
    `/staff/menu/${encodeURIComponent(menuItemId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
  );

  return readResponse<ApiMenuItem>(response);
}
