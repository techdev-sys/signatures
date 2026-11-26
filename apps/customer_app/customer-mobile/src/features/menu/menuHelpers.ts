import type { Ionicons } from '@expo/vector-icons';

import type { RootStackParamList } from '../../navigation/AppNavigator';
import type { AvailableMenuItem } from '../../services/menuApi';

export const FALLBACK_FOOD_IMAGE =
  'https://images.unsplash.com/photo-1515003197210-e0cd71810b5f?auto=format&fit=crop&w=900&q=80';

export type MenuCategory = 'All' | 'Chicken' | 'Burgers' | 'Pizza' | 'Drinks';

export const MENU_CATEGORIES: {
  id: MenuCategory;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'All', icon: 'restaurant-outline' },
  { id: 'Chicken', icon: 'flame-outline' },
  { id: 'Burgers', icon: 'fast-food-outline' },
  { id: 'Pizza', icon: 'pizza-outline' },
  { id: 'Drinks', icon: 'cafe-outline' },
];

// Menu items don't carry a category name from the API yet, so group them by
// keywords in the dish name/description.
const CATEGORY_KEYWORDS: Record<Exclude<MenuCategory, 'All'>, RegExp> = {
  Chicken: /chicken|wing|drumstick|thigh|nugget/i,
  Burgers: /burger/i,
  Pizza: /pizza/i,
  Drinks: /drink|juice|soda|coke|fanta|sprite|water|beer|wine|lager|coffee|tea|shake|smoothie|cider/i,
};

export function matchesCategory(
  item: AvailableMenuItem,
  category: MenuCategory,
) {
  if (category === 'All') return true;
  if (category === 'Drinks' && item.isAlcoholic) return true;
  return CATEGORY_KEYWORDS[category].test(
    `${item.name} ${item.description ?? ''}`,
  );
}

export function matchesQuery(item: AvailableMenuItem, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return `${item.name} ${item.description ?? ''}`
    .toLowerCase()
    .includes(needle);
}

export function foodDetailsParams(
  item: AvailableMenuItem,
): RootStackParamList['FoodDetails'] {
  return {
    id: item.id,
    name: item.name,
    price: `$${item.price.toFixed(2)}`,
    image: item.imageUrl ?? FALLBACK_FOOD_IMAGE,
    description: item.description ?? '',
  };
}
