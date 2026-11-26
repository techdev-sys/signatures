import { Router } from 'express';

import {
  requireCustomerAuth,
} from '../../middleware/customerAuth.js';
import {
  listBranches,
  recommendBranchController,
} from './branch.controller.js';
import { getPublicBranchMenuController } from '../menu/menu.controller.js';

export const branchRouter = Router();

branchRouter.get('/', listBranches);
branchRouter.get('/:branchCode/menu', getPublicBranchMenuController);
branchRouter.post(
  '/recommend',
  requireCustomerAuth,
  recommendBranchController,
);
