import type { Session, User } from '@supabase/supabase-js';

import {
  createServerSupabaseClient,
  supabase,
} from '../../database/supabase.js';
import {
  getAdminRole,
} from '../../middleware/adminAuth.js';

function serializeAdmin(user: User) {
  const role = getAdminRole(user);

  if (!role) {
    throw new Error('Owner or admin access is required');
  }

  return {
    id: user.id,
    email: user.email ?? '',
    fullName:
      typeof user.user_metadata?.full_name === 'string'
        ? user.user_metadata.full_name
        : user.email?.split('@')[0] ?? 'Signatures Admin',
    role,
  };
}

function serializeSession(session: Session) {
  return {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt: session.expires_at ?? null,
  };
}

export async function signInAdmin(
  email: string,
  password: string,
) {
  const client = createServerSupabaseClient();
  const { data, error } =
    await client.auth.signInWithPassword({
      email,
      password,
    });

  if (error || !data.user || !data.session) {
    throw new Error(error?.message ?? 'Failed to sign in');
  }

  return {
    user: serializeAdmin(data.user),
    session: serializeSession(data.session),
  };
}

export async function refreshAdminSession(
  refreshToken: string,
) {
  const client = createServerSupabaseClient();
  const { data, error } = await client.auth.refreshSession({
    refresh_token: refreshToken,
  });

  if (error || !data.user || !data.session) {
    throw new Error(
      error?.message ?? 'Failed to refresh admin session',
    );
  }

  return {
    user: serializeAdmin(data.user),
    session: serializeSession(data.session),
  };
}

export function serializeCurrentAdmin(user: User) {
  return serializeAdmin(user);
}

export async function signOutAdmin(accessToken: string) {
  const { error } = await supabase.auth.admin.signOut(
    accessToken,
    'local',
  );

  if (error) {
    throw new Error(error.message);
  }
}

export async function createBranchStaffAccount(input: {
  email: string;
  password: string;
  fullName: string;
  role: 'branch_staff' | 'branch_manager';
  branchCode: string;
}) {
  const { data: branch, error: branchError } = await supabase
    .from('branches')
    .select('id, name, code')
    .eq('code', input.branchCode)
    .single();

  if (branchError || !branch) {
    throw new Error('Branch not found');
  }

  const { data, error } = await supabase.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: {
      full_name: input.fullName,
    },
    app_metadata: {
      role: input.role,
      branch_id: branch.id,
    },
  });

  if (error || !data.user) {
    throw new Error(error?.message ?? 'Failed to create staff account');
  }

  return {
    id: data.user.id,
    email: data.user.email ?? input.email,
    fullName: input.fullName,
    role: input.role,
    branch,
  };
}

export async function createDriverAccount(input: {
  email: string;
  password: string;
  driverCode: string;
}) {
  const { data: driver, error: driverError } = await supabase
    .from('drivers')
    .select('id, driver_code, full_name, auth_user_id')
    .eq('driver_code', input.driverCode)
    .single();

  if (driverError || !driver) throw new Error('Driver not found');
  if (driver.auth_user_id) throw new Error('This driver already has an account');

  const { data, error } = await supabase.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: { full_name: driver.full_name },
    app_metadata: { role: 'driver' },
  });

  if (error || !data.user) {
    throw new Error(error?.message ?? 'Failed to create driver account');
  }

  const { error: linkError } = await supabase
    .from('drivers')
    .update({ auth_user_id: data.user.id, email: input.email })
    .eq('id', driver.id)
    .is('auth_user_id', null);

  if (linkError) {
    await supabase.auth.admin.deleteUser(data.user.id);
    throw new Error(`Failed to link driver account: ${linkError.message}`);
  }

  return {
    id: data.user.id,
    email: input.email,
    role: 'driver' as const,
    driverCode: driver.driver_code,
    fullName: driver.full_name,
  };
}
