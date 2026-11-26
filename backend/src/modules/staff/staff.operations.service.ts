import type { SupabaseClient } from '@supabase/supabase-js';

export async function getStaffDriversAndDeliveries(
  branchId: string,
  db: SupabaseClient,
) {
  const [driversResult, deliveriesResult] = await Promise.all([
    db
      .from('drivers')
      .select(`
        id,
        driver_code,
        full_name,
        phone,
        vehicle_type,
        vehicle_registration,
        rating,
        is_online,
        status
      `)
      .eq('branch_id', branchId)
      .order('full_name'),
    db
      .from('deliveries')
      .select(`
        id,
        driver_id,
        status,
        delivery_address,
        estimated_minutes,
        created_at,
        orders!inner (
          order_number,
          branch_id,
          customer_name,
          total
        )
      `)
      .eq('orders.branch_id', branchId)
      .in('status', [
        'awaiting_driver',
        'heading_to_restaurant',
        'arrived_at_restaurant',
        'picked_up',
        'on_the_way',
      ])
      .order('created_at', { ascending: false }),
  ]);

  if (driversResult.error) {
    throw new Error(`Failed to load branch drivers: ${driversResult.error.message}`);
  }

  if (deliveriesResult.error) {
    throw new Error(`Failed to load branch deliveries: ${deliveriesResult.error.message}`);
  }

  return {
    drivers: driversResult.data ?? [],
    deliveries: deliveriesResult.data ?? [],
  };
}

export async function updateStaffBranchAvailability(
  branchId: string,
  input: { isOpen?: boolean; acceptingOrders?: boolean },
  db: SupabaseClient,
) {
  const update: Record<string, boolean> = {};
  if (typeof input.isOpen === 'boolean') update.is_open = input.isOpen;
  if (typeof input.acceptingOrders === 'boolean') {
    update.accepting_orders = input.acceptingOrders;
  }

  if (Object.keys(update).length === 0) {
    throw new Error('No valid branch availability changes were provided');
  }

  const { data, error } = await db
    .from('branches')
    .update(update)
    .eq('id', branchId)
    .select('id, name, code, address, city, is_open, accepting_orders')
    .single();

  if (error || !data) {
    throw new Error(`Failed to update branch availability: ${error?.message ?? 'Unknown error'}`);
  }

  return data;
}
