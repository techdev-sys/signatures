import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase as systemDb } from '../../database/supabase.js';
import {
  distanceInKilometres,
  recommendBranchForOrder,
} from '../branches/branchAssignment.service.js';
import { branchRoutingByCode } from '../../config/branchRouting.js';
import { assertBranchOrderTransition } from '../../security/stateTransitions.js';

import type {
  CreateOrderInput,
  CreateOrderItemInput,
} from './order.types.js';

function generateOrderNumber() {
  const timestamp = Date.now().toString().slice(-6);
  const random = Math.floor(10 + Math.random() * 90);

  return `SIG-${timestamp}${random}`;
}

function calculateItemTotal(item: CreateOrderItemInput) {
  return item.unitPrice * item.quantity;
}

function normaliseItemName(value: string) {
  return value.trim().toLocaleLowerCase();
}

async function findOrderableBranch(branchCode: string, db: SupabaseClient) {
  const { data: branch, error } = await db
    .from('branches')
    .select('id, name, code, is_open, accepting_orders')
    .eq('code', branchCode)
    .single();

  if (error || !branch) {
    throw new Error('Branch not found');
  }

  if (!branch.is_open) {
    throw new Error('Branch is currently closed');
  }

  if (!branch.accepting_orders) {
    throw new Error('Branch is not accepting orders');
  }

  return branch;
}

export async function createOrder(input: CreateOrderInput, db: SupabaseClient) {
  // ---------------------------------------------------------
  // 1. Find branch
  // ---------------------------------------------------------

  let branch: {
    id: string;
    name: string;
    code: string;
  };

  if (input.orderType === 'delivery') {
    if (
      typeof input.deliveryLatitude !== 'number' ||
      typeof input.deliveryLongitude !== 'number'
    ) {
      throw new Error(
        'Delivery coordinates are required',
      );
    }

    // The customer may pick a branch themselves (venue picker); otherwise the
    // nearest suitable branch is chosen from the delivery location.
    if (input.branchCode) {
      branch = await findOrderableBranch(input.branchCode, db);
      const routing = branchRoutingByCode[branch.code];
      if (
        !routing ||
        distanceInKilometres(
          { latitude: input.deliveryLatitude, longitude: input.deliveryLongitude },
          routing,
        ) > routing.serviceRadiusKm
      ) {
        throw new Error(
          `${branch.name} does not deliver to this address. Choose a closer branch or collect your order.`,
        );
      }
    } else {
      branch = (await recommendBranchForOrder(
        {
          latitude: input.deliveryLatitude,
          longitude: input.deliveryLongitude,
        },
        input.items,
      )).selected;
    }
  } else {
    if (!input.branchCode) {
      throw new Error(
        'A branch is required for pickup orders',
      );
    }

    branch = await findOrderableBranch(input.branchCode, db);
  }

  // ---------------------------------------------------------
  // 2. Validate items
  // ---------------------------------------------------------

  if (!input.items || input.items.length === 0) {
    throw new Error('Order must contain at least one item');
  }

  for (const item of input.items) {
    if (item.quantity <= 0) {
      throw new Error('Item quantity must be greater than zero');
    }

    if (item.unitPrice < 0) {
      throw new Error('Item price cannot be negative');
    }
  }

  // Re-check the selected branch immediately before creating the order.
  // Customer-submitted prices and menu IDs are not authoritative.
  const { data: branchMenu, error: menuError } = await db
    .from('menu_items')
    .select('id, name, price, is_available')
    .eq('branch_id', branch.id)
    .eq('is_available', true);

  if (menuError) {
    throw new Error(`Failed to validate menu: ${menuError.message}`);
  }

  const availableItemByName = new Map(
    (branchMenu ?? []).map((item) => [
      normaliseItemName(item.name),
      item,
    ]),
  );
  const requestedVariantIds = [
    ...new Set(
      input.items
        .map((item) => item.variantId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const variantById = new Map<
    string,
    { id: string; menu_item_id: string; label: string; price: number }
  >();

  if (requestedVariantIds.length > 0) {
    const { data: variants, error: variantError } = await db
      .from('menu_item_variants')
      .select('id, menu_item_id, label, price, is_available')
      .in('id', requestedVariantIds)
      .eq('is_available', true);

    if (variantError) {
      throw new Error(`Failed to validate menu options: ${variantError.message}`);
    }

    for (const variant of variants ?? []) {
      variantById.set(variant.id, {
        ...variant,
        price: Number(variant.price),
      });
    }
  }

  const resolvedItems: CreateOrderItemInput[] = input.items.map((item) => {
    const menuItem = availableItemByName.get(
      normaliseItemName(item.itemName),
    );

    if (!menuItem) {
      throw new Error(
        `${item.itemName} is sold out at ${branch.name}`,
      );
    }

    // A variant (size / option) sets its own price; it must belong to this
    // branch's menu item, so a variant from another dish or branch is refused.
    if (item.variantId) {
      const variant = variantById.get(item.variantId);

      if (!variant || variant.menu_item_id !== menuItem.id) {
        throw new Error(
          `That option for ${menuItem.name} is not available at ${branch.name}`,
        );
      }

      return {
        ...item,
        menuItemId: menuItem.id,
        itemName: menuItem.name,
        variantName: variant.label,
        unitPrice: variant.price,
      };
    }

    return {
      ...item,
      menuItemId: menuItem.id,
      itemName: menuItem.name,
      unitPrice: Number(menuItem.price),
    };
  });

  // ---------------------------------------------------------
  // 3. Calculate totals
  // ---------------------------------------------------------

  const subtotal = resolvedItems.reduce(
    (total, item) => total + calculateItemTotal(item),
    0,
  );

  const deliveryFee =
    input.orderType === 'delivery'
      ? 2.5
      : 0;

  const total = subtotal + deliveryFee;

  const orderNumber = generateOrderNumber();

  // ---------------------------------------------------------
  // 4. Create order
  // ---------------------------------------------------------

  const { data: order, error: orderError } = await db
    .from('orders')
    .insert({
      order_number: orderNumber,

      branch_id: branch.id,

      order_type: input.orderType,

      status: 'confirmed',

      customer_id: input.customerId,
      customer_name: input.customerName,
      customer_phone: input.customerPhone ?? null,

      delivery_address:
        input.orderType === 'delivery'
          ? input.deliveryAddress ?? null
          : null,

      subtotal,
      delivery_fee: deliveryFee,
      total,

      payment_method: input.paymentMethod ?? 'cash',

      payment_status: 'pending',

      notes: input.notes ?? null,
    })
    .select()
    .single();

  if (orderError || !order) {
    throw new Error(
      `Failed to create order: ${orderError?.message ?? 'Unknown error'}`,
    );
  }

  // ---------------------------------------------------------
  // 5. Create order items
  // ---------------------------------------------------------

  const orderItems = resolvedItems.map((item) => ({
    order_id: order.id,

    menu_item_id: item.menuItemId ?? null,

    item_name: item.itemName,

    variant_name: item.variantName ?? null,

    quantity: item.quantity,

    unit_price: item.unitPrice,

    total_price: calculateItemTotal(item),
  }));

  const { data: createdItems, error: itemsError } = await db
    .from('order_items')
    .insert(orderItems)
    .select();

  if (itemsError) {
    // Prevent leaving an empty order behind if item creation fails.
    await systemDb
      .from('orders')
      .delete()
      .eq('id', order.id);

    throw new Error(
      `Failed to create order items: ${itemsError.message}`,
    );
  }

  return {
    ...order,

    branch: {
      id: branch.id,
      name: branch.name,
      code: branch.code,
    },

    items: createdItems,
  };
}

export async function getBranchOrders(branchCode: string, db: SupabaseClient) {
  const { data: branch, error: branchError } = await db
    .from('branches')
    .select('id, name, code')
    .eq('code', branchCode)
    .single();

  if (branchError || !branch) {
    throw new Error('Branch not found');
  }

  const { data: orders, error: ordersError } = await db
    .from('orders')
    .select(`
      id,
      order_number,
      order_type,
      status,
      customer_name,
      customer_phone,
      delivery_address,
      subtotal,
      delivery_fee,
      total,
      payment_method,
      payment_status,
      notes,
      created_at,
      order_items (
        id,
        item_name,
        variant_name,
        quantity,
        unit_price,
        total_price
      ),
      deliveries (
        id,
        status,
        driver_id,
        accepted_at,
        picked_up_at,
        delivered_at,
        drivers (
          id,
          driver_code,
          full_name
        )
      )
    `)
    .eq('branch_id', branch.id)
    .order('created_at', {
      ascending: false,
    });

  if (ordersError) {
    throw new Error(
      `Failed to load branch orders: ${ordersError.message}`,
    );
  }

  return {
    branch,
    orders: orders ?? [],
  };
}

export async function updateOrderStatus(
  orderNumber: string,
  status: string,
  branchId: string,
  db: SupabaseClient,
) {
  const allowedStatuses = [
    'confirmed',
    'preparing',
    'ready',
    'awaiting_driver',
    'driver_assigned',
    'on_the_way',
    'delivered',
    'completed',
    'cancelled',
    'rejected',
  ];

  if (!allowedStatuses.includes(status)) {
    throw new Error('Invalid order status');
  }

  const { data: existingOrder, error: findError } =
    await db
      .from('orders')
      .select(`
        id,
        order_number,
        status,
        order_type,
        branch_id
      `)
      .eq('order_number', orderNumber)
      .eq('branch_id', branchId)
      .single();

  if (findError || !existingOrder) {
    throw new Error('Order not found');
  }

  assertBranchOrderTransition(
    existingOrder.order_type,
    existingOrder.status,
    status,
  );

  const { data: updatedOrder, error: updateError } =
    await db
      .from('orders')
      .update({
        status,
      })
      .eq('id', existingOrder.id)
      .select()
      .single();

  if (updateError || !updatedOrder) {
    throw new Error(
      `Failed to update order: ${
        updateError?.message ?? 'Unknown error'
      }`,
    );
  }

  return updatedOrder;
}

export async function getOrderTracking(
  orderNumber: string,
  customerId: string,
  db: SupabaseClient,
) {
  const { data: order, error } = await db
    .from('orders')
    .select(`
      id,
      order_number,
      order_type,
      status,
      customer_name,
      customer_phone,
      delivery_address,
      subtotal,
      delivery_fee,
      total,
      payment_method,
      payment_status,
      notes,
      created_at,
      branches (
        id,
        name,
        code,
        address,
        phone
      ),
      order_items (
        id,
        item_name,
        variant_name,
        quantity,
        unit_price,
        total_price
      ),
      deliveries (
        id,
        status,
        driver_id,
        distance_km,
        estimated_minutes,
        accepted_at,
        picked_up_at,
        delivered_at,
        created_at,
        drivers (
          id,
          driver_code,
          full_name,
          status
        )
      )
    `)
    .eq('order_number', orderNumber)
    .eq('customer_id', customerId)
    .single();

  if (error || !order) {
    throw new Error('Order not found');
  }

  return order;
}

export async function getCustomerOrders(
  customerId: string,
  db: SupabaseClient,
) {
  const { data: orders, error } = await db
    .from('orders')
    .select(`
      id,
      order_number,
      order_type,
      status,
      customer_name,
      customer_phone,
      delivery_address,
      subtotal,
      delivery_fee,
      total,
      payment_method,
      payment_status,
      notes,
      created_at,
      branches (
        id,
        name,
        code,
        address,
        phone
      ),
      order_items (
        id,
        item_name,
        variant_name,
        quantity,
        unit_price,
        total_price
      ),
      deliveries (
        id,
        status,
        driver_id,
        distance_km,
        estimated_minutes,
        accepted_at,
        picked_up_at,
        delivered_at,
        created_at,
        drivers (
          id,
          driver_code,
          full_name,
          status
        )
      )
    `)
    .eq('customer_id', customerId)
    .order('created_at', {
      ascending: false,
    });

  if (error) {
    throw new Error(
      `Failed to load customer orders: ${error.message}`,
    );
  }

  return orders ?? [];
}
