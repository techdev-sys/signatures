import type {
  NextFunction,
  Request,
  Response,
} from 'express';
import type { SupabaseClient, User } from '@supabase/supabase-js';

import {
  createUserSupabaseClient,
  supabase,
} from '../database/supabase.js';

export type AuthenticatedDriver = {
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

export type DriverRequest = Request & {
  driverUser: User;
  driver: AuthenticatedDriver;
  driverDb: SupabaseClient;
  accessToken: string;
};

export async function loadAuthenticatedDriver(
  user: User,
  db: SupabaseClient,
) {
  if (user.app_metadata?.role !== 'driver') {
    throw new Error('Driver access is required');
  }

  const { data, error } = await db
    .from('drivers')
    .select(`
      id,
      auth_user_id,
      branch_id,
      driver_code,
      full_name,
      phone,
      email,
      vehicle_type,
      vehicle_registration,
      rating,
      is_online,
      status
    `)
    .eq('auth_user_id', user.id)
    .single();

  if (error || !data) {
    throw new Error('No driver profile is linked to this account');
  }

  return data as AuthenticatedDriver;
}

export async function requireDriverAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const authorization = req.header('authorization');

  if (!authorization?.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Driver authentication is required' });
  }

  const accessToken = authorization.slice(7).trim();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(accessToken);

  if (error || !user) {
    return res.status(401).json({ success: false, message: 'Your driver session is invalid or expired' });
  }

  try {
    const driverDb = createUserSupabaseClient(accessToken);
    const driver = await loadAuthenticatedDriver(user, driverDb);
    const driverRequest = req as DriverRequest;
    driverRequest.driverUser = user;
    driverRequest.driver = driver;
    driverRequest.driverDb = driverDb;
    driverRequest.accessToken = accessToken;
    next();
  } catch (driverError) {
    return res.status(403).json({
      success: false,
      message: driverError instanceof Error ? driverError.message : 'Driver access is required',
    });
  }
}

export function getDriverRequest(req: Request) {
  return req as DriverRequest;
}
