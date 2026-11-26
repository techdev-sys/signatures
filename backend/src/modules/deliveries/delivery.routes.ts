import { Router } from 'express';

import { requireDriverAuth } from '../../middleware/driverAuth.js';
import { validateBody } from '../../middleware/validateRequest.js';
import { deliveryStatusSchema } from '../../security/schemas.js';

import {
  acceptDeliveryController,
  getAvailableDeliveriesController,
  getDriverActiveDeliveriesController,
  getDriverCompletedDeliveriesController,
  updateDeliveryStatusController,
} from './delivery.controller.js';

export const deliveryRouter = Router();

deliveryRouter.use(requireDriverAuth);

deliveryRouter.get('/available', getAvailableDeliveriesController);

deliveryRouter.get('/active', getDriverActiveDeliveriesController);

deliveryRouter.get('/completed', getDriverCompletedDeliveriesController);

deliveryRouter.post(
  '/:deliveryId/accept',
  acceptDeliveryController,
);

deliveryRouter.patch(
  '/:deliveryId/status',
  validateBody(deliveryStatusSchema),
  updateDeliveryStatusController,
);
