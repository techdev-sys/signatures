import { Router } from 'express';

import {
  requireBranchManager,
  requireBranchStaffAuth,
} from '../../middleware/branchStaffAuth.js';
import { authenticationRateLimit } from '../../middleware/apiSecurity.js';
import { validateBody } from '../../middleware/validateRequest.js';
import {
  branchAvailabilitySchema,
  menuItemSchema,
  refreshSessionSchema,
  assignDriverSchema,
  requestDriverSchema,
  signInSchema,
  staffOrderStatusSchema,
  updateMenuItemSchema,
} from '../../security/schemas.js';
import {
  assignStaffDriverController,
  createStaffMenuItemController,
  getCurrentStaffController,
  listStaffMenuController,
  listStaffOrdersController,
  listStaffDriversController,
  refreshStaffController,
  requestStaffDriverController,
  signInStaffController,
  signOutStaffController,
  updateStaffMenuItemController,
  updateStaffOrderStatusController,
  updateStaffBranchController,
} from './staff.controller.js';

export const staffRouter = Router();

staffRouter.post('/auth/sign-in', authenticationRateLimit, validateBody(signInSchema), signInStaffController);
staffRouter.post('/auth/refresh', authenticationRateLimit, validateBody(refreshSessionSchema), refreshStaffController);
staffRouter.use(requireBranchStaffAuth);
staffRouter.get('/auth/me', getCurrentStaffController);
staffRouter.post('/auth/sign-out', signOutStaffController);
staffRouter.get('/orders', listStaffOrdersController);
staffRouter.patch('/orders/:orderNumber/status', validateBody(staffOrderStatusSchema), updateStaffOrderStatusController);
staffRouter.get('/menu', listStaffMenuController);
staffRouter.post('/menu', requireBranchManager, validateBody(menuItemSchema), createStaffMenuItemController);
staffRouter.patch('/menu/:menuItemId', requireBranchManager, validateBody(updateMenuItemSchema), updateStaffMenuItemController);
staffRouter.post('/deliveries/request', validateBody(requestDriverSchema), requestStaffDriverController);
staffRouter.post('/deliveries/assign', validateBody(assignDriverSchema), assignStaffDriverController);
staffRouter.get('/drivers', listStaffDriversController);
staffRouter.patch('/branch', requireBranchManager, validateBody(branchAvailabilitySchema), updateStaffBranchController);
