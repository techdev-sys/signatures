/*
 * LIVE security suite — runs against the real Supabase project in backend/.env.
 *
 *   npm run test:live-security
 *
 * Creates throwaway accounts (rls-test+<run>@example.com), drivers, orders and
 * deliveries, proves isolation through BOTH the API and direct PostgREST calls
 * made with each user's own token (the way an attacker holding a valid session
 * would bypass the API), then deletes every fixture it created.
 *
 * Branches used: Chikwanha (SIG-CHT-001) and CBD (SIG-CBD-001).
 */
import 'dotenv/config';

import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { app } from '../src/app.js';

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SECRET = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY!;
const PUBLISHABLE = process.env.SUPABASE_PUBLISHABLE_KEY!;
assert.ok(SUPABASE_URL && SECRET && PUBLISHABLE, 'SUPABASE_URL, SUPABASE_SECRET_KEY and SUPABASE_PUBLISHABLE_KEY are required');

const EMAIL_PREFIX = 'rls-test+';
const RUN = Date.now().toString(36);
const PASSWORD = `Rls-Test-${RUN}-Pw!`;
const CHT = 'SIG-CHT-001';
const CBD = 'SIG-CBD-001';
const CHT_COORDS = { latitude: -17.99625, longitude: 31.0745 };
const ITEM = 'Classic Burger';

const clientOptions = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const service = createClient(SUPABASE_URL, SECRET, clientOptions);

/** Direct PostgREST access as a signed-in user — no API in between. */
function dbAs(token: string): SupabaseClient {
  return createClient(SUPABASE_URL, PUBLISHABLE, {
    ...clientOptions,
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}
const anon = createClient(SUPABASE_URL, PUBLISHABLE, clientOptions);

type Actor = { email: string; userId: string; token: string };
const f = {
  branch: {} as Record<string, string>,
  users: [] as string[],
  driverRows: [] as string[],
  orderIds: [] as string[],
  menuItemIds: [] as string[],
  custA: {} as Actor & { profileId: string },
  custB: {} as Actor & { profileId: string },
  chtManager: {} as Actor,
  chtStaff: {} as Actor,
  cbdManager: {} as Actor,
  driverA: {} as Actor & { driverId: string; name: string },
  driverB: {} as Actor & { driverId: string; name: string },
  driverC: {} as Actor & { driverId: string; name: string },
  admin: {} as Actor,
  orderB: { id: '', number: '' },         // Customer B, CBD, pickup, confirmed
  orderBDelivery: { id: '', number: '', deliveryId: '' }, // Customer B, CBD, awaiting driver
  cbdMenuItem: { id: '', name: '', price: 0 },
  orderA: { number: '', id: '', deliveryId: '' }, // Customer A delivery at CHT (API-created)
  pickupA: { number: '', id: '' },
  testMenuItemId: '',
  unlinkedDriver: { id: '', code: '', name: '' },
  cbdAcceptingOrders: null as boolean | null,
  createdStaffEmail: '',
};

let base = '';
let server: ReturnType<typeof app.listen>;

async function api(method: string, path: string, token?: string, body?: unknown, extraHeaders: Record<string, string> = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...extraHeaders,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await response.json().catch(() => ({}));
  return { status: response.status, body: json as any };
}

function email(label: string) {
  return `${EMAIL_PREFIX}${RUN}-${label}@example.com`;
}

async function createAuthUser(label: string, appMetadata: Record<string, unknown> = {}, fullName = `RLS Test ${label}`) {
  const { data, error } = await service.auth.admin.createUser({
    email: email(label),
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: fullName },
    app_metadata: appMetadata,
  });
  if (error || !data.user) throw new Error(`createUser ${label}: ${error?.message}`);
  f.users.push(data.user.id);
  return data.user.id;
}

async function signIn(path: string, label: string) {
  const result = await api('POST', path, undefined, { email: email(label), password: PASSWORD });
  assert.equal(result.status, 200, `sign-in ${label} via ${path}: ${JSON.stringify(result.body)}`);
  return result.body.data.session.accessToken as string;
}

async function must<T>(promise: PromiseLike<{ data: T; error: any }>, what: string): Promise<T> {
  const { data, error } = await promise;
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
}

/** Rows a user could see for (table, column = value). */
async function visible(db: SupabaseClient, table: string, column: string, value: string) {
  const { data, error } = await db.from(table).select('id').eq(column, value);
  return error ? 0 : (data ?? []).length;
}

async function serviceRow(table: string, id: string, columns = '*') {
  return must(service.from(table).select(columns).eq('id', id).single(), `read ${table}`) as Promise<any>;
}

async function insertOrder(values: Record<string, unknown>) {
  const order = await must(service.from('orders').insert({
    order_number: `RLS-${RUN}-${Math.random().toString(36).slice(2, 7)}`.toUpperCase(),
    customer_name: 'RLS Test',
    subtotal: 6.5,
    delivery_fee: 0,
    total: 6.5,
    payment_method: 'cash',
    payment_status: 'pending',
    ...values,
  }).select('id, order_number').single(), 'insert order') as any;
  f.orderIds.push(order.id);
  await must(service.from('order_items').insert({
    order_id: order.id, item_name: ITEM, quantity: 1, unit_price: 6.5, total_price: 6.5,
  }), 'insert order item');
  return order as { id: string; order_number: string };
}

async function cleanupFixtures(emailFilter: (e: string) => boolean) {
  // Collect every auth user created by this suite (current or crashed earlier runs).
  const userIds: string[] = [];
  for (let page = 1; page < 50; page += 1) {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    for (const user of data.users) if (user.email && emailFilter(user.email)) userIds.push(user.id);
    if (data.users.length < 200) break;
  }

  const profiles = userIds.length
    ? (await service.from('profiles').select('id').in('auth_user_id', userIds)).data ?? [] : [];
  const drivers = userIds.length
    ? (await service.from('drivers').select('id').in('auth_user_id', userIds)).data ?? [] : [];
  const driverIds = [...new Set([...drivers.map((d) => d.id), ...f.driverRows])];
  const profileIds = profiles.map((p) => p.id);

  const ownedOrders = profileIds.length
    ? (await service.from('orders').select('id, order_number').in('customer_id', profileIds)).data ?? [] : [];
  // Fixture/forged orders this suite inserts are numbered RLS-...; real orders are SIG-...
  const taggedOrders = (await service.from('orders').select('id, order_number').like('order_number', 'RLS-%')).data ?? [];
  const orders = [...ownedOrders, ...taggedOrders];
  const orderIds = [...new Set([...orders.map((o) => o.id), ...f.orderIds])];
  const orderNumbers = orders.map((o) => o.order_number);

  const deliveries = orderIds.length
    ? (await service.from('deliveries').select('id').in('order_id', orderIds)).data ?? [] : [];
  const deliveryIds = deliveries.map((d) => d.id);

  const del = async (table: string, column: string, values: string[]) => {
    if (!values.length) return;
    const { error } = await service.from(table).delete().in(column, values);
    if (error) console.warn(`cleanup ${table}: ${error.message}`);
  };

  await del('driver_earnings', 'delivery_id', deliveryIds);
  await del('driver_earnings', 'driver_id', driverIds);
  await del('deliveries', 'id', deliveryIds);
  await del('order_items', 'order_id', orderIds);
  await del('orders', 'id', orderIds);
  await del('menu_items', 'id', f.menuItemIds);
  const { data: strayItems } = await service.from('menu_items').select('id').like('name', 'RLS Test Item%');
  await del('menu_items', 'id', (strayItems ?? []).map((i) => i.id));
  await del('drivers', 'id', driverIds);
  await del('profiles', 'id', profileIds);
  await del('audit_logs', 'actor_user_id', userIds);
  await del('audit_logs', 'entity_id', orderNumbers);
  for (const id of userIds) await service.auth.admin.deleteUser(id);
  return userIds.length;
}

before(async () => {
  const removed = await cleanupFixtures((e) => e.startsWith(EMAIL_PREFIX));
  if (removed) console.log(`removed ${removed} leftover test account(s) from an earlier run`);

  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;

  const branches = await must(service.from('branches').select('id, code').in('code', [CHT, CBD]), 'branches') as any[];
  for (const branch of branches) f.branch[branch.code] = branch.id;
  assert.ok(f.branch[CHT] && f.branch[CBD], 'Chikwanha and CBD branches must exist');

  // Accounts
  await createAuthUser('cust-a');
  await createAuthUser('cust-b');
  await createAuthUser('cht-manager', { role: 'branch_manager', branch_id: f.branch[CHT] });
  await createAuthUser('cht-staff', { role: 'branch_staff', branch_id: f.branch[CHT] });
  await createAuthUser('cbd-manager', { role: 'branch_manager', branch_id: f.branch[CBD] });
  await createAuthUser('admin', { role: 'admin' });

  for (const [key, branchCode] of [['driverA', CHT], ['driverB', CHT], ['driverC', CBD]] as const) {
    const label = `driver-${key.slice(-1).toLowerCase()}`;
    const name = `RLS Test Driver ${key.slice(-1)} ${RUN}`;
    const userId = await createAuthUser(label, { role: 'driver' }, name);
    const row = await must(service.from('drivers').insert({
      auth_user_id: userId,
      branch_id: f.branch[branchCode],
      driver_code: `RLS-${RUN}-${key.slice(-1)}`.toUpperCase(),
      full_name: name,
      email: email(label),
      is_online: true,
      status: 'available',
    }).select('id').single(), `insert ${key}`) as any;
    f.driverRows.push(row.id);
    f[key] = { email: email(label), userId, token: '', driverId: row.id, name };
  }

  // Sign in through the real API endpoints (also proves the auth endpoints work).
  for (const [key, label] of [['custA', 'cust-a'], ['custB', 'cust-b']] as const) {
    const token = await signIn('/auth/sign-in', label);
    const me = await api('GET', '/auth/me', token);
    const profile = await must(service.from('profiles').select('id').eq('auth_user_id', f.users[key === 'custA' ? 0 : 1]).single(), 'profile') as any;
    f[key] = { email: email(label), userId: f.users[key === 'custA' ? 0 : 1], token, profileId: profile.id };
    assert.equal(me.status, 200);
  }
  f.chtManager = { email: email('cht-manager'), userId: f.users[2], token: await signIn('/staff/auth/sign-in', 'cht-manager') };
  f.chtStaff = { email: email('cht-staff'), userId: f.users[3], token: await signIn('/staff/auth/sign-in', 'cht-staff') };
  f.cbdManager = { email: email('cbd-manager'), userId: f.users[4], token: await signIn('/staff/auth/sign-in', 'cbd-manager') };
  f.admin = { email: email('admin'), userId: f.users[5], token: await signIn('/admin/auth/sign-in', 'admin') };
  for (const key of ['driverA', 'driverB', 'driverC'] as const) {
    f[key].token = await signIn('/driver/auth/sign-in', `driver-${key.slice(-1).toLowerCase()}`);
  }

  // Customer B's data at CBD (the "other account / other branch" targets).
  const orderB = await insertOrder({ customer_id: f.custB.profileId, branch_id: f.branch[CBD], order_type: 'pickup', status: 'confirmed' });
  f.orderB = { id: orderB.id, number: orderB.order_number };
  const orderBD = await insertOrder({ customer_id: f.custB.profileId, branch_id: f.branch[CBD], order_type: 'delivery', status: 'awaiting_driver', delivery_address: 'RLS test address', delivery_fee: 2.5, total: 9 });
  const deliveryB = await must(service.from('deliveries').insert({
    order_id: orderBD.id, status: 'awaiting_driver', delivery_address: 'RLS test address', driver_earnings: 2.5,
  }).select('id').single(), 'insert delivery B') as any;
  f.orderBDelivery = { id: orderBD.id, number: orderBD.order_number, deliveryId: deliveryB.id };

  const cbdItem = await must(service.from('menu_items').select('id, name, price').eq('branch_id', f.branch[CBD]).limit(1).single(), 'cbd menu item') as any;
  f.cbdMenuItem = { id: cbdItem.id, name: cbdItem.name, price: Number(cbdItem.price) };
  f.cbdAcceptingOrders = (await serviceRow('branches', f.branch[CBD])).accepting_orders;

  // A driver record with no login yet, for the admin "Create login" flow.
  const unlinkedCode = `RLS-${RUN}-D`.toUpperCase();
  const unlinkedName = `RLS Test Driver D ${RUN}`;
  const unlinked = await must(service.from('drivers').insert({
    branch_id: f.branch[CHT], driver_code: unlinkedCode, full_name: unlinkedName, is_online: false, status: 'offline',
  }).select('id').single(), 'insert unlinked driver') as any;
  f.driverRows.push(unlinked.id);
  f.unlinkedDriver = { id: unlinked.id, code: unlinkedCode, name: unlinkedName };
});

after(async () => {
  server?.close();
  // If an isolation test failed because a forbidden write went through, put real data back.
  if (f.cbdMenuItem.id) await service.from('menu_items').update({ price: f.cbdMenuItem.price }).eq('id', f.cbdMenuItem.id);
  if (f.cbdAcceptingOrders !== null) await service.from('branches').update({ accepting_orders: f.cbdAcceptingOrders }).eq('id', f.branch[CBD]);
  const extra = f.createdStaffEmail;
  await cleanupFixtures((e) => e.startsWith(`${EMAIL_PREFIX}${RUN}-`) || e === extra);
  const { data } = await service.from('orders').select('id').in('id', f.orderIds.length ? f.orderIds : ['00000000-0000-0000-0000-000000000000']);
  assert.equal((data ?? []).length, 0, 'fixture orders were not cleaned up');
});

// ---------------------------------------------------------------------------
// 1. Legitimate workflows (must keep working with RLS on)
// ---------------------------------------------------------------------------

test('workflow: customer places a delivery order at Chikwanha through the API', async () => {
  const result = await api('POST', '/orders', f.custA.token, {
    orderType: 'delivery',
    deliveryAddress: 'RLS test street, Chikwanha',
    deliveryLatitude: CHT_COORDS.latitude,
    deliveryLongitude: CHT_COORDS.longitude,
    paymentMethod: 'cash',
    items: [{ itemName: ITEM, quantity: 1, unitPrice: 0 }],
  });
  assert.equal(result.status, 201, JSON.stringify(result.body));
  assert.equal(result.body.data.branch.code, CHT);
  f.orderA = { number: result.body.data.order_number, id: result.body.data.id, deliveryId: '' };
  f.orderIds.push(f.orderA.id);
  assert.equal(Number(result.body.data.subtotal), Number(result.body.data.items[0].unit_price), 'server must price items itself');
});

test('workflow: Chikwanha staff prepares the order and requests a driver', async () => {
  for (const status of ['preparing', 'ready']) {
    const result = await api('PATCH', `/staff/orders/${f.orderA.number}/status`, f.chtStaff.token, { status });
    assert.equal(result.status, 200, `${status}: ${JSON.stringify(result.body)}`);
  }
  const requested = await api('POST', '/staff/deliveries/request', f.chtStaff.token, { orderNumber: f.orderA.number });
  assert.equal(requested.status, 201, JSON.stringify(requested.body));
  f.orderA.deliveryId = requested.body.data.delivery.id;
});

test('workflow: same-branch driver sees the job; other-branch driver does not', async () => {
  const a = await api('GET', '/deliveries/available', f.driverA.token);
  assert.equal(a.status, 200, JSON.stringify(a.body));
  const aIds = a.body.data.map((d: any) => d.id);
  assert.ok(aIds.includes(f.orderA.deliveryId), 'driver A should see the Chikwanha job');
  assert.ok(!aIds.includes(f.orderBDelivery.deliveryId), 'driver A must not see a CBD job');

  const c = await api('GET', '/deliveries/available', f.driverC.token);
  assert.equal(c.status, 200);
  assert.ok(!c.body.data.some((d: any) => d.id === f.orderA.deliveryId), 'CBD driver must not see a Chikwanha job');
  assert.equal(await visible(dbAs(f.driverC.token), 'deliveries', 'id', f.orderA.deliveryId), 0);
});

test('workflow: driver A accepts the delivery', async () => {
  const result = await api('POST', `/deliveries/${f.orderA.deliveryId}/accept`, f.driverA.token);
  assert.equal(result.status, 200, JSON.stringify(result.body));
  const delivery = await serviceRow('deliveries', f.orderA.deliveryId);
  assert.equal(delivery.driver_id, f.driverA.driverId);
});

// ---------------------------------------------------------------------------
// 2. Driver A cannot be interfered with by driver B
// ---------------------------------------------------------------------------

test('driver isolation: driver B cannot see or change driver A\'s assigned delivery', async () => {
  const dbB = dbAs(f.driverB.token);
  assert.equal(await visible(dbB, 'deliveries', 'id', f.orderA.deliveryId), 0, 'delivery visible to driver B');
  assert.equal(await visible(dbB, 'orders', 'id', f.orderA.id), 0, 'order visible to driver B');

  const available = await api('GET', '/deliveries/available', f.driverB.token);
  assert.ok(!available.body.data.some((d: any) => d.id === f.orderA.deliveryId), 'claimed job still offered to driver B');

  const viaApi = await api('PATCH', `/deliveries/${f.orderA.deliveryId}/status`, f.driverB.token, { status: 'arrived_at_restaurant' });
  assert.notEqual(viaApi.status, 200, 'driver B updated driver A\'s delivery via API');

  await dbB.from('deliveries').update({ status: 'arrived_at_restaurant', driver_id: f.driverB.driverId }).eq('id', f.orderA.deliveryId);
  const after = await serviceRow('deliveries', f.orderA.deliveryId);
  assert.equal(after.status, 'heading_to_restaurant', 'driver B changed the delivery status directly in the DB');
  assert.equal(after.driver_id, f.driverA.driverId, 'driver B hijacked the delivery directly in the DB');

  const reaccept = await api('POST', `/deliveries/${f.orderA.deliveryId}/accept`, f.driverB.token);
  assert.notEqual(reaccept.status, 200, 'driver B re-accepted a claimed delivery');
});

test('driver isolation: drivers only see and edit their own driver record', async () => {
  const dbB = dbAs(f.driverB.token);
  const { data } = await dbB.from('drivers').select('id');
  assert.deepEqual((data ?? []).map((d) => d.id), [f.driverB.driverId]);

  await dbB.from('drivers').update({ status: 'offline', is_online: false }).eq('id', f.driverA.driverId);
  const a = await serviceRow('drivers', f.driverA.driverId);
  assert.equal(a.is_online, true, 'driver B changed driver A\'s record');
});

// ---------------------------------------------------------------------------
// 3. The database itself rejects invalid state transitions
// ---------------------------------------------------------------------------

test('db transitions: driver cannot skip delivery steps even with direct DB access', async () => {
  const { error } = await dbAs(f.driverA.token).from('deliveries')
    .update({ status: 'delivered' }).eq('id', f.orderA.deliveryId);
  assert.ok(error, 'skipping heading_to_restaurant -> delivered was accepted by the DB');
  assert.match(error!.message, /invalid delivery status transition/);

  const viaApi = await api('PATCH', `/deliveries/${f.orderA.deliveryId}/status`, f.driverA.token, { status: 'delivered' });
  assert.equal(viaApi.status, 400);
});

test('workflow: driver A completes the delivery step by step', async () => {
  for (const status of ['arrived_at_restaurant', 'picked_up', 'on_the_way', 'delivered']) {
    const result = await api('PATCH', `/deliveries/${f.orderA.deliveryId}/status`, f.driverA.token, { status });
    assert.equal(result.status, 200, `${status}: ${JSON.stringify(result.body)}`);
  }
  const order = await serviceRow('orders', f.orderA.id, 'status');
  assert.equal(order.status, 'delivered');
  const earnings = await must(service.from('driver_earnings').select('driver_id, amount').eq('delivery_id', f.orderA.deliveryId), 'earnings') as any[];
  assert.equal(earnings.length, 1);
  assert.equal(earnings[0].driver_id, f.driverA.driverId);

  const completed = await api('GET', '/deliveries/completed', f.driverA.token);
  assert.equal(completed.status, 200);
  assert.ok(completed.body.data.some((d: any) => d.id === f.orderA.deliveryId));
  assert.equal(await visible(dbAs(f.driverB.token), 'driver_earnings', 'delivery_id', f.orderA.deliveryId), 0, 'driver B sees driver A earnings');
});

test('workflow: customer tracks the delivered order including the assigned driver', async () => {
  const result = await api('GET', `/orders/${f.orderA.number}/tracking`, f.custA.token);
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.data.status, 'delivered');
  assert.ok(JSON.stringify(result.body.data).includes(f.driverA.name), 'assigned driver missing from customer tracking');

  const mine = await api('GET', '/orders/mine', f.custA.token);
  assert.equal(mine.status, 200);
  assert.ok(mine.body.data.some((o: any) => o.order_number === f.orderA.number));
});

test('workflow: pickup order runs confirmed -> preparing -> ready -> completed', async () => {
  const created = await api('POST', '/orders', f.custA.token, {
    orderType: 'pickup', branchCode: CHT, paymentMethod: 'cash',
    items: [{ itemName: ITEM, quantity: 2, unitPrice: 0 }],
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  f.pickupA = { number: created.body.data.order_number, id: created.body.data.id };
  f.orderIds.push(f.pickupA.id);

  // DB-level guard first: staff jumping straight to "delivered" is refused by the trigger.
  const { error } = await dbAs(f.chtStaff.token).from('orders').update({ status: 'delivered' }).eq('id', f.pickupA.id);
  assert.ok(error, 'DB accepted confirmed -> delivered from branch staff');
  assert.match(error!.message, /invalid order status transition/);

  const skip = await api('PATCH', `/staff/orders/${f.pickupA.number}/status`, f.chtStaff.token, { status: 'completed' });
  assert.equal(skip.status, 400, 'API accepted confirmed -> completed');

  for (const status of ['preparing', 'ready', 'completed']) {
    const result = await api('PATCH', `/staff/orders/${f.pickupA.number}/status`, f.chtStaff.token, { status });
    assert.equal(result.status, 200, `${status}: ${JSON.stringify(result.body)}`);
  }
});

test('workflow: branch manager manages the menu; plain staff cannot', async () => {
  const created = await api('POST', '/staff/menu', f.chtManager.token, {
    name: `RLS Test Item ${RUN}`, description: 'temporary test item', price: 1.25, isAvailable: false,
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  f.testMenuItemId = created.body.data.id;
  f.menuItemIds.push(f.testMenuItemId);

  const updated = await api('PATCH', `/staff/menu/${f.testMenuItemId}`, f.chtManager.token, { price: 1.5 });
  assert.equal(updated.status, 200, JSON.stringify(updated.body));

  const staffApi = await api('PATCH', `/staff/menu/${f.testMenuItemId}`, f.chtStaff.token, { price: 0 });
  assert.equal(staffApi.status, 403);
  await dbAs(f.chtStaff.token).from('menu_items').update({ price: 0 }).eq('id', f.testMenuItemId);
  assert.equal(Number((await serviceRow('menu_items', f.testMenuItemId)).price), 1.5, 'branch_staff changed a menu price directly in the DB');

  const list = await api('GET', '/staff/menu', f.chtStaff.token);
  assert.equal(list.status, 200);
});

test('workflow: manager toggles branch availability (value kept unchanged)', async () => {
  const branch = await serviceRow('branches', f.branch[CHT]);
  const result = await api('PATCH', '/staff/branch', f.chtManager.token, { acceptingOrders: branch.accepting_orders });
  assert.equal(result.status, 200, JSON.stringify(result.body));
});

test('workflow: admin overview and staff account creation', async () => {
  const overview = await api('GET', '/admin/overview?period=today', f.admin.token);
  assert.equal(overview.status, 200, JSON.stringify(overview.body));
  f.createdStaffEmail = email('admin-created-staff');
  const created = await api('POST', '/admin/staff', f.admin.token, {
    email: f.createdStaffEmail, password: PASSWORD, fullName: 'RLS Created Staff', role: 'branch_staff', branchCode: CHT,
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
});

test('workflow: admin lists drivers and creates a driver-app login', async () => {
  for (const token of [f.custA.token, f.chtManager.token, f.driverA.token]) {
    assert.equal((await api('GET', '/admin/drivers', token)).status, 403, 'non-admin listed drivers');
  }

  const list = await api('GET', '/admin/drivers', f.admin.token);
  assert.equal(list.status, 200, JSON.stringify(list.body));
  const row = list.body.data.find((d: any) => d.driverCode === f.unlinkedDriver.code);
  assert.ok(row, 'unlinked driver missing from admin list');
  assert.equal(row.hasAccount, false);
  assert.equal(row.branchCode, CHT);
  assert.equal(list.body.data.find((d: any) => d.id === f.driverA.driverId)?.hasAccount, true);

  const forbidden = await api('POST', '/admin/drivers/account', f.chtManager.token, { driverCode: f.unlinkedDriver.code, email: email('driver-d'), password: PASSWORD });
  assert.equal(forbidden.status, 403, 'branch manager created a driver login');

  const created = await api('POST', '/admin/drivers/account', f.admin.token, { driverCode: f.unlinkedDriver.code, email: email('driver-d'), password: PASSWORD });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.data.fullName, f.unlinkedDriver.name);

  const again = await api('POST', '/admin/drivers/account', f.admin.token, { driverCode: f.unlinkedDriver.code, email: email('driver-d2'), password: PASSWORD });
  assert.equal(again.status, 400, 'second login created for the same driver');

  const token = await signIn('/driver/auth/sign-in', 'driver-d');
  const me = await api('GET', '/driver/auth/me', token);
  assert.equal(me.status, 200, JSON.stringify(me.body));
  const relisted = await api('GET', '/admin/drivers', f.admin.token);
  assert.equal(relisted.body.data.find((d: any) => d.driverCode === f.unlinkedDriver.code)?.hasAccount, true);
});

test('workflow: admin branches, orders and deliveries lists', async () => {
  for (const path of ['/admin/branches', '/admin/orders', '/admin/deliveries']) {
    assert.equal((await api('GET', path)).status, 401, `${path} without a login`);
    for (const token of [f.custA.token, f.chtManager.token, f.driverA.token]) {
      assert.equal((await api('GET', path, token)).status, 403, `non-admin opened ${path}`);
    }
  }

  const branches = await api('GET', '/admin/branches', f.admin.token);
  assert.equal(branches.status, 200, JSON.stringify(branches.body));
  const cbd = branches.body.data.find((b: any) => b.code === 'SIG-CBD-001');
  assert.ok(cbd && typeof cbd.isOpen === 'boolean' && cbd.menuItems > 0, 'CBD branch row incomplete');

  const orders = await api('GET', '/admin/orders?period=month', f.admin.token);
  assert.equal(orders.status, 200, JSON.stringify(orders.body));
  const order = orders.body.data.find((o: any) => o.orderNumber === f.orderBDelivery.number);
  assert.ok(order, 'seeded order missing from admin orders');
  assert.ok(Array.isArray(order.items), 'order items missing');

  const deliveries = await api('GET', '/admin/deliveries?period=month', f.admin.token);
  assert.equal(deliveries.status, 200, JSON.stringify(deliveries.body));
  assert.ok(deliveries.body.data.some((d: any) => d.id === f.orderBDelivery.deliveryId && d.orderNumber === f.orderBDelivery.number), 'seeded delivery missing from admin deliveries');
});

test('workflow: demo super admin works every branch and assigns drivers', async () => {
  await createAuthUser('super-admin', { role: 'owner', super_admin: true }, 'RLS Test Super Admin');
  const branchSignIn = await api('POST', '/staff/auth/sign-in', undefined, { email: email('super-admin'), password: PASSWORD });
  assert.equal(branchSignIn.status, 200, JSON.stringify(branchSignIn.body));
  assert.equal(branchSignIn.body.data.user.superAdmin, true);
  assert.ok(branchSignIn.body.data.user.branches.some((b: any) => b.code === CBD), 'super admin branch list missing');
  const token = branchSignIn.body.data.session.accessToken as string;
  assert.equal((await api('POST', '/admin/auth/sign-in', undefined, { email: email('super-admin'), password: PASSWORD })).status, 200, 'super admin refused by admin sign-in');

  const cbd = { 'X-Branch-Code': CBD };
  const cht = { 'X-Branch-Code': CHT };
  assert.equal((await api('GET', '/staff/auth/me', token, undefined, cbd)).body.data.branch.code, CBD);
  assert.equal((await api('GET', '/staff/auth/me', token, undefined, cht)).body.data.branch.code, CHT);
  assert.equal((await api('GET', '/staff/auth/me', token, undefined, { 'X-Branch-Code': 'NOPE-000' })).status, 404);
  const cbdOrders = await api('GET', '/staff/orders', token, undefined, cbd);
  assert.ok(cbdOrders.body.data.some((o: any) => o.order_number === f.orderB.number), 'super admin cannot see CBD orders');

  // The header is ignored for everyone else: plain staff stay in their own branch.
  const managerMe = await api('GET', '/staff/auth/me', f.chtManager.token, undefined, cbd);
  assert.equal(managerMe.body.data.branch.code, CHT, 'branch manager switched branch with a header');
  const managerOrders = await api('GET', '/staff/orders', f.chtManager.token, undefined, cbd);
  assert.ok(!managerOrders.body.data.some((o: any) => o.order_number === f.orderB.number), 'branch manager read another branch via header');
  assert.equal((await api('GET', '/staff/auth/me', f.admin.token, undefined, cbd)).status, 403, 'plain admin opened the branch dashboard');

  // Direct driver assignment.
  const order = await insertOrder({ customer_id: f.custB.profileId, branch_id: f.branch[CBD], order_type: 'delivery', status: 'preparing', delivery_address: 'RLS assign address' });
  const notReady = await api('POST', '/staff/deliveries/assign', token, { orderNumber: order.order_number, driverId: f.driverC.driverId }, cbd);
  assert.equal(notReady.status, 400, 'assigned a driver before the order was ready');
  await must(service.from('orders').update({ status: 'ready' }).eq('id', order.id), 'mark ready');
  const wrongBranch = await api('POST', '/staff/deliveries/assign', token, { orderNumber: order.order_number, driverId: f.driverA.driverId }, cbd);
  assert.equal(wrongBranch.status, 400, 'assigned a Chikwanha driver to a CBD order');
  assert.equal((await api('POST', '/staff/deliveries/assign', f.chtManager.token, { orderNumber: order.order_number, driverId: f.driverC.driverId })).status, 400, 'Chikwanha manager assigned a CBD order');

  try {
    const assigned = await api('POST', '/staff/deliveries/assign', token, { orderNumber: order.order_number, driverId: f.driverC.driverId }, cbd);
    assert.equal(assigned.status, 200, JSON.stringify(assigned.body));
    const delivery = await must(service.from('deliveries').select('driver_id, status').eq('order_id', order.id).single(), 'read delivery') as any;
    assert.equal(delivery.driver_id, f.driverC.driverId);
    assert.equal(delivery.status, 'heading_to_restaurant');
    assert.equal((await serviceRow('orders', order.id)).status, 'driver_assigned');
    assert.equal((await serviceRow('drivers', f.driverC.driverId)).status, 'delivering');
    const active = await api('GET', '/deliveries/active', f.driverC.token);
    assert.ok(JSON.stringify(active.body).includes(order.order_number), 'assigned job missing from the driver app');
    const again = await api('POST', '/staff/deliveries/assign', token, { orderNumber: order.order_number, driverId: f.driverC.driverId }, cbd);
    assert.equal(again.status, 400, 'assigned the same delivery twice');
  } finally {
    await service.from('deliveries').delete().eq('order_id', order.id);
    await service.from('orders').update({ status: 'cancelled' }).eq('id', order.id);
    await service.from('drivers').update({ status: 'available', is_online: true }).eq('id', f.driverC.driverId);
  }
});

// ---------------------------------------------------------------------------
// 4. Customer A cannot access Customer B
// ---------------------------------------------------------------------------

test('customer isolation via API', async () => {
  const tracking = await api('GET', `/orders/${f.orderB.number}/tracking`, f.custA.token);
  assert.equal(tracking.status, 404, 'customer A read customer B order tracking');
  const mine = await api('GET', '/orders/mine', f.custA.token);
  assert.ok(!mine.body.data.some((o: any) => [f.orderB.number, f.orderBDelivery.number].includes(o.order_number)));
});

test('customer isolation via direct DB access', async () => {
  const db = dbAs(f.custA.token);

  const { data: orders } = await db.from('orders').select('id, customer_id');
  assert.ok((orders ?? []).length >= 1, 'customer A cannot even see own orders');
  assert.ok((orders ?? []).every((o) => o.customer_id === f.custA.profileId), 'customer A sees another customer\'s orders');

  for (const [table, column, value] of [
    ['orders', 'id', f.orderB.id], ['order_items', 'order_id', f.orderB.id],
    ['deliveries', 'order_id', f.orderBDelivery.id], ['profiles', 'id', f.custB.profileId],
  ]) {
    assert.equal(await visible(db, table, column, value), 0, `customer A can read ${table} of customer B`);
  }
  const { data: profiles } = await db.from('profiles').select('id');
  assert.deepEqual((profiles ?? []).map((p) => p.id), [f.custA.profileId]);

  await db.from('orders').update({ status: 'cancelled', total: 0 }).eq('id', f.orderB.id);
  const b = await serviceRow('orders', f.orderB.id);
  assert.equal(b.status, 'confirmed', 'customer A modified customer B order');

  await db.from('orders').update({ status: 'delivered', total: 0 }).eq('id', f.orderA.id);
  assert.notEqual(Number((await serviceRow('orders', f.orderA.id)).total), 0, 'customer rewrote own order total');

  const forged = await db.from('orders').insert({
    order_number: `RLS-FORGED-${RUN}`, customer_id: f.custB.profileId, branch_id: f.branch[CHT],
    order_type: 'pickup', status: 'confirmed', customer_name: 'forged', subtotal: 0, delivery_fee: 0, total: 0,
    payment_method: 'cash', payment_status: 'pending',
  });
  assert.ok(forged.error, 'customer A created an order owned by customer B');

  // Use an undelivered delivery so only RLS (not the unique constraint) can stop it.
  const earnings = await db.from('driver_earnings').insert({ driver_id: f.driverA.driverId, delivery_id: f.orderBDelivery.deliveryId, amount: 999, status: 'available' });
  assert.ok(earnings.error, 'customer inserted driver earnings');
  assert.equal(await visible(db, 'audit_logs', 'actor_user_id', f.custA.userId), 0, 'customer can read audit logs');
});

// ---------------------------------------------------------------------------
// 5. Chikwanha staff cannot reach another branch
// ---------------------------------------------------------------------------

test('branch isolation via API', async () => {
  const list = await api('GET', '/staff/orders', f.chtManager.token);
  assert.equal(list.status, 200);
  assert.ok(list.body.data.every((o: any) => ![f.orderB.number, f.orderBDelivery.number].includes(o.order_number)), 'Chikwanha lists CBD orders');

  const update = await api('PATCH', `/staff/orders/${f.orderB.number}/status`, f.chtManager.token, { status: 'rejected' });
  assert.notEqual(update.status, 200, 'Chikwanha staff changed a CBD order via API');
  const request = await api('POST', '/staff/deliveries/request', f.chtManager.token, { orderNumber: f.orderB.number });
  assert.notEqual(request.status, 201, 'Chikwanha staff requested a driver for a CBD order');
  const menu = await api('PATCH', `/staff/menu/${f.cbdMenuItem.id}`, f.chtManager.token, { price: 0.01 });
  assert.notEqual(menu.status, 200, 'Chikwanha manager edited a CBD menu item via API');

  const control = await api('GET', '/staff/orders', f.cbdManager.token);
  assert.ok(control.body.data.some((o: any) => o.order_number === f.orderB.number), 'positive control: CBD manager should see the CBD order');
});

test('branch isolation via direct DB access', async () => {
  const db = dbAs(f.chtManager.token);

  const { data: orders } = await db.from('orders').select('branch_id');
  assert.ok((orders ?? []).every((o) => o.branch_id === f.branch[CHT]), 'Chikwanha staff can read other-branch orders');
  assert.equal(await visible(db, 'orders', 'id', f.orderB.id), 0);
  assert.equal(await visible(db, 'deliveries', 'id', f.orderBDelivery.deliveryId), 0);
  assert.equal(await visible(db, 'drivers', 'id', f.driverC.driverId), 0, 'Chikwanha staff can read CBD drivers');
  assert.equal(await visible(db, 'profiles', 'id', f.custB.profileId), 0, 'staff can read customer profiles');

  await db.from('orders').update({ status: 'rejected' }).eq('id', f.orderB.id);
  assert.equal((await serviceRow('orders', f.orderB.id)).status, 'confirmed', 'Chikwanha staff changed a CBD order in the DB');

  await db.from('menu_items').update({ price: 0.01 }).eq('id', f.cbdMenuItem.id);
  assert.equal(Number((await serviceRow('menu_items', f.cbdMenuItem.id)).price), f.cbdMenuItem.price, 'Chikwanha manager changed a CBD menu price in the DB');

  const insert = await db.from('menu_items').insert({ branch_id: f.branch[CBD], name: `RLS Test Item ${RUN} forged`, price: 1, is_available: false });
  assert.ok(insert.error, 'Chikwanha manager inserted a menu item into CBD');

  const cbdBranch = await serviceRow('branches', f.branch[CBD]);
  await db.from('branches').update({ accepting_orders: !cbdBranch.accepting_orders }).eq('id', f.branch[CBD]);
  assert.equal((await serviceRow('branches', f.branch[CBD])).accepting_orders, cbdBranch.accepting_orders, 'Chikwanha manager toggled CBD availability');

  const delivery = await db.from('deliveries').insert({ order_id: f.orderB.id, status: 'awaiting_driver', delivery_address: 'x', driver_earnings: 1 });
  assert.ok(delivery.error, 'Chikwanha staff created a delivery for a CBD order');
});

// ---------------------------------------------------------------------------
// 6. No bypass: wrong role, no token, forged token, anonymous DB access
// ---------------------------------------------------------------------------

test('API rejects missing, forged and wrong-role tokens', async () => {
  const checks: [string, string, string | undefined, number][] = [
    ['GET', '/orders/mine', undefined, 401],
    ['GET', '/staff/orders', undefined, 401],
    ['GET', '/deliveries/available', undefined, 401],
    ['GET', '/admin/overview', undefined, 401],
    ['GET', '/orders/mine', 'not-a-real-token', 401],
    ['GET', '/staff/orders', f.custA.token, 403],
    ['GET', '/deliveries/available', f.custA.token, 403],
    ['GET', '/admin/overview', f.custA.token, 403],
    ['GET', '/admin/overview', f.chtManager.token, 403],
    ['GET', '/orders/mine', f.chtStaff.token, 403],
    ['GET', '/orders/mine', f.driverA.token, 403],
    ['GET', '/staff/orders', f.driverA.token, 403],
    ['GET', '/deliveries/available', f.chtStaff.token, 403],
  ];
  for (const [method, path, token, expected] of checks) {
    const result = await api(method, path, token);
    assert.equal(result.status, expected, `${method} ${path} with ${token ? 'token' : 'no token'} -> ${result.status}`);
  }
  const escalate = await api('POST', '/admin/staff', f.chtManager.token, {
    email: email('escalation'), password: PASSWORD, fullName: 'Escalation', role: 'branch_manager', branchCode: CBD,
  });
  assert.equal(escalate.status, 403, 'branch manager created staff accounts');
});

test('anonymous DB access (publishable key, no session) sees no private data', async () => {
  for (const table of ['profiles', 'orders', 'order_items', 'deliveries', 'drivers', 'driver_earnings', 'audit_logs']) {
    const { data, error } = await anon.from(table).select('id').limit(1);
    assert.ok(error || (data ?? []).length === 0, `anonymous user can read ${table}`);
  }
  const insert = await anon.from('orders').insert({ order_number: `RLS-ANON-${RUN}`, branch_id: f.branch[CHT], order_type: 'pickup', status: 'confirmed', customer_name: 'anon', subtotal: 0, delivery_fee: 0, total: 0 });
  assert.ok(insert.error, 'anonymous user inserted an order');
  const { data: branches } = await anon.from('branches').select('id');
  assert.ok((branches ?? []).length > 0, 'positive control: branches should stay publicly readable');
});

// ---------------------------------------------------------------------------
// 7. Audit trail
// ---------------------------------------------------------------------------

test('audit records exist for every protected business action exercised', async () => {
  const { data, error } = await service.from('audit_logs').select('action, actor_role, result').in('actor_user_id', f.users);
  assert.ifError(error);
  const actions = new Set((data ?? []).map((row) => row.action));
  for (const action of [
    'order.created', 'order.status_changed', 'delivery.requested', 'delivery.accepted',
    'delivery.status_changed', 'menu_item.created', 'menu_item.updated', 'branch.availability_changed', 'staff.created',
    'driver.account_created',
  ]) {
    assert.ok(actions.has(action), `missing audit record: ${action}`);
  }
  const { data: visibleToAdmin } = await dbAs(f.admin.token).from('audit_logs').select('id').in('actor_user_id', f.users);
  assert.ok((visibleToAdmin ?? []).length > 0, 'admin cannot read audit logs');
});

// ---------------------------------------------------------------------------
// Customer app (Paramount UI) integration
// ---------------------------------------------------------------------------

async function postOrder(token: string, body: unknown, idempotencyKey?: string) {
  const response = await fetch(`${base}/orders`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    body: JSON.stringify(body),
  });
  return { status: response.status, replayed: response.headers.get('Idempotent-Replayed'), body: await response.json() as any };
}

test('customer app: branch list includes public map position for routed branches', async () => {
  const result = await api('GET', '/branches');
  assert.equal(result.status, 200);
  const cht = result.body.data.find((branch: any) => branch.code === CHT);
  assert.equal(cht.latitude, CHT_COORDS.latitude);
  assert.equal(cht.longitude, CHT_COORDS.longitude);
  assert.ok(cht.service_radius_km > 0);
});

test('customer app: public branch menu returns dishes with category, department and variants', async () => {
  const result = await api('GET', `/branches/${CHT}/menu`);
  assert.equal(result.status, 200, JSON.stringify(result.body));
  const item = result.body.data.find((entry: any) => entry.name === ITEM);
  assert.ok(item, `${ITEM} should be on the Chikwanha menu`);
  for (const key of ['id', 'price', 'available', 'category', 'department', 'menu_variants']) assert.ok(key in item, `menu item has ${key}`);
  assert.ok(!('branch_id' in item), 'internal branch id is not exposed');
  assert.equal((await api('GET', '/branches/NOT-A-BRANCH/menu')).status, 404);
});

test('customer app: a retried order with the same Idempotency-Key is created only once', async () => {
  const key = `rls-${RUN}-retry`;
  const body = {
    branchCode: CHT,
    orderType: 'delivery',
    deliveryAddress: 'RLS idempotency street, Chikwanha',
    deliveryLatitude: CHT_COORDS.latitude,
    deliveryLongitude: CHT_COORDS.longitude,
    paymentMethod: 'cash',
    items: [{ itemName: ITEM, quantity: 1, unitPrice: 0 }],
  };
  const first = await postOrder(f.custA.token, body, key);
  assert.equal(first.status, 201, JSON.stringify(first.body));
  const retry = await postOrder(f.custA.token, body, key);
  assert.equal(retry.status, 201);
  assert.equal(retry.replayed, 'true');
  assert.equal(retry.body.data.order_number, first.body.data.order_number);
  const rows = await must(service.from('orders').select('id').eq('delivery_address', body.deliveryAddress), 'orders by address') as any[];
  assert.equal(rows.length, 1, 'only one order row was written');
  // Another customer reusing the same key gets their own order, not customer A's.
  const other = await postOrder(f.custB.token, { ...body, deliveryAddress: 'RLS idempotency street B' }, key);
  assert.equal(other.status, 201, JSON.stringify(other.body));
  assert.notEqual(other.body.data.order_number, first.body.data.order_number);
  assert.equal(other.replayed, null);
});

test('customer app: a chosen branch must deliver to the pinned address', async () => {
  const result = await postOrder(f.custA.token, {
    branchCode: CHT,
    orderType: 'delivery',
    deliveryAddress: 'RLS far away, Bulawayo',
    deliveryLatitude: -20.15,
    deliveryLongitude: 28.58,
    paymentMethod: 'cash',
    items: [{ itemName: ITEM, quantity: 1, unitPrice: 0 }],
  });
  assert.equal(result.status, 400);
  assert.equal(result.body.success, false);
});

test('customer app: an unknown or foreign variant id is refused, not priced by the client', async () => {
  const result = await postOrder(f.custA.token, {
    branchCode: CHT,
    orderType: 'pickup',
    paymentMethod: 'cash',
    items: [{ itemName: ITEM, variantId: '00000000-0000-0000-0000-000000000000', quantity: 1, unitPrice: 0.01 }],
  });
  assert.equal(result.status, 400, JSON.stringify(result.body));
});

// ---------------------------------------------------------------------------
// Driver app and branch dashboard (Paramount UI) integration
// ---------------------------------------------------------------------------

test('driver app: identity includes the driver\'s own branch', async () => {
  const me = await api('GET', '/driver/auth/me', f.driverA.token);
  assert.equal(me.status, 200, JSON.stringify(me.body));
  assert.equal(me.body.data.branch.id, f.branch[CHT]);
  assert.ok(me.body.data.branch.name);
});

test('driver app: a driver updates only their own online state and profile fields', async () => {
  const before = await serviceRow('drivers', f.driverA.driverId);
  const otherBefore = await serviceRow('drivers', f.driverB.driverId);
  try {
    const off = await api('PATCH', '/driver/profile', f.driverA.token, { isOnline: false });
    assert.equal(off.status, 200, JSON.stringify(off.body));
    assert.equal((await serviceRow('drivers', f.driverA.driverId)).is_online, false);

    const on = await api('PATCH', '/driver/profile', f.driverA.token, { isOnline: true, phone: '+263 77 000 0000' });
    assert.equal(on.status, 200, JSON.stringify(on.body));
    assert.equal((await serviceRow('drivers', f.driverA.driverId)).is_online, true);

    // Fields outside the allowed set are rejected, not silently applied.
    const sneaky = await api('PATCH', '/driver/profile', f.driverA.token, { branch_id: f.branch[CBD], status: 'available' });
    assert.equal(sneaky.status, 400);
    assert.equal((await serviceRow('drivers', f.driverA.driverId)).branch_id, f.branch[CHT]);

    // Other drivers and other roles are untouched / refused.
    assert.equal((await serviceRow('drivers', f.driverB.driverId)).is_online, otherBefore.is_online);
    assert.equal((await api('PATCH', '/driver/profile', f.custA.token, { isOnline: false })).status, 403, 'customer token is refused on driver routes');
    assert.equal((await api('PATCH', '/driver/profile', undefined, { isOnline: false })).status, 401);
  } finally {
    await service.from('drivers').update({ is_online: before.is_online, status: before.status, phone: before.phone }).eq('id', f.driverA.driverId);
  }
});

test('customer app: nearby branches recommend the closest branch with the dish, with time estimates', async () => {
  const res = await api('POST', '/branches/nearby', undefined, { ...CHT_COORDS, dish: ITEM });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const { branches, recommendedCode, recommendedFor } = res.body.data;
  assert.equal(recommendedCode, CHT, 'standing at Chikwanha, Chikwanha should be recommended');
  assert.equal(recommendedFor, 'delivery');
  const cht = branches.find((branch: any) => branch.code === CHT);
  assert.equal(cht.dishStatus, 'available');
  assert.ok(cht.distanceKm < 1);
  assert.ok(cht.delivers);
  assert.ok(cht.prepMinutes >= 15 && cht.prepMinutes <= 60);
  assert.ok(cht.deliveryMinutes > cht.prepMinutes, 'delivery time includes travel and handover');
  // Fastest first.
  const times = branches.map((branch: any) => branch.deliveryMinutes ?? Infinity);
  assert.deepEqual(times, [...times].sort((a: number, b: number) => a - b));
  // No private fields leak.
  assert.ok(!('is_available' in cht) && !('queue' in cht));

  // A dish nobody sells: no recommendation, every branch says so.
  const none = await api('POST', '/branches/nearby', undefined, { ...CHT_COORDS, dish: `No Such Dish ${RUN}` });
  assert.equal(none.status, 200);
  assert.equal(none.body.data.recommendedCode, null);
  assert.ok(none.body.data.branches.every((branch: any) => branch.dishStatus === 'not_on_menu'));

  // Without a dish, every branch is ranked and dishStatus is absent.
  const plain = await api('POST', '/branches/nearby', undefined, CHT_COORDS);
  assert.equal(plain.status, 200);
  assert.ok(plain.body.data.branches.every((branch: any) => !('dishStatus' in branch)));

  // Bad input is refused.
  assert.equal((await api('POST', '/branches/nearby', undefined, { latitude: 200, longitude: 31 })).status, 400);
  assert.equal((await api('POST', '/branches/nearby', undefined, { ...CHT_COORDS, branch_id: 'x' })).status, 400);
});

test('customer app: a customer updates only their own name and phone', async () => {
  const before = await serviceRow('profiles', f.custA.profileId);
  const otherBefore = await serviceRow('profiles', f.custB.profileId);
  try {
    const res = await api('PATCH', '/auth/me', f.custA.token, { fullName: 'RLS Renamed', phone: '+263 77 111 2222' });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.fullName, 'RLS Renamed');
    const after = await serviceRow('profiles', f.custA.profileId);
    assert.equal(after.full_name, 'RLS Renamed');
    assert.equal(after.phone, '+263 77 111 2222');

    // An empty phone clears it.
    const cleared = await api('PATCH', '/auth/me', f.custA.token, { phone: '' });
    assert.equal(cleared.status, 200, JSON.stringify(cleared.body));
    assert.equal((await serviceRow('profiles', f.custA.profileId)).phone, null);

    // Email, role and unknown fields are rejected, not silently applied.
    for (const body of [{ email: 'x@example.com' }, { role: 'admin' }, { fullName: 'X', auth_user_id: f.custB.userId }]) {
      assert.equal((await api('PATCH', '/auth/me', f.custA.token, body)).status, 400, JSON.stringify(body));
    }
    assert.equal((await api('PATCH', '/auth/me', f.custA.token, { phone: 'not a phone' })).status, 400);
    assert.equal((await api('PATCH', '/auth/me', f.custA.token, {})).status, 400);

    // Other customers and other roles are untouched / refused.
    assert.equal((await serviceRow('profiles', f.custB.profileId)).full_name, otherBefore.full_name);
    assert.equal((await api('PATCH', '/auth/me', f.driverA.token, { fullName: 'Nope' })).status, 403, 'driver token is refused on customer routes');
    assert.equal((await api('PATCH', '/auth/me', undefined, { fullName: 'Nope' })).status, 401);
  } finally {
    await service.from('profiles').update({ full_name: before.full_name, phone: before.phone }).eq('id', f.custA.profileId);
  }
});

test('branch dashboard: manager saves a dish with category and sizes; staff and other branches cannot', async () => {
  const category = `RLS Test Category ${RUN}`;
  let itemId = '';
  try {
    const created = await api('POST', '/staff/menu', f.chtManager.token, {
      name: `RLS Test Item Sized ${RUN}`, price: 4, isAvailable: true, department: 'Drinks', category,
      variants: [{ label: 'Small', price: 3 }, { label: 'Large', price: 5 }],
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    itemId = created.body.data.id;
    f.menuItemIds.push(itemId);

    const menu = await api('GET', '/staff/menu', f.chtStaff.token);
    const row = menu.body.data.find((item: any) => item.id === itemId);
    const cat = Array.isArray(row.menu_categories) ? row.menu_categories[0] : row.menu_categories;
    assert.equal(cat.name, category);
    assert.equal(cat.department, 'drinks');
    assert.equal(row.is_alcoholic, true);
    assert.deepEqual(row.menu_item_variants.map((v: any) => v.label).sort(), ['Large', 'Small']);

    // Edit: keep Large (new price), drop Small, add Double.
    const large = row.menu_item_variants.find((v: any) => v.label === 'Large');
    const edited = await api('PATCH', `/staff/menu/${itemId}`, f.chtManager.token, {
      variants: [{ id: large.id, label: 'Large', price: 6 }, { label: 'Double', price: 8 }],
    });
    assert.equal(edited.status, 200, JSON.stringify(edited.body));
    const variants = await must(service.from('menu_item_variants').select('id, label, price').eq('menu_item_id', itemId), 'variants') as any[];
    assert.deepEqual(variants.map((v) => v.label).sort(), ['Double', 'Large']);
    assert.equal(Number(variants.find((v) => v.label === 'Large').price), 6);
    assert.ok(variants.some((v) => v.id === large.id), 'existing size kept its id');

    // Customer ordering with a size: the server's size price is used.
    const order = await api('POST', '/orders', f.custA.token, {
      branchCode: CHT, orderType: 'pickup', paymentMethod: 'cash',
      items: [{ itemName: `RLS Test Item Sized ${RUN}`, variantId: large.id, quantity: 1, unitPrice: 0.01 }],
    });
    assert.equal(order.status, 201, JSON.stringify(order.body));
    assert.equal(Number(order.body.data.subtotal ?? order.body.data.total), 6);

    // Plain staff cannot change sizes; another branch's manager cannot touch this item.
    assert.equal((await api('PATCH', `/staff/menu/${itemId}`, f.chtStaff.token, { variants: [] })).status, 403);
    const foreign = await api('PATCH', `/staff/menu/${itemId}`, f.cbdManager.token, { variants: [] });
    assert.equal(foreign.status, 400);
    assert.equal((await must(service.from('menu_item_variants').select('id').eq('menu_item_id', itemId), 'variants') as any[]).length, 2);
  } finally {
    if (itemId) {
      await service.from('menu_item_variants').delete().eq('menu_item_id', itemId);
      await service.from('menu_items').update({ category_id: null }).eq('id', itemId);
    }
    await service.from('menu_categories').delete().eq('name', category);
  }
});

test('branch dashboard: manager edits branch phone and address (restored afterwards)', async () => {
  const before = await serviceRow('branches', f.branch[CHT]);
  try {
    const result = await api('PATCH', '/staff/branch', f.chtManager.token, { phone: '+263 77 111 2222', address: 'RLS test address, Chikwanha' });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(result.body.data.phone, '+263 77 111 2222');
    assert.equal((await api('PATCH', '/staff/branch', f.chtStaff.token, { phone: '+263 77 333 4444' })).status, 403);
    const me = await api('GET', '/staff/auth/me', f.chtStaff.token);
    assert.equal(me.body.data.branch.address, 'RLS test address, Chikwanha');
  } finally {
    await service.from('branches').update({ phone: before.phone, address: before.address }).eq('id', f.branch[CHT]);
  }
});
