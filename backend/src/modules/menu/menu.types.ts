export type CreateMenuItemInput = {
  name: string;
  description?: string;
  price: number;
  imageUrl?: string;
  isAvailable?: boolean;
  isAlcoholic?: boolean;
  category?: string;
  department?: 'Food' | 'Drinks';
  variants?: { id?: string; label: string; price: number }[];
};

export type UpdateMenuItemInput = Partial<CreateMenuItemInput>;
