import type { Request, Response } from 'express';

import {
  getAdminRequest,
} from '../../middleware/adminAuth.js';
import {
  refreshAdminSession,
  createBranchStaffAccount,
  createDriverAccount,
  serializeCurrentAdmin,
  signInAdmin,
  signOutAdmin,
} from './admin.auth.service.js';
import {
  getAdminOverview,
  listBranchesForAdmin,
  listDeliveriesForAdmin,
  listDriversForAdmin,
  listOrdersForAdmin,
  type AdminPeriod,
} from './admin.service.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { publicErrorMessage } from '../../security/errors.js';

function message(error: unknown) {
  return publicErrorMessage(error, 'Admin request failed');
}

export async function signInAdminController(
  req: Request,
  res: Response,
) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required',
      });
    }

    const result = await signInAdmin(
      String(email).trim().toLowerCase(),
      String(password),
    );

    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: message(error),
    });
  }
}

export async function refreshAdminController(
  req: Request,
  res: Response,
) {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        message: 'Refresh token is required',
      });
    }

    const result = await refreshAdminSession(
      String(refreshToken),
    );

    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: message(error),
    });
  }
}

export function getCurrentAdminController(
  req: Request,
  res: Response,
) {
  const { adminUser } = getAdminRequest(req);

  return res.status(200).json({
    success: true,
    data: serializeCurrentAdmin(adminUser),
  });
}

export async function signOutAdminController(
  req: Request,
  res: Response,
) {
  try {
    const { accessToken } = getAdminRequest(req);
    await signOutAdmin(accessToken);

    return res.status(200).json({
      success: true,
      message: 'Signed out successfully',
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: message(error),
    });
  }
}

export async function listAdminDriversController(
  _req: Request,
  res: Response,
) {
  try {
    const drivers = await listDriversForAdmin();
    return res.status(200).json({ success: true, data: drivers });
  } catch (error) {
    console.error('Failed to load drivers:', error);
    return res.status(500).json({ success: false, message: message(error) });
  }
}

export async function getAdminOverviewController(
  req: Request,
  res: Response,
) {
  try {
    const period: AdminPeriod =
      req.query.period === 'week' ? 'week' : 'today';
    const overview = await getAdminOverview(period);

    return res.status(200).json({
      success: true,
      data: overview,
    });
  } catch (error) {
    console.error('Failed to load admin overview:', error);

    return res.status(500).json({
      success: false,
      message: message(error),
    });
  }
}

export async function createBranchStaffController(
  req: Request,
  res: Response,
) {
  try {
    const { email, password, fullName, role, branchCode } = req.body;

    if (!email || !password || !fullName || !branchCode) {
      return res.status(400).json({
        success: false,
        message: 'email, password, fullName, and branchCode are required',
      });
    }

    if (String(password).length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters',
      });
    }

    if (role !== 'branch_staff' && role !== 'branch_manager') {
      return res.status(400).json({
        success: false,
        message: 'role must be branch_staff or branch_manager',
      });
    }

    const staff = await createBranchStaffAccount({
      email: String(email).trim().toLowerCase(),
      password: String(password),
      fullName: String(fullName).trim(),
      role,
      branchCode: String(branchCode),
    });
    const { adminUser, adminRole } = getAdminRequest(req);
    await recordAuditEvent(req, {
      actorUserId: adminUser.id,
      actorRole: adminRole,
      branchId: staff.branch.id,
      action: 'staff.created',
      entityType: 'auth_user',
      entityId: staff.id,
      metadata: { role: staff.role },
    });

    return res.status(201).json({
      success: true,
      message: 'Branch staff account created successfully',
      data: staff,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: message(error),
    });
  }
}

export async function createDriverAccountController(
  req: Request,
  res: Response,
) {
  try {
    const driver = await createDriverAccount({
      email: req.body.email,
      password: req.body.password,
      driverCode: req.body.driverCode,
    });
    const { adminUser, adminRole } = getAdminRequest(req);
    await recordAuditEvent(req, {
      actorUserId: adminUser.id,
      actorRole: adminRole,
      action: 'driver.account_created',
      entityType: 'auth_user',
      entityId: driver.id,
      metadata: { driverCode: driver.driverCode },
    });

    return res.status(201).json({
      success: true,
      message: 'Driver account created successfully',
      data: driver,
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: message(error) });
  }
}

function listPeriod(value: unknown): AdminPeriod | 'month' | 'all' {
  return value === 'today' || value === 'week' || value === 'all' ? value : 'month';
}

function listController(label: string, load: (req: Request) => Promise<unknown>) {
  return async (req: Request, res: Response) => {
    try {
      return res.status(200).json({ success: true, data: await load(req) });
    } catch (error) {
      console.error(`Failed to load ${label}:`, error);
      return res.status(500).json({ success: false, message: message(error) });
    }
  };
}

export const listAdminBranchesController = listController('branches', () => listBranchesForAdmin());
export const listAdminOrdersController = listController('orders', (req) => listOrdersForAdmin(listPeriod(req.query.period)));
export const listAdminDeliveriesController = listController('deliveries', (req) => listDeliveriesForAdmin(listPeriod(req.query.period)));
