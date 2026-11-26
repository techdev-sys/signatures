import AsyncStorage from '@react-native-async-storage/async-storage';

import { API_URL } from './apiConfig';

export type AuthenticatedDriver = {
  id: string;
  email: string;
  driver: {
    id: string;
    auth_user_id: string;
    branch_id: string;
    driver_code: string;
    full_name: string;
    phone: string | null;
    email: string | null;
    vehicle_type: string | null;
    vehicle_registration: string | null;
    rating: number | string | null;
    is_online: boolean;
    status: string;
  };
};

type DriverSession = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number | null;
};

type AuthResult = {
  user: AuthenticatedDriver;
  session: DriverSession;
};

type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data: T;
};

const SESSION_KEY = 'signatures.driver.auth-session';
let currentSession: DriverSession | null = null;
let refreshPromise: Promise<AuthResult> | null = null;

async function readResponse<T>(response: Response) {
  const data = (await response.json()) as ApiResponse<T>;
  if (!response.ok || !data.success) {
    throw new Error(data.message ?? 'Driver authentication failed');
  }
  return data.data;
}

async function saveSession(session: DriverSession | null) {
  currentSession = session;
  if (session) {
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } else {
    await AsyncStorage.removeItem(SESSION_KEY);
  }
}

async function loadSession() {
  if (currentSession) return currentSession;
  const stored = await AsyncStorage.getItem(SESSION_KEY);
  if (!stored) return null;
  currentSession = JSON.parse(stored) as DriverSession;
  return currentSession;
}

async function refreshSession() {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const session = await loadSession();
    if (!session) throw new Error('No saved driver session');
    const response = await fetch(`${API_URL}/driver/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
    });
    const result = await readResponse<AuthResult>(response);
    await saveSession(result.session);
    return result;
  })();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

export async function signInDriver(email: string, password: string) {
  const response = await fetch(`${API_URL}/driver/auth/sign-in`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const result = await readResponse<AuthResult>(response);
  await saveSession(result.session);
  return result.user;
}

export async function restoreDriverSession() {
  const session = await loadSession();
  if (!session) return null;
  const response = await fetch(`${API_URL}/driver/auth/me`, {
    headers: { Authorization: `Bearer ${session.accessToken}` },
  });
  if (response.ok) return readResponse<AuthenticatedDriver>(response);

  try {
    return (await refreshSession()).user;
  } catch (error) {
    await saveSession(null);
    throw error;
  }
}

export async function driverAuthenticatedFetch(
  input: string,
  init: RequestInit = {},
) {
  let session = await loadSession();
  if (!session) throw new Error('Please sign in to continue');

  const send = (accessToken: string) => fetch(input, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${accessToken}` },
  });

  let response = await send(session.accessToken);
  if (response.status === 401) {
    const refreshed = await refreshSession();
    session = refreshed.session;
    response = await send(session.accessToken);
  }
  return response;
}

export async function signOutDriver() {
  const session = await loadSession();
  try {
    if (session) {
      await fetch(`${API_URL}/driver/auth/sign-out`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
    }
  } finally {
    await saveSession(null);
  }
}
