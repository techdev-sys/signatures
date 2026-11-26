import { API_URL } from './apiConfig';
import { authenticatedFetch } from './authApi';

export type RecommendedBranch = {
  id: string;
  name: string;
  code: string;
  address: string | null;
  city: string | null;
  distanceKm: number;
  estimatedTravelMinutes: number;
};

export type BranchRecommendation = {
  selected: RecommendedBranch;
  alternatives: RecommendedBranch[];
};

type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data: T;
};

export async function recommendBranch(input: {
  deliveryLocation: {
    latitude: number;
    longitude: number;
  };
  items: {
    itemName: string;
    quantity: number;
  }[];
}) {
  const response = await authenticatedFetch(
    `${API_URL}/branches/recommend`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
    },
  );
  const data =
    (await response.json()) as ApiResponse<BranchRecommendation>;

  if (!response.ok || !data.success) {
    throw new Error(
      data.message ?? 'Could not find a branch for this order',
    );
  }

  return data.data;
}
