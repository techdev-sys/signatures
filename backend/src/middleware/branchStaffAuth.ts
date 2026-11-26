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
  /** Demo super admin working on behalf of a branch chosen per request. */
  staffIsSuperAdmin: boolean;
};

/**
 * Demo "super admin": an owner/admin account flagged super_admin in
 * app_metadata (only settable with the service key). It can open the branch
 * dashboard for any branch, chosen with the X-Branch-Code header. Branch
 * database policies only know staff roles, so its requests use the server
 * client; every staff query is still filtered to the chosen branch.
 */
export function isSuperAdmin(user: User) {
  const role = user.app_metadata?.role;
  return user.app_metadata?.super_admin === true && (role === 'owner' || role === 'admin');
}

const BRANCH_FIELDS = 'id, name, code, address, city, phone, is_open, accepting_orders';

export async function loadSuperAdminBranch(branchCode: string | undefined) {
  const query = supabase.from('branches').select(BRANCH_FIELDS);
  const { data, error } = branchCode
    ? await query.eq('code', branchCode).maybeSingle()
    : await query.order('is_open', { ascending: false }).order('name').limit(1).maybeSingle();

  if (error || !data) {
    throw new Error('That branch could not be found');
  }

  return data as StaffBranch;
}

export async function listAllBranches() {
  const { data, error } = await supabase.from('branches').select('code, name, is_open').order('name');
  if (error) throw new Error(`Failed to load branches: ${error.message}`);
  return data ?? [];
}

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

  if (isSuperAdmin(user)) {
    try {
      const header = req.header('x-branch-code')?.trim();
      const staffRequest = req as BranchStaffRequest;
      staffRequest.staffUser = user;
      staffRequest.staffRole = 'branch_manager';
      staffRequest.staffBranch = await loadSuperAdminBranch(header || undefined);
      staffRequest.accessToken = accessToken;
      staffRequest.staffDb = supabase;
      staffRequest.staffIsSuperAdmin = true;
      return next();
    } catch (branchError) {
      return res.status(404).json({
        success: false,
        message: branchError instanceof Error ? branchError.message : 'Branch not found',
      });
    }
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
    staffRequest.staffIsSuperAdmin = false;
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
