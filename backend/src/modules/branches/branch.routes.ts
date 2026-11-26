import { Router } from 'express';

import {
  requireCustomerAuth,
} from '../../middleware/customerAuth.js';
import {
  listBranches,
  recommendBranchController,
} from './branch.controller.js';

export const branchRouter = Router();

branchRouter.get('/', listBranches);
branchRouter.post(
  '/recommend',
  requireCustomerAuth,
  recommendBranchController,
);
