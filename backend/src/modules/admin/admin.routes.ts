import { Router } from 'express';

import {
  requireAdminAuth,
} from '../../middleware/adminAuth.js';
import { authenticationRateLimit } from '../../middleware/apiSecurity.js';
import { validateBody } from '../../middleware/validateRequest.js';
import {
  createDriverAccountSchema,
  createStaffSchema,
  refreshSessionSchema,
  signInSchema,
} from '../../security/schemas.js';
import {
  createDriverAccountController,
  listAdminBranchesController,
  listAdminDeliveriesController,
  listAdminOrdersController,
  getAdminOverviewController,
  createBranchStaffController,
  getCurrentAdminController,
  listAdminDriversController,
  refreshAdminController,
  signInAdminController,
  signOutAdminController,
} from './admin.controller.js';

export const adminRouter = Router();

adminRouter.post('/auth/sign-in', authenticationRateLimit, validateBody(signInSchema), signInAdminController);
adminRouter.post('/auth/refresh', authenticationRateLimit, validateBody(refreshSessionSchema), refreshAdminController);
adminRouter.get(
  '/auth/me',
  requireAdminAuth,
  getCurrentAdminController,
);
adminRouter.post(
  '/auth/sign-out',
  requireAdminAuth,
  signOutAdminController,
);
adminRouter.get(
  '/overview',
  requireAdminAuth,
  getAdminOverviewController,
);
adminRouter.post(
  '/staff',
  requireAdminAuth,
  validateBody(createStaffSchema),
  createBranchStaffController,
);
adminRouter.get(
  '/drivers',
  requireAdminAuth,
  listAdminDriversController,
);
adminRouter.post(
  '/drivers/account',
  requireAdminAuth,
  validateBody(createDriverAccountSchema),
  createDriverAccountController,
);
adminRouter.get('/branches', requireAdminAuth, listAdminBranchesController);
adminRouter.get('/orders', requireAdminAuth, listAdminOrdersController);
adminRouter.get('/deliveries', requireAdminAuth, listAdminDeliveriesController);
