import { Router } from 'express';

import {
  requireCustomerAuth,
} from '../../middleware/customerAuth.js';
import { validateBody } from '../../middleware/validateRequest.js';
import { nearbyBranchesSchema } from '../../security/schemas.js';
import {
  listBranches,
  nearbyBranchesController,
  recommendBranchController,
} from './branch.controller.js';
import { getPublicBranchMenuController } from '../menu/menu.controller.js';

export const branchRouter = Router();

branchRouter.get('/', listBranches);
// Public: branch distances, dish availability and time estimates. The
// location is used for this answer only and is not stored.
branchRouter.post('/nearby', validateBody(nearbyBranchesSchema), nearbyBranchesController);
branchRouter.get('/:branchCode/menu', getPublicBranchMenuController);
branchRouter.post(
  '/recommend',
  requireCustomerAuth,
  recommendBranchController,
);
