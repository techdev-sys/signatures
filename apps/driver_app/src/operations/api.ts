import { NativeModules, Platform, TurboModuleRegistry } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/*
 * Driver data layer for the secured Signatures API.
 *   Auth:        /driver/auth/{sign-in,refresh,me,sign-out}
 *   Profile:     PATCH /driver/profile
 *   Deliveries:  /deliveries/{available,active,completed}, /deliveries/:id/{accept,status}
 * The screens only see the types below, so they stay unchanged.
 */

export type Session = {
  accessToken: string;
  refreshToken: string;
};
export type Driver = {
  id: string;
  full_name: string;
  phone: string;
  is_online: boolean;
  status: string;
  driver_code: string;
};
export type Identity = {
  role: string;
  email: string;
  branch: {
    id: string;
    name: string;
    address: string;
    phone: string;
  };
  driver: Driver;
};
export type Delivery = {
  id: string;
  status: string;
  earnings: number;
  driver_earnings: number;
  delivery_address: string;
  created_at: string;
  delivered_at: string | null;
  accepted_at?: string | null;
  picked_up_at?: string | null;
  distance_km?: number | null;
  estimated_minutes?: number | null;
  orders: {
    order_number: string;
    customer_name: string;
    customer_phone: string | null;
    total: number;
    subtotal?: number;
    delivery_fee?: number;
    notes?: string | null;
    payment_method?: string;
    branches: {
      name: string;
      address: string;
    };
    order_items: {
      id: string;
      quantity: number;
      item_name: string;
      variant_name: string;
    }[];
  };
};
export type Earnings = {
  today: number;
  week: number;
  todayCount: number;
  weekCount: number;
  allTime: number;
};
export type DeliveryKind = 'available' | 'active' | 'completed';

/** Dev server host. RN's new architecture exposes it only via SourceCode.getConstants(). */
function metroHost(): string | undefined {
  let url: unknown;
  try { url = TurboModuleRegistry.get<any>('SourceCode')?.getConstants?.()?.scriptURL; } catch { /* legacy bridge below */ }
  if (typeof url !== 'string' || !url) url = NativeModules.SourceCode?.scriptURL;
  return typeof url === 'string' ? url.match(/^[a-z]+:\/\/([^/:]+)/i)?.[1] : undefined;
}
export const API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '')
  ?? `http://${Platform.OS === 'web' ? 'localhost' : metroHost() ?? 'localhost'}:4000/api`;

const SESSION_KEY = 'paramount-driver-session';
let session: Session | null = null;
let expired = () => { };
let renewing: Promise<void> | null = null;
export const onExpired = (handler: () => void) => { expired = handler; };

async function remember(value: Session | null) {
  session = value;
  if (Platform.OS === 'web') return;
  if (value) await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(value));
  else await SecureStore.deleteItemAsync(SESSION_KEY);
}

const keepSession = (data: { session: { accessToken: string; refreshToken: string } }) =>
  remember({ accessToken: data.session.accessToken, refreshToken: data.session.refreshToken });

export async function restoreSession() {
  if (Platform.OS === 'web') return false;
  const saved = await SecureStore.getItemAsync(SESSION_KEY);
  if (!saved) return false;
  try {
    session = JSON.parse(saved);
    await refreshSession();
    return true;
  } catch {
    await remember(null);
    return false;
  }
}

export async function login(email: string, password: string) {
  const response = await request(`${API_URL}/driver/auth/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const json = await response.json();
  if (!response.ok || !json.success) {
    throw new Error(response.status === 401 ? 'Wrong email or password, or this account is not a driver.' : json.message ?? 'Could not sign in.');
  }
  await keepSession(json.data);
}

export async function logout() {
  const token = session?.accessToken;
  await remember(null);
  if (token) await request(`${API_URL}/driver/auth/sign-out`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => { });
}

async function refreshSession() {
  const response = await request(`${API_URL}/driver/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: session?.refreshToken }) });
  const json = await response.json();
  if (!response.ok || !json.success) throw new Error('Session expired.');
  await keepSession(json.data);
}

async function call<T>(path: string, body?: unknown, method = 'GET', retry = true): Promise<T> {
  const response = await request(`${API_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${session?.accessToken ?? ''}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (response.status === 401 && retry && session) {
    try {
      renewing ??= refreshSession().finally(() => { renewing = null; });
      await renewing;
    } catch {
      await remember(null);
      expired();
      throw new Error('Your session expired. Sign in again.');
    }
    return call<T>(path, body, method, false);
  }
  const json = await response.json().catch(() => ({}));
  if (!response.ok || !json.success) {
    if (response.status === 401) {
      await remember(null);
      expired();
    }
    throw new Error(json.message ?? 'Request failed. Please retry.');
  }
  return json.data as T;
}

type ApiIdentity = {
  email: string;
  driver: { id: string; full_name: string; phone: string | null; is_online: boolean; status: string; driver_code: string };
  branch: { id: string; name: string; address: string | null; phone: string | null } | null;
};

export async function getIdentity(): Promise<Identity> {
  const me = await call<ApiIdentity>('/driver/auth/me');
  return {
    role: 'driver',
    email: me.email,
    driver: { ...me.driver, phone: me.driver.phone ?? '' },
    branch: { id: me.branch?.id ?? '', name: me.branch?.name ?? 'Your branch', address: me.branch?.address ?? '', phone: me.branch?.phone ?? '' },
  };
}

type ApiDelivery = Omit<Delivery, 'driver_earnings' | 'orders'> & {
  earnings: number | string | null;
  distance_km?: number | string | null;
  orders: Omit<Delivery['orders'], 'branches' | 'order_items'> & {
    delivery_address?: string | null;
    branches: { name: string; address: string | null } | { name: string; address: string | null }[] | null;
    order_items: { id: string; quantity: number; item_name: string; variant_name: string | null }[];
  };
};

function toDelivery(job: ApiDelivery): Delivery {
  const branch = Array.isArray(job.orders.branches) ? job.orders.branches[0] : job.orders.branches;
  const earnings = Number(job.earnings ?? 0);
  return {
    ...job,
    earnings,
    driver_earnings: earnings,
    distance_km: job.distance_km === null || job.distance_km === undefined ? null : Number(job.distance_km),
    delivery_address: job.delivery_address ?? job.orders.delivery_address ?? '',
    orders: {
      ...job.orders,
      total: Number(job.orders.total),
      branches: { name: branch?.name ?? '', address: branch?.address ?? '' },
      order_items: (job.orders.order_items ?? []).map(item => ({ ...item, variant_name: item.variant_name ?? '' })),
    },
  };
}

export async function getDeliveries(kind: DeliveryKind): Promise<Delivery[]> {
  return (await call<ApiDelivery[]>(`/deliveries/${kind}`)).map(toDelivery);
}

export const acceptDelivery = (id: string) => call(`/deliveries/${encodeURIComponent(id)}/accept`, {}, 'POST');

export const updateDeliveryStatus = (id: string, status: string) =>
  call(`/deliveries/${encodeURIComponent(id)}/status`, { status }, 'PATCH');

export const updateProfile = (changes: { isOnline?: boolean; fullName?: string; phone?: string }) =>
  call('/driver/profile', changes, 'PATCH');

/** Totals from delivered jobs (Harare calendar day for "today", last 7 days for "week"). */
export function summariseEarnings(completed: Delivery[]): Earnings {
  const day = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Africa/Harare' });
  const today = day(new Date().toISOString());
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const sum = (list: Delivery[]) => list.reduce((total, job) => total + Number(job.earnings || 0), 0);
  const todayJobs = completed.filter(job => job.delivered_at && day(job.delivered_at) === today);
  const weekJobs = completed.filter(job => job.delivered_at && new Date(job.delivered_at).getTime() >= weekAgo);
  return { today: sum(todayJobs), todayCount: todayJobs.length, week: sum(weekJobs), weekCount: weekJobs.length, allTime: sum(completed) };
}

export const money = (value: number | string) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(value));
export const label = (value: string) => value.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());

async function request(input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch {
    throw new Error(controller.signal.aborted ? 'The request timed out. Check your connection and retry.' : 'Could not reach the service. Check your connection and retry.');
  } finally {
    clearTimeout(timer);
  }
}
