import type { Session, User } from '@supabase/supabase-js';

import {
  createServerSupabaseClient,
  createUserSupabaseClient,
  supabase,
} from '../../database/supabase.js';
import { loadAuthenticatedDriver } from '../../middleware/driverAuth.js';

function serializeSession(session: Session) {
  return {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt: session.expires_at ?? null,
  };
}

export async function serializeDriver(user: User, accessToken: string) {
  const db = createUserSupabaseClient(accessToken);
  const driver = await loadAuthenticatedDriver(user, db);
  const { data: branch } = await db
    .from('branches')
    .select('id, name, code, address, phone')
    .eq('id', driver.branch_id)
    .maybeSingle();

  return {
    id: user.id,
    email: user.email ?? driver.email ?? '',
    driver,
    branch: branch ?? null,
  };
}

export async function signInDriver(email: string, password: string) {
  const client = createServerSupabaseClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });

  if (error || !data.user || !data.session) {
    throw new Error(error?.message ?? 'Failed to sign in');
  }

  return {
    user: await serializeDriver(data.user, data.session.access_token),
    session: serializeSession(data.session),
  };
}

export async function refreshDriverSession(refreshToken: string) {
  const client = createServerSupabaseClient();
  const { data, error } = await client.auth.refreshSession({ refresh_token: refreshToken });

  if (error || !data.user || !data.session) {
    throw new Error(error?.message ?? 'Failed to refresh driver session');
  }

  return {
    user: await serializeDriver(data.user, data.session.access_token),
    session: serializeSession(data.session),
  };
}

export async function signOutDriver(accessToken: string) {
  const { error } = await supabase.auth.admin.signOut(accessToken, 'local');
  if (error) throw new Error(error.message);
}
