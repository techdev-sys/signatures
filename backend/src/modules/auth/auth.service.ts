import type {
  Session,
  User,
} from '@supabase/supabase-js';

import {
  createServerSupabaseClient,
  supabase,
} from '../../database/supabase.js';
import {
  getOrCreateCustomerProfile,
  updateCustomerProfile,
  type CustomerProfile,
} from './customerProfile.service.js';

function serializeUser(
  user: User,
  profile: CustomerProfile,
) {
  return {
    id: user.id,
    profileId: profile.id,
    email: profile.email,
    phone: profile.phone,
    fullName: profile.fullName,
  };
}

function serializeSession(session: Session) {
  return {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt: session.expires_at ?? null,
  };
}

export async function signUpCustomer(input: {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
}) {
  const client = createServerSupabaseClient();
  const { data, error } = await client.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: {
        full_name: input.fullName,
        phone: input.phone ?? null,
      },
    },
  });

  if (error) {
    throw new Error(error.message);
  }

  if (!data.user) {
    throw new Error('Failed to create customer account');
  }

  const profile = await getOrCreateCustomerProfile(
    data.user,
  );

  return {
    user: serializeUser(data.user, profile),
    session: data.session
      ? serializeSession(data.session)
      : null,
    requiresEmailConfirmation: !data.session,
  };
}

export async function signInCustomer(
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
    throw new Error(
      error?.message ?? 'Failed to sign in',
    );
  }

  const profile = await getOrCreateCustomerProfile(
    data.user,
  );

  return {
    user: serializeUser(data.user, profile),
    session: serializeSession(data.session),
  };
}

export async function refreshCustomerSession(
  refreshToken: string,
) {
  const client = createServerSupabaseClient();
  const { data, error } =
    await client.auth.refreshSession({
      refresh_token: refreshToken,
    });

  if (error || !data.user || !data.session) {
    throw new Error(
      error?.message ?? 'Failed to refresh session',
    );
  }

  const profile = await getOrCreateCustomerProfile(
    data.user,
  );

  return {
    user: serializeUser(data.user, profile),
    session: serializeSession(data.session),
  };
}

export async function getCustomerProfile(
  user: User,
) {
  const profile = await getOrCreateCustomerProfile(user);

  return serializeUser(user, profile);
}

export async function updateCustomer(
  user: User,
  changes: { fullName?: string; phone?: string },
) {
  const profile = await updateCustomerProfile(user, changes);

  return serializeUser(user, profile);
}

export async function signOutCustomer(
  accessToken: string,
) {
  const { error } = await supabase.auth.admin.signOut(
    accessToken,
    'local',
  );

  if (error) {
    throw new Error(error.message);
  }
}
