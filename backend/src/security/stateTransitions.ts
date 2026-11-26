export type OrderState =
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'awaiting_driver'
  | 'driver_assigned'
  | 'on_the_way'
  | 'delivered'
  | 'completed'
  | 'cancelled'
  | 'rejected';

const branchTransitions: Partial<Record<OrderState, readonly OrderState[]>> = {
  confirmed: ['preparing', 'cancelled', 'rejected'],
  preparing: ['ready', 'cancelled'],
  ready: ['completed'],
};

export function canBranchTransitionOrder(
  orderType: 'delivery' | 'pickup',
  current: OrderState,
  next: OrderState,
) {
  if (orderType === 'delivery' && current === 'ready' && next === 'completed') {
    return false;
  }

  return branchTransitions[current]?.includes(next) ?? false;
}

export function assertBranchOrderTransition(
  orderType: 'delivery' | 'pickup',
  current: string,
  next: string,
) {
  if (!canBranchTransitionOrder(orderType, current as OrderState, next as OrderState)) {
    throw new Error(`Cannot change order from ${current} to ${next}`);
  }
}

export type DeliveryState =
  | 'awaiting_driver'
  | 'heading_to_restaurant'
  | 'arrived_at_restaurant'
  | 'picked_up'
  | 'on_the_way'
  | 'delivered';

const driverDeliveryTransitions: Partial<
  Record<DeliveryState, readonly DeliveryState[]>
> = {
  awaiting_driver: ['heading_to_restaurant'],
  heading_to_restaurant: ['arrived_at_restaurant'],
  arrived_at_restaurant: ['picked_up'],
  picked_up: ['on_the_way'],
  on_the_way: ['delivered'],
};

export function canDriverTransitionDelivery(
  current: DeliveryState,
  next: DeliveryState,
) {
  return driverDeliveryTransitions[current]?.includes(next) ?? false;
}
