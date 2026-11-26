import { Router } from 'express';

import {
  requireCustomerAuth,
} from '../../middleware/customerAuth.js';
import { validateBody } from '../../middleware/validateRequest.js';
import { createOrderSchema } from '../../security/schemas.js';
import {
  createOrderController,
  getOrderTrackingController,
  listCustomerOrdersController,
} from './order.controller.js';

export const orderRouter = Router();

orderRouter.post(
  '/',
  requireCustomerAuth,
  validateBody(createOrderSchema),
  createOrderController,
);

orderRouter.get(
  '/mine',
  requireCustomerAuth,
  listCustomerOrdersController,
);

orderRouter.get(
  '/:orderNumber/tracking',
  requireCustomerAuth,
  getOrderTrackingController,
);
