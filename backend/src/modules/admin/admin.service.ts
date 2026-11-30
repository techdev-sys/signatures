import { supabase } from '../../database/supabase.js';

export type AdminPeriod = 'today' | 'week';

const ACTIVE_ORDER_STATUSES = new Set([
  'confirmed',
  'preparing',
  'ready',
  'awaiting_driver',
  'driver_assigned',
  'on_the_way',
]);

const COMPLETED_ORDER_STATUSES = new Set([
  'delivered',
  'completed',
]);

function periodStart(period: AdminPeriod) {
  const harareOffsetMs = 2 * 60 * 60 * 1000;
  const nowInHarare = new Date(Date.now() + harareOffsetMs);
  nowInHarare.setUTCHours(0, 0, 0, 0);

  if (period === 'week') {
    nowInHarare.setUTCDate(nowInHarare.getUTCDate() - 6);
  }

  return new Date(
    nowInHarare.getTime() - harareOffsetMs,
  ).toISOString();
}

function relationOne<T>(value: T | T[] | null) {
  return Array.isArray(value) ? value[0] : value;
}

export async function getAdminOverview(
  period: AdminPeriod,
) {
  const start = periodStart(period);

  const [
    branchesResult,
    ordersResult,
    driversResult,
    deliveriesResult,
  ] = await Promise.all([
    supabase
      .from('branches')
      .select(`
        id,
        name,
        code,
        city,
        is_open,
        accepting_orders
      `)
      .eq('is_open', true)
      .order('name'),
    supabase
      .from('orders')
      .select(`
        id,
        order_number,
        branch_id,
        order_type,
        status,
        customer_name,
        total,
        payment_status,
        created_at,
        branches (
          id,
          name,
          code
        )
      `)
      .gte('created_at', start)
      .order('created_at', { ascending: false }),
    supabase
      .from('drivers')
      .select(`
        id,
        branch_id,
        full_name,
        status,
        is_online
      `),
    supabase
      .from('deliveries')
      .select('id, status, driver_id, order_id, created_at'),
  ]);

  const error =
    branchesResult.error ??
    ordersResult.error ??
    driversResult.error ??
    deliveriesResult.error;

  if (error) {
    throw new Error(
      `Failed to load admin overview: ${error.message}`,
    );
  }

  const branches = branchesResult.data ?? [];
  const orders = ordersResult.data ?? [];
  const drivers = driversResult.data ?? [];
  const deliveries = deliveriesResult.data ?? [];
  const grossSales = orders
    .filter(
      (order) =>
        order.status !== 'cancelled' &&
        order.status !== 'rejected',
    )
    .reduce(
      (total, order) => total + Number(order.total),
      0,
    );

  const branchPerformance = branches.map((branch) => {
    const branchOrders = orders.filter(
      (order) => order.branch_id === branch.id,
    );
    const branchDrivers = drivers.filter(
      (driver) => driver.branch_id === branch.id,
    );

    return {
      id: branch.id,
      name: branch.name,
      code: branch.code,
      city: branch.city,
      isOpen: branch.is_open,
      acceptingOrders: branch.accepting_orders,
      orders: branchOrders.length,
      activeOrders: branchOrders.filter((order) =>
        ACTIVE_ORDER_STATUSES.has(order.status),
      ).length,
      completedOrders: branchOrders.filter((order) =>
        COMPLETED_ORDER_STATUSES.has(order.status),
      ).length,
      grossSales: branchOrders
        .filter(
          (order) =>
            order.status !== 'cancelled' &&
            order.status !== 'rejected',
        )
        .reduce(
          (total, order) => total + Number(order.total),
          0,
        ),
      driversOnline: branchDrivers.filter(
        (driver) => driver.is_online,
      ).length,
    };
  });

  const statusCounts = orders.reduce<Record<string, number>>(
    (counts, order) => {
      counts[order.status] = (counts[order.status] ?? 0) + 1;
      return counts;
    },
    {},
  );

  return {
    period,
    generatedAt: new Date().toISOString(),
    metrics: {
      grossSales,
      totalOrders: orders.length,
      activeOrders: orders.filter((order) =>
        ACTIVE_ORDER_STATUSES.has(order.status),
      ).length,
      completedOrders: orders.filter((order) =>
        COMPLETED_ORDER_STATUSES.has(order.status),
      ).length,
      averageOrderValue:
        orders.length > 0 ? grossSales / orders.length : 0,
      activeDeliveries: deliveries.filter(
        (delivery) => delivery.status !== 'delivered',
      ).length,
      driversOnline: drivers.filter(
        (driver) => driver.is_online,
      ).length,
      driversAvailable: drivers.filter(
        (driver) =>
          driver.is_online && driver.status === 'available',
      ).length,
    },
    branchPerformance,
    statusCounts,
    recentOrders: orders.slice(0, 8).map((order) => {
      const branch = relationOne(order.branches);

      return {
        id: order.id,
        orderNumber: order.order_number,
        customerName: order.customer_name,
        branchName: branch?.name ?? 'Unknown branch',
        type: order.order_type,
        status: order.status,
        total: Number(order.total),
        paymentStatus: order.payment_status,
        createdAt: order.created_at,
      };
    }),
  };
}

export async function listDriversForAdmin() {
  const { data, error } = await supabase
    .from('drivers')
    .select(`
      id,
      driver_code,
      full_name,
      phone,
      email,
      vehicle_type,
      is_online,
      status,
      auth_user_id,
      branches (
        name,
        code
      )
    `)
    .order('driver_code');

  if (error) {
    throw new Error(`Failed to load drivers: ${error.message}`);
  }

  return (data ?? []).map((driver) => {
    const branch = relationOne(driver.branches);

    return {
      id: driver.id,
      driverCode: driver.driver_code,
      fullName: driver.full_name,
      phone: driver.phone,
      email: driver.email,
      vehicleType: driver.vehicle_type,
      isOnline: driver.is_online,
      status: driver.status,
      hasAccount: Boolean(driver.auth_user_id),
      branchName: branch?.name ?? null,
      branchCode: branch?.code ?? null,
    };
  });
}

function listStart(period: AdminPeriod | 'month' | 'all') {
  if (period === 'all') return new Date(0).toISOString();
  return period === 'month'
    ? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
    : periodStart(period);
}

export async function listBranchesForAdmin() {
  const [branchesResult, ordersResult, driversResult, menuResult] = await Promise.all([
    supabase.from('branches').select('id, name, code, address, city, phone, email, is_open, accepting_orders, updated_at').order('name'),
    supabase.from('orders').select('branch_id, status, total').gte('created_at', periodStart('week')),
    supabase.from('drivers').select('branch_id, is_online'),
    supabase.from('menu_items').select('branch_id, is_available'),
  ]);
  const error = branchesResult.error ?? ordersResult.error ?? driversResult.error ?? menuResult.error;
  if (error) throw new Error(`Failed to load branches: ${error.message}`);

  const orders = ordersResult.data ?? [];
  const drivers = driversResult.data ?? [];
  const menu = menuResult.data ?? [];
  return (branchesResult.data ?? []).map((branch) => {
    const branchOrders = orders.filter((order) => order.branch_id === branch.id);
    const branchDrivers = drivers.filter((driver) => driver.branch_id === branch.id);
    const branchMenu = menu.filter((item) => item.branch_id === branch.id);
    return {
      id: branch.id,
      name: branch.name,
      code: branch.code,
      address: branch.address,
      city: branch.city,
      phone: branch.phone,
      email: branch.email,
      isOpen: branch.is_open,
      acceptingOrders: branch.accepting_orders,
      updatedAt: branch.updated_at,
      weekOrders: branchOrders.length,
      activeOrders: branchOrders.filter((order) => ACTIVE_ORDER_STATUSES.has(order.status)).length,
      weekSales: branchOrders
        .filter((order) => order.status !== 'cancelled' && order.status !== 'rejected')
        .reduce((total, order) => total + Number(order.total), 0),
      drivers: branchDrivers.length,
      driversOnline: branchDrivers.filter((driver) => driver.is_online).length,
      menuItems: branchMenu.length,
      menuUnavailable: branchMenu.filter((item) => !item.is_available).length,
    };
  });
}

export async function listOrdersForAdmin(period: AdminPeriod | 'month' | 'all') {
  const { data, error } = await supabase
    .from('orders')
    .select(`
      id, order_number, order_type, status, customer_name, customer_phone, delivery_address,
      subtotal, delivery_fee, total, payment_method, payment_status, notes, created_at, updated_at,
      branches ( name, code ),
      order_items ( id, item_name, variant_name, quantity, unit_price, total_price )
    `)
    .gte('created_at', listStart(period))
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw new Error(`Failed to load orders: ${error.message}`);

  return (data ?? []).map((order) => {
    const branch = relationOne(order.branches);
    return {
      id: order.id,
      orderNumber: order.order_number,
      type: order.order_type,
      status: order.status,
      customerName: order.customer_name,
      customerPhone: order.customer_phone,
      deliveryAddress: order.delivery_address,
      subtotal: Number(order.subtotal),
      deliveryFee: Number(order.delivery_fee ?? 0),
      total: Number(order.total),
      paymentMethod: order.payment_method,
      paymentStatus: order.payment_status,
      notes: order.notes,
      createdAt: order.created_at,
      updatedAt: order.updated_at,
      branchName: branch?.name ?? 'Unknown branch',
      branchCode: branch?.code ?? null,
      items: (order.order_items ?? []).map((item) => ({
        id: item.id,
        name: item.item_name,
        variant: item.variant_name,
        quantity: item.quantity,
        unitPrice: Number(item.unit_price),
        totalPrice: Number(item.total_price),
      })),
    };
  });
}

export async function listDeliveriesForAdmin(period: AdminPeriod | 'month' | 'all') {
  const { data, error } = await supabase
    .from('deliveries')
    .select(`
      id, status, delivery_address, distance_km, estimated_minutes, driver_earnings,
      requested_at, accepted_at, arrived_at, picked_up_at, delivered_at, created_at,
      drivers ( full_name, driver_code, phone ),
      orders ( order_number, customer_name, customer_phone, total, status, branches ( name, code ) )
    `)
    .gte('created_at', listStart(period))
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw new Error(`Failed to load deliveries: ${error.message}`);

  return (data ?? []).map((delivery) => {
    const driver = relationOne(delivery.drivers);
    const order = relationOne(delivery.orders);
    const branch = relationOne(order?.branches ?? null);
    return {
      id: delivery.id,
      status: delivery.status,
      deliveryAddress: delivery.delivery_address,
      distanceKm: delivery.distance_km === null ? null : Number(delivery.distance_km),
      estimatedMinutes: delivery.estimated_minutes,
      driverEarnings: delivery.driver_earnings === null ? null : Number(delivery.driver_earnings),
      requestedAt: delivery.requested_at,
      acceptedAt: delivery.accepted_at,
      arrivedAt: delivery.arrived_at,
      pickedUpAt: delivery.picked_up_at,
      deliveredAt: delivery.delivered_at,
      createdAt: delivery.created_at,
      driverName: driver?.full_name ?? null,
      driverCode: driver?.driver_code ?? null,
      driverPhone: driver?.phone ?? null,
      orderNumber: order?.order_number ?? null,
      customerName: order?.customer_name ?? null,
      customerPhone: order?.customer_phone ?? null,
      orderTotal: order ? Number(order.total) : null,
      branchName: branch?.name ?? null,
      branchCode: branch?.code ?? null,
    };
  });
}
