import type { Session, User } from '@supabase/supabase-js';

import {
  createServerSupabaseClient,
  supabase,
} from '../../database/supabase.js';
import {
  getBranchStaffRole,
  isSuperAdmin,
  listAllBranches,
  loadAssignedBranch,
  loadSuperAdminBranch,
  type StaffBranch,
} from '../../middleware/branchStaffAuth.js';

function serializeSession(session: Session) {
  return {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt: session.expires_at ?? null,
  };
}

export async function serializeStaff(user: User, branch?: StaffBranch) {
  if (isSuperAdmin(user)) {
    return {
      id: user.id,
      email: user.email ?? '',
      fullName:
        typeof user.user_metadata?.full_name === 'string'
          ? user.user_metadata.full_name
          : 'Super Admin',
      role: 'branch_manager' as const,
      superAdmin: true,
      branches: await listAllBranches(),
      branch: branch ?? await loadSuperAdminBranch(undefined),
    };
  }

  const role = getBranchStaffRole(user);

  if (!role) {
    throw new Error('Branch staff access is required');
  }

  return {
    id: user.id,
    email: user.email ?? '',
    fullName:
      typeof user.user_metadata?.full_name === 'string'
        ? user.user_metadata.full_name
        : user.email?.split('@')[0] ?? 'Branch Staff',
    role,
    branch: await loadAssignedBranch(user),
  };
}

export async function signInStaff(email: string, password: string) {
  const client = createServerSupabaseClient();
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user || !data.session) {
    throw new Error(error?.message ?? 'Failed to sign in');
  }

  return {
    user: await serializeStaff(data.user),
    session: serializeSession(data.session),
  };
}

export async function refreshStaffSession(refreshToken: string) {
  const client = createServerSupabaseClient();
  const { data, error } = await client.auth.refreshSession({
    refresh_token: refreshToken,
  });

  if (error || !data.user || !data.session) {
    throw new Error(error?.message ?? 'Failed to refresh session');
  }

  return {
    user: await serializeStaff(data.user),
    session: serializeSession(data.session),
  };
}

export async function signOutStaff(accessToken: string) {
  const { error } = await supabase.auth.admin.signOut(accessToken, 'local');
  if (error) throw new Error(error.message);
}
