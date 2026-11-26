import assert from 'node:assert/strict';
import test from 'node:test';

import {
  hasPermission,
  isOwner,
  isSameBranch,
} from '../src/security/authorization.js';
import {
  canBranchTransitionOrder,
  canDriverTransitionDelivery,
} from '../src/security/stateTransitions.js';

test('branch staff cannot manage another branch', () => {
  assert.equal(isSameBranch('chikwanha-id', 'chikwanha-id'), true);
  assert.equal(isSameBranch('chikwanha-id', 'hatfield-id'), false);
});

test('customers only own matching resources', () => {
  assert.equal(isOwner('customer-a', 'customer-a'), true);
  assert.equal(isOwner('customer-a', 'customer-b'), false);
});

test('role permissions separate staff and manager operations', () => {
  assert.equal(hasPermission('branch_staff', 'order:operate'), true);
  assert.equal(hasPermission('branch_staff', 'menu:write'), false);
  assert.equal(hasPermission('branch_manager', 'menu:write'), true);
  assert.equal(hasPermission('customer', 'business:read_all'), false);
});

test('order lifecycle rejects skipped and cross-role transitions', () => {
  assert.equal(canBranchTransitionOrder('delivery', 'confirmed', 'preparing'), true);
  assert.equal(canBranchTransitionOrder('delivery', 'confirmed', 'delivered'), false);
  assert.equal(canBranchTransitionOrder('delivery', 'ready', 'completed'), false);
  assert.equal(canBranchTransitionOrder('pickup', 'ready', 'completed'), true);
});

test('delivery lifecycle rejects skipped transitions', () => {
  assert.equal(canDriverTransitionDelivery('awaiting_driver', 'heading_to_restaurant'), true);
  assert.equal(canDriverTransitionDelivery('heading_to_restaurant', 'arrived_at_restaurant'), true);
  assert.equal(canDriverTransitionDelivery('heading_to_restaurant', 'delivered'), false);
  assert.equal(canDriverTransitionDelivery('picked_up', 'delivered'), false);
});
