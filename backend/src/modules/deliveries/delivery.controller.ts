import type { Request, Response } from 'express';

import { getDriverRequest } from '../../middleware/driverAuth.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { publicErrorMessage } from '../../security/errors.js';
import {
  acceptDelivery,
  getAvailableDeliveries,
  getDriverActiveDeliveries,
  getDriverCompletedDeliveries,
  type DriverDeliveryStatus,
  updateDeliveryStatus,
} from './delivery.service.js';

function pathValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function message(error: unknown, fallback: string) {
  return publicErrorMessage(error, fallback);
}

export async function getAvailableDeliveriesController(req: Request, res: Response) {
  try {
    const { driver, driverDb } = getDriverRequest(req);
    const result = await getAvailableDeliveries(driver, driverDb);
    return res.status(200).json({
      success: true,
      count: result.deliveries.length,
      driver: result.driver,
      data: result.deliveries,
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: message(error, 'Failed to load deliveries') });
  }
}

export async function acceptDeliveryController(req: Request, res: Response) {
  try {
    const deliveryId = pathValue(req.params.deliveryId);
    if (!deliveryId) {
      return res.status(400).json({ success: false, message: 'Delivery ID is required' });
    }

    const { driver, driverDb, driverUser } = getDriverRequest(req);
    const result = await acceptDelivery(deliveryId, driver, driverDb);
    await recordAuditEvent(req, {
      actorUserId: driverUser.id,
      actorRole: 'driver',
      branchId: driver.branch_id,
      action: 'delivery.accepted',
      entityType: 'delivery',
      entityId: deliveryId,
    });
    return res.status(200).json({
      success: true,
      message: 'Delivery accepted successfully',
      data: result,
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: message(error, 'Failed to accept delivery') });
  }
}

export async function updateDeliveryStatusController(req: Request, res: Response) {
  try {
    const deliveryId = pathValue(req.params.deliveryId);
    if (!deliveryId) {
      return res.status(400).json({ success: false, message: 'Delivery ID is required' });
    }

    const { driver, driverDb, driverUser } = getDriverRequest(req);
    const delivery = await updateDeliveryStatus(
      deliveryId,
      driver,
      req.body.status as DriverDeliveryStatus,
      driverDb,
    );
    await recordAuditEvent(req, {
      actorUserId: driverUser.id,
      actorRole: 'driver',
      branchId: driver.branch_id,
      action: 'delivery.status_changed',
      entityType: 'delivery',
      entityId: deliveryId,
      metadata: { status: req.body.status },
    });
    return res.status(200).json({
      success: true,
      message: 'Delivery status updated successfully',
      data: delivery,
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: message(error, 'Failed to update delivery') });
  }
}

export async function getDriverActiveDeliveriesController(req: Request, res: Response) {
  try {
    const { driver, driverDb } = getDriverRequest(req);
    const result = await getDriverActiveDeliveries(driver, driverDb);
    return res.status(200).json({
      success: true,
      count: result.deliveries.length,
      driver: result.driver,
      data: result.deliveries,
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: message(error, 'Failed to load active deliveries') });
  }
}

export async function getDriverCompletedDeliveriesController(req: Request, res: Response) {
  try {
    const { driver, driverDb } = getDriverRequest(req);
    const result = await getDriverCompletedDeliveries(driver, driverDb);
    return res.status(200).json({
      success: true,
      count: result.deliveries.length,
      driver: result.driver,
      data: result.deliveries,
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: message(error, 'Failed to load completed deliveries') });
  }
}
