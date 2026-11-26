import type { Request, Response } from 'express';

import {
  getCustomerRequest,
} from '../../middleware/customerAuth.js';
import {
  getOrCreateCustomerProfile,
} from '../auth/customerProfile.service.js';
import {
  createOrder,
  getCustomerOrders,
  getOrderTracking,
} from './order.service.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { publicErrorMessage } from '../../security/errors.js';

export async function createOrderController(
  req: Request,
  res: Response,
) {
  try {
    const {
      branchCode,
      orderType,
      deliveryAddress,
      deliveryLatitude,
      deliveryLongitude,
      paymentMethod,
      notes,
      items,
    } = req.body;

    if (orderType === 'pickup' && !branchCode) {
      return res.status(400).json({
        success: false,
        message: 'branchCode is required for pickup orders',
      });
    }

    if (orderType !== 'delivery' && orderType !== 'pickup') {
      return res.status(400).json({
        success: false,
        message: 'orderType must be delivery or pickup',
      });
    }

    if (orderType === 'delivery' && !deliveryAddress) {
      return res.status(400).json({
        success: false,
        message: 'deliveryAddress is required for delivery orders',
      });
    }

    if (
      orderType === 'delivery' &&
      (typeof deliveryLatitude !== 'number' ||
        typeof deliveryLongitude !== 'number')
    ) {
      return res.status(400).json({
        success: false,
        message:
          'deliveryLatitude and deliveryLongitude are required for delivery orders',
      });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one order item is required',
      });
    }

    const { customer, customerDb } = getCustomerRequest(req);
    const customerProfile =
      await getOrCreateCustomerProfile(customer);

    const order = await createOrder({
      branchCode,
      customerId: customerProfile.id,
      customerName: customerProfile.fullName,
      customerPhone:
        customerProfile.phone ?? undefined,
      orderType,
      deliveryAddress,
      deliveryLatitude,
      deliveryLongitude,
      paymentMethod,
      notes,
      items,
    }, customerDb);
    await recordAuditEvent(req, {
      actorUserId: customer.id,
      actorRole: 'customer',
      branchId: order.branch.id,
      action: 'order.created',
      entityType: 'order',
      entityId: order.order_number,
      metadata: { orderType, itemCount: items.length },
    });

    return res.status(201).json({
      success: true,
      message: 'Order created successfully',
      data: order,
    });
  } catch (error) {
    const message = publicErrorMessage(error, 'Failed to create order');

    console.error('Failed to create order:', error);

    return res.status(400).json({
      success: false,
      message,
    });
  }
}

export async function getOrderTrackingController(
  req: Request,
  res: Response,
) {
  try {
    const orderNumber = Array.isArray(req.params.orderNumber)
      ? req.params.orderNumber[0]
      : req.params.orderNumber;

    if (!orderNumber) {
      return res.status(400).json({
        success: false,
        message: 'Order number is required',
      });
    }

    const { customer, customerDb } = getCustomerRequest(req);
    const customerProfile =
      await getOrCreateCustomerProfile(customer);
    const order = await getOrderTracking(
      orderNumber,
      customerProfile.id,
      customerDb,
    );

    return res.status(200).json({
      success: true,
      data: order,
    });
  } catch (error) {
    const message = publicErrorMessage(error, 'Failed to load order tracking');

    console.error(
      'Failed to load order tracking:',
      error,
    );

    return res.status(404).json({
      success: false,
      message,
    });
  }
}

export async function listCustomerOrdersController(
  req: Request,
  res: Response,
) {
  try {
    const { customer, customerDb } = getCustomerRequest(req);
    const customerProfile =
      await getOrCreateCustomerProfile(customer);
    const orders = await getCustomerOrders(
      customerProfile.id,
      customerDb,
    );

    return res.status(200).json({
      success: true,
      count: orders.length,
      data: orders,
    });
  } catch (error) {
    const message = publicErrorMessage(error, 'Failed to load customer orders');

    console.error(
      'Failed to load customer orders:',
      error,
    );

    return res.status(400).json({
      success: false,
      message,
    });
  }
}
