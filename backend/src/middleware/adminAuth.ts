import type {
  NextFunction,
  Request,
  Response,
} from 'express';
import type { User } from '@supabase/supabase-js';

import { supabase } from '../database/supabase.js';

export type AdminRole = 'owner' | 'admin';

export type AdminRequest = Request & {
  adminUser: User;
  adminRole: AdminRole;
  accessToken: string;
};

export function getAdminRole(user: User) {
  const role = user.app_metadata?.role;

  return role === 'owner' || role === 'admin'
    ? role
    : null;
}

export async function requireAdminAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const authorization = req.header('authorization');

  if (!authorization?.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Admin authentication is required',
    });
  }

  const accessToken = authorization.slice(7).trim();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(accessToken);

  if (error || !user) {
    return res.status(401).json({
      success: false,
      message: 'Your admin session is invalid or expired',
    });
  }

  const role = getAdminRole(user);

  if (!role) {
    return res.status(403).json({
      success: false,
      message: 'Owner or admin access is required',
    });
  }

  const adminRequest = req as AdminRequest;
  adminRequest.adminUser = user;
  adminRequest.adminRole = role;
  adminRequest.accessToken = accessToken;

  next();
}

export function getAdminRequest(req: Request) {
  return req as AdminRequest;
}
