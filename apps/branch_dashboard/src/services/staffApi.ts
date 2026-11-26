export type StaffBranch = {
  id: string;
  name: string;
  code: string;
  address: string;
  city: string;
  is_open: boolean;
  accepting_orders: boolean;
};

export type StaffUser = {
  id: string;
  email: string;
  fullName: string;
  role: 'branch_staff' | 'branch_manager';
  branch: StaffBranch;
};

type StaffSession = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number | null;
};

type AuthResult = {
  user: StaffUser;
  session: StaffSession;
};

type ApiEnvelope<T> = {
  success: boolean;
  message?: string;
  data: T;
};

export const API_URL =
  import.meta.env.VITE_API_URL?.replace(/\/$/, '') ??
  'http://localhost:4000/api';

const SESSION_KEY = 'signatures_branch_staff_session';

function readSession() {
  try {
    const value = localStorage.getItem(SESSION_KEY);
    return value ? (JSON.parse(value) as StaffSession) : null;
  } catch {
    return null;
  }
}

function saveSession(session: StaffSession | null) {
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(SESSION_KEY);
}

async function readJson<T>(response: Response) {
  const payload = (await response.json()) as ApiEnvelope<T>;
  if (!response.ok || !payload.success) {
    throw new Error(payload.message ?? 'Request failed');
  }
  return payload.data;
}

async function refreshStoredSession() {
  const current = readSession();
  if (!current?.refreshToken) throw new Error('Your session has expired');

  const response = await fetch(`${API_URL}/staff/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: current.refreshToken }),
  });
  const result = await readJson<AuthResult>(response);
  saveSession(result.session);
  return result;
}

export async function signInStaff(email: string, password: string) {
  const response = await fetch(`${API_URL}/staff/auth/sign-in`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const result = await readJson<AuthResult>(response);
  saveSession(result.session);
  return result.user;
}

export async function restoreStaff() {
  const session = readSession();
  if (!session) return null;

  try {
    const response = await fetch(`${API_URL}/staff/auth/me`, {
      headers: { Authorization: `Bearer ${session.accessToken}` },
    });
    return await readJson<StaffUser>(response);
  } catch {
    try {
      return (await refreshStoredSession()).user;
    } catch {
      saveSession(null);
      return null;
    }
  }
}

export async function signOutStaff() {
  const session = readSession();
  try {
    if (session) {
      await fetch(`${API_URL}/staff/auth/sign-out`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
    }
  } finally {
    saveSession(null);
  }
}

export async function staffFetch(path: string, init: RequestInit = {}) {
  let session = readSession();
  if (!session) throw new Error('Please sign in again');

  const send = (accessToken: string) =>
    fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        ...init.headers,
        Authorization: `Bearer ${accessToken}`,
      },
    });

  let response = await send(session.accessToken);
  if (response.status === 401) {
    const refreshed = await refreshStoredSession();
    session = refreshed.session;
    response = await send(session.accessToken);
  }
  return response;
}

export async function updateBranchAvailability(
  acceptingOrders: boolean,
) {
  const response = await staffFetch('/staff/branch', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ acceptingOrders }),
  });
  return readJson<StaffBranch>(response);
}
