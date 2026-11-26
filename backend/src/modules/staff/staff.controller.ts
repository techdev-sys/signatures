import type { Request, Response } from 'express';

import {
  getBranchStaffRequest,
} from '../../middleware/branchStaffAuth.js';
import { assignDriver, requestDriver } from '../deliveries/delivery.service.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import {
  createBranchMenuItem,
  getBranchMenu,
  updateBranchMenuItem,
} from '../menu/menu.service.js';
import {
  getBranchOrders,
  updateOrderStatus,
} from '../orders/order.service.js';
import {
  refreshStaffSession,
  serializeStaff,
  signInStaff,
  signOutStaff,
} from './staff.auth.service.js';
import {
  getStaffDriversAndDeliveries,
  updateStaffBranchAvailability,
} from './staff.operations.service.js';
import { publicErrorMessage } from '../../security/errors.js';

function message(error: unknown, fallback = 'Staff request failed') {
  return publicErrorMessage(error, fallback);
}

function pathValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export async function signInStaffController(req: Request, res: Response) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }
    const result = await signInStaff(String(email).trim().toLowerCase(), String(password));
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return res.status(401).json({ success: false, message: message(error) });
  }
}

export async function refreshStaffController(req: Request, res: Response) {
  try {
    if (!req.body.refreshToken) {
      return res.status(400).json({ success: false, message: 'Refresh token is required' });
    }
    const result = await refreshStaffSession(String(req.body.refreshToken));
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return res.status(401).json({ success: false, message: message(error) });
  }
}

export async function getCurrentStaffController(req: Request, res: Response) {
  const { staffUser } = getBranchStaffRequest(req);
  const { staffBranch } = getBranchStaffRequest(req);
  return res.status(200).json({ success: true, data: await serializeStaff(staffUser, staffBranch) });
}

export async function signOutStaffController(req: Request, res: Response) {
  try {
    await signOutStaff(getBranchStaffRequest(req).accessToken);
    return res.status(200).json({ success: true, message: 'Signed out successfully' });
  } catch (error) {
    return res.status(400).json({ success: false, message: message(error) });
  }
}

export async function listStaffOrdersController(req: Request, res: Response) {
  try {
    const { staffBranch, staffDb } = getBranchStaffRequest(req);
    const result = await getBranchOrders(staffBranch.code, staffDb);
    return res.status(200).json({ success: true, count: result.orders.length, branch: result.branch, data: result.orders });
  } catch (error) {
    return res.status(400).json({ success: false, message: message(error, 'Failed to load orders') });
  }
}

export async function updateStaffOrderStatusController(req: Request, res: Response) {
  try {
    const orderNumber = pathValue(req.params.orderNumber);
    if (!orderNumber || !req.body.status) {
      return res.status(400).json({ success: false, message: 'Order number and status are required' });
    }
    const { staffBranch, staffDb, staffUser, staffRole } = getBranchStaffRequest(req);
    const order = await updateOrderStatus(orderNumber, String(req.body.status), staffBranch.id, staffDb);
    await recordAuditEvent(req, {
      actorUserId: staffUser.id,
      actorRole: staffRole,
      branchId: staffBranch.id,
      action: 'order.status_changed',
      entityType: 'order',
      entityId: orderNumber,
      metadata: { status: req.body.status },
    });
    return res.status(200).json({ success: true, message: 'Order status updated successfully', data: order });
  } catch (error) {
    return res.status(400).json({ success: false, message: message(error, 'Failed to update order') });
  }
}

export async function listStaffMenuController(req: Request, res: Response) {
  try {
    const { staffBranch, staffDb } = getBranchStaffRequest(req);
    const result = await getBranchMenu(staffBranch.code, staffDb);
    return res.status(200).json({ success: true, count: result.items.length, branch: result.branch, data: result.items });
  } catch (error) {
    return res.status(400).json({ success: false, message: message(error, 'Failed to load menu') });
  }
}

export async function createStaffMenuItemController(req: Request, res: Response) {
  try {
    const { staffBranch, staffDb, staffUser, staffRole } = getBranchStaffRequest(req);
    const item = await createBranchMenuItem(staffBranch.code, req.body, staffDb);
    await recordAuditEvent(req, {
      actorUserId: staffUser.id,
      actorRole: staffRole,
      branchId: staffBranch.id,
      action: 'menu_item.created',
      entityType: 'menu_item',
      entityId: item.id,
      metadata: { name: item.name, price: item.price },
    });
    return res.status(201).json({ success: true, message: 'Menu item created successfully', data: item });
  } catch (error) {
    return res.status(400).json({ success: false, message: message(error, 'Failed to create menu item') });
  }
}

export async function updateStaffMenuItemController(req: Request, res: Response) {
  try {
    const menuItemId = pathValue(req.params.menuItemId);
    if (!menuItemId) return res.status(400).json({ success: false, message: 'Menu item ID is required' });
    const { staffBranch, staffDb, staffUser, staffRole } = getBranchStaffRequest(req);
    const item = await updateBranchMenuItem(staffBranch.code, menuItemId, req.body, staffDb);
    await recordAuditEvent(req, {
      actorUserId: staffUser.id,
      actorRole: staffRole,
      branchId: staffBranch.id,
      action: 'menu_item.updated',
      entityType: 'menu_item',
      entityId: menuItemId,
      metadata: { changedFields: Object.keys(req.body) },
    });
    return res.status(200).json({ success: true, message: 'Menu item updated successfully', data: item });
  } catch (error) {
    return res.status(400).json({ success: false, message: message(error, 'Failed to update menu item') });
  }
}

export async function requestStaffDriverController(req: Request, res: Response) {
  try {
    if (!req.body.orderNumber) return res.status(400).json({ success: false, message: 'orderNumber is required' });
    const { staffBranch, staffDb, staffUser, staffRole } = getBranchStaffRequest(req);
    const result = await requestDriver(String(req.body.orderNumber), staffBranch.id, staffDb);
    await recordAuditEvent(req, {
      actorUserId: staffUser.id,
      actorRole: staffRole,
      branchId: staffBranch.id,
      action: 'delivery.requested',
      entityType: 'delivery',
      entityId: result.delivery.id,
      metadata: { orderNumber: req.body.orderNumber },
    });
    return res.status(201).json({ success: true, message: 'Driver requested successfully', data: result });
  } catch (error) {
    return res.status(400).json({ success: false, message: message(error, 'Failed to request driver') });
  }
}

export async function listStaffDriversController(req: Request, res: Response) {
  try {
    const { staffBranch, staffDb } = getBranchStaffRequest(req);
    const result = await getStaffDriversAndDeliveries(staffBranch.id, staffDb);
    return res.status(200).json({
      success: true,
      branch: staffBranch,
      data: result,
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: message(error, 'Failed to load drivers') });
  }
}

export async function updateStaffBranchController(req: Request, res: Response) {
  try {
    const { staffBranch, staffDb, staffUser, staffRole } = getBranchStaffRequest(req);
    const branch = await updateStaffBranchAvailability(staffBranch.id, req.body, staffDb);
    await recordAuditEvent(req, {
      actorUserId: staffUser.id,
      actorRole: staffRole,
      branchId: staffBranch.id,
      action: 'branch.availability_changed',
      entityType: 'branch',
      entityId: staffBranch.id,
      metadata: req.body,
    });
    return res.status(200).json({
      success: true,
      message: 'Branch availability updated successfully',
      data: branch,
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: message(error, 'Failed to update branch') });
  }
}

export async function assignStaffDriverController(req: Request, res: Response) {
  try {
    const { staffBranch, staffUser, staffRole } = getBranchStaffRequest(req);
    const result = await assignDriver(String(req.body.orderNumber), String(req.body.driverId), staffBranch.id);
    await recordAuditEvent(req, {
      actorUserId: staffUser.id,
      actorRole: staffRole,
      branchId: staffBranch.id,
      action: 'delivery.assigned',
      entityType: 'delivery',
      entityId: result.delivery.id,
      metadata: { orderNumber: req.body.orderNumber, driverId: req.body.driverId },
    });
    return res.status(200).json({ success: true, message: 'Driver assigned', data: result });
  } catch (error) {
    return res.status(400).json({ success: false, message: message(error, 'Failed to assign driver') });
  }
}
