import { API_URL } from './apiConfig';

export type AvailableMenuItem = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  isAlcoholic: boolean;
  availableBranches: {
    id: string;
    name: string;
    code: string;
  }[];
  updatedAt: string;
};

type AvailableMenuResponse = {
  success: boolean;
  message?: string;
  count: number;
  data: AvailableMenuItem[];
};

export async function getAvailableMenu() {
  const response = await fetch(`${API_URL}/menu/available`);
  const data = (await response.json()) as AvailableMenuResponse;

  if (!response.ok || !data.success) {
    throw new Error(data.message ?? 'Could not load the menu');
  }

  return data.data;
}
