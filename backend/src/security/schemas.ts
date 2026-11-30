import { z } from 'zod';

const email = z.string().trim().email().max(254);
const password = z.string().min(8).max(128);
const identifier = z.string().trim().min(1).max(100);
const optionalText = z.string().trim().max(500).optional();

export const signInSchema = z.strictObject({
  email,
  password,
});

export const refreshSessionSchema = z.strictObject({
  // Supabase refresh tokens are short opaque strings (~12 chars), not JWTs.
  refreshToken: z.string().trim().min(8).max(4096),
});

export const customerSignUpSchema = z.strictObject({
  fullName: z.string().trim().min(2).max(120),
  email,
  phone: z.string().trim().min(7).max(30).optional(),
  password,
});

export const createOrderSchema = z.strictObject({
  branchCode: identifier.optional(),
  orderType: z.enum(['delivery', 'pickup']),
  deliveryAddress: z.string().trim().min(5).max(500).optional(),
  deliveryLatitude: z.number().min(-90).max(90).optional(),
  deliveryLongitude: z.number().min(-180).max(180).optional(),
  paymentMethod: z.string().trim().min(1).max(64).optional(),
  notes: optionalText,
  items: z.array(z.strictObject({
    // The API resolves the authoritative menu row and price itself. Keep the
    // client identifier bounded, but do not assume every existing menu ID is a
    // UUID while legacy data is still being migrated.
    menuItemId: identifier.optional(),
    variantId: identifier.optional(),
    itemName: z.string().trim().min(1).max(160),
    variantName: z.string().trim().max(120).optional(),
    quantity: z.number().int().min(1).max(50),
    unitPrice: z.number().nonnegative().max(100000),
  })).min(1).max(50),
}).superRefine((input, context) => {
  if (input.orderType === 'delivery') {
    if (!input.deliveryAddress) {
      context.addIssue({ code: 'custom', path: ['deliveryAddress'], message: 'Required for delivery orders' });
    }
    if (input.deliveryLatitude === undefined || input.deliveryLongitude === undefined) {
      context.addIssue({ code: 'custom', path: ['deliveryLatitude'], message: 'Delivery coordinates are required' });
    }
  } else if (!input.branchCode) {
    context.addIssue({ code: 'custom', path: ['branchCode'], message: 'Required for pickup orders' });
  }
});

export const staffOrderStatusSchema = z.strictObject({
  status: z.enum(['preparing', 'ready', 'completed', 'cancelled', 'rejected']),
});

export const menuItemSchema = z.strictObject({
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(1000).optional(),
  price: z.number().nonnegative().max(100000),
  imageUrl: z.string().trim().url().max(2048).optional().or(z.literal('')),
  isAvailable: z.boolean().optional(),
  isAlcoholic: z.boolean().optional(),
  category: z.string().trim().min(1).max(80).optional(),
  department: z.enum(['Food', 'Drinks']).optional(),
  variants: z.array(z.strictObject({
    id: identifier.optional(),
    label: z.string().trim().min(1).max(60),
    price: z.number().nonnegative().max(100000),
  })).max(20).optional(),
});

export const updateMenuItemSchema = menuItemSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  'At least one menu field is required',
);

export const requestDriverSchema = z.strictObject({
  orderNumber: identifier,
});

export const assignDriverSchema = z.strictObject({
  orderNumber: identifier,
  driverId: z.uuid(),
});

export const branchAvailabilitySchema = z.strictObject({
  isOpen: z.boolean().optional(),
  acceptingOrders: z.boolean().optional(),
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number').optional(),
  address: z.string().trim().min(3).max(300).optional(),
}).refine((value) => Object.keys(value).length > 0, 'At least one branch field is required');

export const createStaffSchema = z.strictObject({
  email,
  password,
  fullName: z.string().trim().min(2).max(120),
  role: z.enum(['branch_staff', 'branch_manager']),
  branchCode: identifier,
});

export const createDriverAccountSchema = z.strictObject({
  email,
  password,
  driverCode: identifier,
});

export const deliveryStatusSchema = z.strictObject({
  status: z.enum(['arrived_at_restaurant', 'picked_up', 'on_the_way', 'delivered']),
});

export const nearbyBranchesSchema = z.strictObject({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  dish: z.string().trim().min(1).max(120).optional(),
});

export const customerProfileSchema = z.strictObject({
  fullName: z.string().trim().min(2).max(120).optional(),
  // An empty string clears the phone number.
  phone: z.union([
    z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number'),
    z.literal(''),
  ]).optional(),
}).refine(
  (value) => Object.keys(value).length > 0,
  'At least one profile field is required',
);

export const driverProfileSchema = z.strictObject({
  isOnline: z.boolean().optional(),
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number').optional(),
}).refine(
  (value) => Object.keys(value).length > 0,
  'At least one profile field is required',
);
