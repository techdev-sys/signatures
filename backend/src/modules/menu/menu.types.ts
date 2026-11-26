export type CreateMenuItemInput = {
  name: string;
  description?: string;
  price: number;
  imageUrl?: string;
  isAvailable?: boolean;
  isAlcoholic?: boolean;
};

export type UpdateMenuItemInput = Partial<CreateMenuItemInput>;
