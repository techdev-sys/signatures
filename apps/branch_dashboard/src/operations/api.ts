/*
 * Branch dashboard data layer for the secured Signatures API.
 *
 * The screens call `api(path)` with short operation paths (/me, /orders,
 * /menu, /drivers, /branch, ...). Each one is translated here to the
 * matching branch-staff endpoint under /api/staff, which checks the staff
 * member's role and branch on every request.
 */
const preview = import.meta.env.VITE_UI_PREVIEW === '1';
export type Session = {
    accessToken: string;
    refreshToken: string;
};
export type Branch = {
    id: string;
    code: string;
    name: string;
    address: string;
    phone: string;
    accepting_orders: boolean;
    is_open: boolean;
};
export type Identity = {
    role: 'staff' | 'driver';
    branch: Branch;
    email: string;
    /** Demo super admin: can switch between every branch. */
    superAdmin?: boolean;
    branches?: { code: string; name: string; is_open: boolean }[];
};
export type MenuItem = {
    id: string;
    name: string;
    department: 'Food' | 'Drinks';
    category: string;
    description: string;
    image_url: string;
    price: number;
    available: boolean;
    menu_variants: {
        id?: string;
        label: string;
        price: number;
    }[];
};
export type OrderDelivery = {
    id: string;
    status: string;
    driver_id: string | null;
    created_at?: string;
    accepted_at?: string | null;
    picked_up_at?: string | null;
    drivers?: {
        id: string;
        full_name: string;
        driver_code: string;
    } | null;
};
export type Order = {
    id: string;
    order_number: string;
    subtotal?: number;
    delivery_fee?: number;
    deliveries?: OrderDelivery | OrderDelivery[] | null;
    customer_name: string;
    customer_phone: string;
    status: string;
    order_type: string;
    total: number;
    payment_status: string;
    notes: string;
    delivery_address: string;
    created_at: string;
    order_items: {
        id: string;
        item_name: string;
        variant_name: string;
        quantity: number;
        total_price: number;
    }[];
    order_events: {
        id: string;
        status: string;
        created_at: string;
    }[];
};
export type Driver = {
    id: string;
    driver_code: string;
    full_name: string;
    phone: string;
    is_online: boolean;
    status: string;
};
export type Delivery = {
    id: string;
    status: string;
    driver_id: string | null;
    created_at?: string;
    accepted_at?: string | null;
    picked_up_at?: string | null;
    orders: Order;
};
export const baseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api').replace(/\/$/, '');
let session: Session | null = null;
/** Branch a super admin is working in; sent as X-Branch-Code. Ignored for normal staff. */
let branchCode: string | null = localStorage.getItem('branch.superCode');
export const setBranchCode = (code: string | null) => {
    branchCode = code;
    if (code) localStorage.setItem('branch.superCode', code);
    else localStorage.removeItem('branch.superCode');
};
let onExpired = () => { };
let refresh: Promise<void> | null = null;
export const setExpiredHandler = (handler: () => void) => { onExpired = handler; };
export const clearSession = () => { session = null; };

const keep = (data: { session: { accessToken: string; refreshToken: string } }) => {
    session = { accessToken: data.session.accessToken, refreshToken: data.session.refreshToken };
};

export async function signIn(email: string, password: string) {
    if (preview) {
        session = { accessToken: 'preview', refreshToken: 'preview' };
        return;
    }
    const response = await request(`${baseUrl}/staff/auth/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
    const json = await response.json();
    if (!response.ok || !json.success)
        throw new Error(response.status === 401 ? 'Wrong email or password, or this account is not branch staff.' : json.message ?? 'Sign-in failed.');
    keep(json.data);
}
export async function signOut() {
    const token = session?.accessToken;
    session = null;
    if (token && !preview)
        await request(`${baseUrl}/staff/auth/sign-out`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => { });
}
async function renew() {
    if (!session)
        throw new Error('Please sign in again.');
    const response = await request(`${baseUrl}/staff/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: session.refreshToken }) });
    const json = await response.json();
    if (!response.ok || !json.success)
        throw new Error('Your session expired. Please sign in again.');
    keep(json.data);
}

type Envelope<T> = { data: T; count?: number };

/** One authenticated call to /api/staff, refreshing the session once on 401. */
async function staff<T>(path: string, body?: unknown, method = 'GET', retry = true): Promise<Envelope<T>> {
    const response = await request(`${baseUrl}/staff${path}`, {
        method,
        headers: { Authorization: `Bearer ${session?.accessToken ?? ''}`, ...(branchCode ? { 'X-Branch-Code': branchCode } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (response.status === 401 && retry && session) {
        try {
            refresh ??= renew().finally(() => { refresh = null; });
            await refresh;
        }
        catch {
            clearSession();
            onExpired();
            throw new Error('Your session expired. Please sign in again.');
        }
        return staff<T>(path, body, method, false);
    }
    const json = await response.json().catch(() => ({}));
    if (!response.ok || !json.success) {
        if (response.status === 401) {
            clearSession();
            onExpired();
        }
        throw new Error(json.message ?? 'Could not complete this request. Retry shortly.');
    }
    return json;
}

/* ---------- shape adapters (API rows -> screen types) ---------- */

type ApiBranch = { id: string; code: string; name: string; address: string | null; phone?: string | null; is_open: boolean; accepting_orders: boolean };
const toBranch = (branch: ApiBranch): Branch => ({ ...branch, address: branch.address ?? '', phone: branch.phone ?? '' });

const one = <T,>(value: T | T[] | null | undefined): T | null => Array.isArray(value) ? value[0] ?? null : value ?? null;

type ApiOrder = Omit<Order, 'order_events' | 'deliveries' | 'customer_phone' | 'notes' | 'delivery_address' | 'order_items'> & {
    customer_phone: string | null;
    notes: string | null;
    delivery_address: string | null;
    deliveries: (OrderDelivery & { delivered_at?: string | null; drivers?: OrderDelivery['drivers'] | OrderDelivery['drivers'][] }) | (OrderDelivery & { delivered_at?: string | null })[] | null;
    order_items: (Omit<Order['order_items'][number], 'variant_name'> & { variant_name: string | null })[];
};

/** The API keeps no event log, so the timeline is rebuilt from known timestamps. */
function toOrder(order: ApiOrder): Order {
    const delivery = one(order.deliveries) as (OrderDelivery & { delivered_at?: string | null; drivers?: unknown }) | null;
    const events: Order['order_events'] = [{ id: `${order.id}-placed`, status: 'confirmed', created_at: order.created_at }];
    if (delivery?.created_at) events.push({ id: `${delivery.id}-requested`, status: 'awaiting_driver', created_at: delivery.created_at });
    if (delivery?.accepted_at) events.push({ id: `${delivery.id}-accepted`, status: 'driver_assigned', created_at: delivery.accepted_at });
    if (delivery?.picked_up_at) events.push({ id: `${delivery.id}-picked`, status: 'picked_up', created_at: delivery.picked_up_at });
    if (delivery?.delivered_at) events.push({ id: `${delivery.id}-delivered`, status: 'delivered', created_at: delivery.delivered_at });
    return {
        ...order,
        subtotal: order.subtotal === undefined ? undefined : Number(order.subtotal),
        delivery_fee: order.delivery_fee === undefined ? undefined : Number(order.delivery_fee),
        total: Number(order.total),
        customer_phone: order.customer_phone ?? '',
        notes: order.notes ?? '',
        delivery_address: order.delivery_address ?? '',
        deliveries: delivery ? { ...delivery, drivers: one(delivery.drivers as OrderDelivery['drivers'] | OrderDelivery['drivers'][]) } : null,
        order_items: order.order_items.map(item => ({ ...item, variant_name: item.variant_name ?? '', total_price: Number(item.total_price) })),
        order_events: events,
    };
}

type ApiMenuItem = {
    id: string; name: string; description: string | null; price: number | string; image_url: string | null;
    is_available: boolean; is_alcoholic: boolean;
    menu_categories: { name: string; department: string | null } | { name: string; department: string | null }[] | null;
    menu_item_variants: { id: string; label: string; price: number | string; is_available: boolean }[] | null;
};
function toMenuItem(item: ApiMenuItem): MenuItem {
    const category = one(item.menu_categories);
    const department = category?.department?.toLowerCase() === 'drinks' || (!category?.department && item.is_alcoholic) ? 'Drinks' : 'Food';
    return {
        id: item.id,
        name: item.name,
        department,
        category: category?.name ?? '',
        description: item.description ?? '',
        image_url: item.image_url ?? '',
        price: Number(item.price),
        available: item.is_available,
        menu_variants: (item.menu_item_variants ?? []).filter(v => v.is_available).map(v => ({ id: v.id, label: v.label, price: Number(v.price) })),
    };
}

const TERMINAL = ['completed', 'delivered', 'cancelled', 'rejected'];
const PAGE = 25;

/* ---------- operation router ---------- */

export async function api<T>(path: string, body?: unknown, method = 'GET'): Promise<Envelope<T>> {
    if (preview)
        return (await import('./preview')).previewApi<T>(path, body, method);
    const url = new URL(path, 'http://ops');
    const route = url.pathname;
    const q = url.searchParams;
    const input = (body ?? {}) as Record<string, unknown>;
    const out = (data: unknown, count?: number) => ({ data: data as T, count });

    if (route === '/me') {
        type Me = { email: string; branch: ApiBranch; superAdmin?: boolean; branches?: Identity['branches'] };
        let me: Me;
        try { me = (await staff<Me>('/auth/me')).data; }
        catch (e) {
            // A remembered super-admin branch that no longer exists: fall back to the default.
            if (!branchCode) throw e;
            setBranchCode(null);
            me = (await staff<Me>('/auth/me')).data;
        }
        if (!me.superAdmin && branchCode) setBranchCode(null);
        return out({ role: 'staff', email: me.email, branch: toBranch(me.branch), superAdmin: me.superAdmin === true, branches: me.branches } satisfies Identity);
    }

    if (route === '/orders' && method === 'GET') {
        const { data } = await staff<ApiOrder[]>('/orders');
        let list = data.map(toOrder);
        list = q.get('history') === '1' ? list.filter(o => TERMINAL.includes(o.status)) : list.filter(o => !TERMINAL.includes(o.status));
        const status = q.get('status');
        const search = q.get('search')?.toLowerCase();
        const from = q.get('from');
        const to = q.get('to');
        if (status) list = list.filter(o => o.status === status);
        if (search) list = list.filter(o => o.order_number.toLowerCase().includes(search) || o.customer_name.toLowerCase().includes(search));
        if (from) list = list.filter(o => new Date(o.created_at) >= new Date(`${from}T00:00:00+02:00`));
        if (to) list = list.filter(o => new Date(o.created_at) <= new Date(`${to}T23:59:59+02:00`));
        list.sort((a, b) => b.created_at.localeCompare(a.created_at));
        const page = Number(q.get('page') ?? 0);
        return out(list.slice(page * PAGE, page * PAGE + PAGE), list.length);
    }

    const action = route.match(/^\/orders\/([^/]+)\/(status|dispatch|assign)$/);
    if (action) {
        const orderNumber = decodeURIComponent(action[1]);
        if (action[2] === 'assign') {
            const { data } = await staff('/deliveries/assign', { orderNumber, driverId: input.driverId }, 'POST');
            return out(data);
        }
        if (action[2] === 'dispatch') {
            const { data } = await staff('/deliveries/request', { orderNumber }, 'POST');
            return out(data);
        }
        // Cash collection is confirmed in the UI; the API records the status change.
        const { data } = await staff(`/orders/${encodeURIComponent(orderNumber)}/status`, { status: input.status }, 'PATCH');
        return out(data);
    }

    if (route === '/menu' && method === 'GET') {
        const { data } = await staff<ApiMenuItem[]>('/menu');
        return out(data.map(toMenuItem).sort((a, b) => a.name.localeCompare(b.name)));
    }

    if (route === '/menu' && method === 'POST') {
        const item = input as unknown as MenuItem & { variants?: { id?: string; label: string; price: number }[] };
        const payload = {
            name: item.name,
            description: item.description ?? '',
            price: Number(item.price),
            imageUrl: item.image_url ?? '',
            isAvailable: item.available,
            department: item.department,
            ...(item.category?.trim() ? { category: item.category.trim() } : {}),
            variants: (item.variants ?? item.menu_variants ?? []).map(v => ({ ...(v.id ? { id: v.id } : {}), label: v.label, price: Number(v.price) })),
        };
        const { data } = item.id
            ? await staff(`/menu/${encodeURIComponent(item.id)}`, payload, 'PATCH')
            : await staff('/menu', payload, 'POST');
        return out(data);
    }

    if (route === '/drivers') {
        type ApiDriverDelivery = { id: string; driver_id: string | null; status: string; delivery_address: string | null; created_at: string; orders: { order_number: string; customer_name: string; total: number | string } | { order_number: string; customer_name: string; total: number | string }[] };
        const { data } = await staff<{ drivers: (Driver & { phone: string | null })[]; deliveries: ApiDriverDelivery[] }>('/drivers');
        return out({
            drivers: data.drivers.map(d => ({ ...d, phone: d.phone ?? '' })),
            deliveries: data.deliveries.map(d => {
                const order = one(d.orders);
                return {
                    id: d.id, status: d.status, driver_id: d.driver_id, created_at: d.created_at,
                    orders: toOrder({ id: d.id, order_number: order?.order_number ?? '', customer_name: order?.customer_name ?? '', total: Number(order?.total ?? 0), status: d.status, order_type: 'delivery', payment_status: '', created_at: d.created_at, customer_phone: null, notes: null, delivery_address: d.delivery_address, deliveries: null, order_items: [] }),
                } satisfies Delivery;
            }),
        });
    }

    if (route === '/branch' && method === 'PATCH') {
        const { data } = await staff<ApiBranch>('/branch', {
            acceptingOrders: input.accepting_orders === true,
            ...(typeof input.phone === 'string' && input.phone.trim() ? { phone: input.phone.trim() } : {}),
            ...(typeof input.address === 'string' && input.address.trim() ? { address: input.address.trim() } : {}),
        }, 'PATCH');
        return out(toBranch(data));
    }

    throw new Error('This action is not available.');
}

export const money = (value: number | string) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(value));
export const label = (value: string) => value.replaceAll('_', ' ').replace(/^./, v => v.toUpperCase());
export const time = (value: string) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Harare' }).format(new Date(value));
async function request(input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
        return await fetch(input, { ...init, signal: controller.signal });
    }
    catch {
        throw new Error(controller.signal.aborted ? 'The request timed out. Check your connection and retry.' : 'Could not reach the service. Check your connection and retry.');
    }
    finally {
        clearTimeout(timer);
    }
}
