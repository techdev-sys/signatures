import type { User } from '@supabase/supabase-js';

import { supabase } from '../../database/supabase.js';

export type CustomerProfile = {
  id: string;
  authUserId: string;
  fullName: string;
  phone: string | null;
  email: string | null;
};

function profileValues(user: User) {
  const metadata = user.user_metadata ?? {};

  return {
    auth_user_id: user.id,
    full_name:
      typeof metadata.full_name === 'string'
        ? metadata.full_name
        : user.email?.split('@')[0] ?? 'Customer',
    phone:
      user.phone ??
      (typeof metadata.phone === 'string'
        ? metadata.phone
        : null),
    email: user.email ?? null,
  };
}

function mapProfile(profile: {
  id: string;
  auth_user_id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
}): CustomerProfile {
  return {
    id: profile.id,
    authUserId: profile.auth_user_id,
    fullName: profile.full_name,
    phone: profile.phone,
    email: profile.email,
  };
}

export async function getOrCreateCustomerProfile(
  user: User,
): Promise<CustomerProfile> {
  // This service runs only inside the trusted API after Supabase Auth has
  // verified the user. Use the server-only client and always scope by that
  // verified user's Auth ID; client-side access remains protected by RLS.
  const { data: existingProfile, error: findError } =
    await supabase
      .from('profiles')
      .select(`
        id,
        auth_user_id,
        full_name,
        phone,
        email
      `)
      .eq('auth_user_id', user.id)
      .maybeSingle();

  if (findError) {
    throw new Error(
      `Failed to load customer profile: ${findError.message}`,
    );
  }

  if (existingProfile) {
    return mapProfile(existingProfile);
  }

  const { data: createdProfile, error: createError } =
    await supabase
      .from('profiles')
      .insert(profileValues(user))
      .select(`
        id,
        auth_user_id,
        full_name,
        phone,
        email
      `)
      .single();

  if (createError || !createdProfile) {
    throw new Error(
      `Failed to create customer profile: ${
        createError?.message ?? 'Unknown error'
      }`,
    );
  }

  return mapProfile(createdProfile);
}
