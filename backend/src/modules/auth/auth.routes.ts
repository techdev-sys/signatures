import { Router } from 'express';

import {
  requireCustomerAuth,
} from '../../middleware/customerAuth.js';
import { authenticationRateLimit } from '../../middleware/apiSecurity.js';
import { validateBody } from '../../middleware/validateRequest.js';
import {
  customerProfileSchema,
  customerSignUpSchema,
  refreshSessionSchema,
  signInSchema,
} from '../../security/schemas.js';
import {
  getCustomerController,
  refreshCustomerController,
  signInCustomerController,
  signOutCustomerController,
  signUpCustomerController,
  updateCustomerController,
} from './auth.controller.js';

export const authRouter = Router();

authRouter.post('/sign-up', authenticationRateLimit, validateBody(customerSignUpSchema), signUpCustomerController);
authRouter.post('/sign-in', authenticationRateLimit, validateBody(signInSchema), signInCustomerController);
authRouter.post('/refresh', authenticationRateLimit, validateBody(refreshSessionSchema), refreshCustomerController);
authRouter.get('/me', requireCustomerAuth, getCustomerController);
authRouter.patch('/me', requireCustomerAuth, validateBody(customerProfileSchema), updateCustomerController);
authRouter.post(
  '/sign-out',
  requireCustomerAuth,
  signOutCustomerController,
);
