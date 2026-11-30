const API_URL =
  import.meta.env.VITE_API_URL?.replace(/\/$/, '') ??
  'http://localhost:4000/api';

const SESSION_KEY = 'signatures.admin.session';

export type AdminUser = {
  id: string;
  email: string;
  fullName: string;
  role: 'owner' | 'admin';
};

type AdminSession = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number | null;
};

type AuthResult = {
  user: AdminUser;
  session: AdminSession;
};

export type AdminOverview = {
  period: 'today' | 'week';
  generatedAt: string;
  metrics: {
    grossSales: number;
    totalOrders: number;
    activeOrders: number;
    completedOrders: number;
    averageOrderValue: number;
    activeDeliveries: number;
    driversOnline: number;
    driversAvailable: number;
  };
  branchPerformance: {
    id: string;
    name: string;
    code: string;
    city: string | null;
    isOpen: boolean;
    acceptingOrders: boolean;
    orders: number;
    activeOrders: number;
    completedOrders: number;
    grossSales: number;
    driversOnline: number;
  }[];
  statusCounts: Record<string, number>;
  recentOrders: {
    id: string;
    orderNumber: string;
    customerName: string;
    branchName: string;
    type: string;
    status: string;
    total: number;
    paymentStatus: string;
    createdAt: string;
  }[];
};

type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data: T;
};

function readSession() {
  const value = localStorage.getItem(SESSION_KEY);
  return value ? (JSON.parse(value) as AdminSession) : null;
}

function saveSession(session: AdminSession | null) {
  if (session) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } else {
    localStorage.removeItem(SESSION_KEY);
  }
}

async function readResponse<T>(response: Response) {
  const data = (await response.json()) as ApiResponse<T>;

  if (!response.ok || !data.success) {
    throw new Error(data.message ?? 'Admin request failed');
  }

  return data.data;
}

async function refreshSession() {
  const session = readSession();

  if (!session) {
    throw new Error('No admin session');
  }

  const response = await fetch(`${API_URL}/admin/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: session.refreshToken }),
  });
  const result = await readResponse<AuthResult>(response);
  saveSession(result.session);
  return result;
}

async function adminFetch(path: string, init: { method?: string; body?: unknown } = {}) {
  let session = readSession();

  if (!session) {
    throw new Error('Please sign in');
  }

  const send = (token: string) =>
    fetch(`${API_URL}${path}`, {
      method: init.method ?? 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });

  let response = await send(session.accessToken);

  if (response.status === 401) {
    const refreshed = await refreshSession();
    session = refreshed.session;
    response = await send(session.accessToken);
  }

  return response;
}

export async function signIn(email: string, password: string) {
  const response = await fetch(`${API_URL}/admin/auth/sign-in`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const result = await readResponse<AuthResult>(response);
  saveSession(result.session);
  return result.user;
}

export async function restoreAdmin() {
  if (!readSession()) return null;

  try {
    const response = await adminFetch('/admin/auth/me');
    return await readResponse<AdminUser>(response);
  } catch {
    saveSession(null);
    return null;
  }
}

export async function signOut() {
  const session = readSession();

  try {
    if (session) {
      await fetch(`${API_URL}/admin/auth/sign-out`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
      });
    }
  } finally {
    saveSession(null);
  }
}

export async function getOverview(period: 'today' | 'week') {
  const response = await adminFetch(
    `/admin/overview?period=${period}`,
  );
  return readResponse<AdminOverview>(response);
}

export type AdminDriver = {
  id: string;
  driverCode: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  vehicleType: string | null;
  isOnline: boolean;
  status: string;
  hasAccount: boolean;
  branchName: string | null;
  branchCode: string | null;
};

export async function listDrivers() {
  const response = await adminFetch('/admin/drivers');
  return readResponse<AdminDriver[]>(response);
}

export async function createDriverAccount(input: {
  driverCode: string;
  email: string;
  password: string;
}) {
  const response = await adminFetch('/admin/drivers/account', {
    method: 'POST',
    body: input,
  });
  return readResponse<{ email: string; driverCode: string; fullName: string }>(response);
}

export type ListPeriod = 'today' | 'week' | 'month' | 'all';

export type AdminBranch = {
  id: string; name: string; code: string; address: string | null; city: string | null; phone: string | null; email: string | null;
  isOpen: boolean; acceptingOrders: boolean; updatedAt: string;
  weekOrders: number; activeOrders: number; weekSales: number;
  drivers: number; driversOnline: number; menuItems: number; menuUnavailable: number;
};

export type AdminOrder = {
  id: string; orderNumber: string; type: string; status: string;
  customerName: string; customerPhone: string | null; deliveryAddress: string | null;
  subtotal: number; deliveryFee: number; total: number; paymentMethod: string | null; paymentStatus: string;
  notes: string | null; createdAt: string; updatedAt: string; branchName: string; branchCode: string | null;
  items: { id: string; name: string; variant: string | null; quantity: number; unitPrice: number; totalPrice: number }[];
};

export type AdminDelivery = {
  id: string; status: string; deliveryAddress: string | null; distanceKm: number | null; estimatedMinutes: number | null;
  driverEarnings: number | null; requestedAt: string | null; acceptedAt: string | null; arrivedAt: string | null;
  pickedUpAt: string | null; deliveredAt: string | null; createdAt: string;
  driverName: string | null; driverCode: string | null; driverPhone: string | null;
  orderNumber: string | null; customerName: string | null; customerPhone: string | null; orderTotal: number | null;
  branchName: string | null; branchCode: string | null;
};

export async function listBranches() {
  return readResponse<AdminBranch[]>(await adminFetch('/admin/branches'));
}

export async function listOrders(period: ListPeriod) {
  return readResponse<AdminOrder[]>(await adminFetch(`/admin/orders?period=${period}`));
}

export async function listDeliveries(period: ListPeriod) {
  return readResponse<AdminDelivery[]>(await adminFetch(`/admin/deliveries?period=${period}`));
}
