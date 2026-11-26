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

export type BranchStaffRole = 'branch_staff' | 'branch_manager';

export type StaffBranch = {
  id: string;
  name: string;
  code: string;
  address: string;
  city: string;
  is_open: boolean;
  accepting_orders: boolean;
};

export type BranchStaffRequest = Request & {
  staffUser: User;
  staffRole: BranchStaffRole;
  staffBranch: StaffBranch;
  accessToken: string;
  staffDb: SupabaseClient;
};

export function getBranchStaffRole(user: User) {
  const role = user.app_metadata?.role;

  return role === 'branch_staff' || role === 'branch_manager'
    ? role
    : null;
}

export function getAssignedBranchId(user: User) {
  const branchId = user.app_metadata?.branch_id;
  return typeof branchId === 'string' && branchId.length > 0
    ? branchId
    : null;
}

export async function loadAssignedBranch(user: User) {
  const branchId = getAssignedBranchId(user);

  if (!branchId) {
    throw new Error('No branch is assigned to this staff account');
  }

  const { data, error } = await supabase
    .from('branches')
    .select('id, name, code, address, city, phone, is_open, accepting_orders')
    .eq('id', branchId)
    .single();

  if (error || !data) {
    throw new Error('The assigned branch could not be found');
  }

  return data as StaffBranch;
}

export async function requireBranchStaffAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const authorization = req.header('authorization');

  if (!authorization?.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Staff authentication is required',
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
      message: 'Your staff session is invalid or expired',
    });
  }

  const role = getBranchStaffRole(user);

  if (!role) {
    return res.status(403).json({
      success: false,
      message: 'Branch staff access is required',
    });
  }

  try {
    const branch = await loadAssignedBranch(user);
    const staffRequest = req as BranchStaffRequest;
    staffRequest.staffUser = user;
    staffRequest.staffRole = role;
    staffRequest.staffBranch = branch;
    staffRequest.accessToken = accessToken;
    staffRequest.staffDb = createUserSupabaseClient(accessToken);
    next();
  } catch (branchError) {
    return res.status(403).json({
      success: false,
      message:
        branchError instanceof Error
          ? branchError.message
          : 'The staff branch assignment is invalid',
    });
  }
}

export function getBranchStaffRequest(req: Request) {
  return req as BranchStaffRequest;
}

export function requireBranchManager(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const { staffRole } = getBranchStaffRequest(req);

  if (staffRole !== 'branch_manager') {
    return res.status(403).json({
      success: false,
      message: 'Branch manager access is required',
    });
  }

  next();
}
