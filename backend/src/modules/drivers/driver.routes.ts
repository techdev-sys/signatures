import { Router } from 'express';

import { authenticationRateLimit } from '../../middleware/apiSecurity.js';
import { requireDriverAuth } from '../../middleware/driverAuth.js';
import { validateBody } from '../../middleware/validateRequest.js';
import { driverProfileSchema, refreshSessionSchema, signInSchema } from '../../security/schemas.js';
import { updateDriverProfileController } from './driver.profile.js';
import {
  getCurrentDriverController,
  refreshDriverController,
  signInDriverController,
  signOutDriverController,
} from './driver.auth.controller.js';

export const driverRouter = Router();

driverRouter.post('/auth/sign-in', authenticationRateLimit, validateBody(signInSchema), signInDriverController);
driverRouter.post('/auth/refresh', authenticationRateLimit, validateBody(refreshSessionSchema), refreshDriverController);
driverRouter.get('/auth/me', requireDriverAuth, getCurrentDriverController);
driverRouter.post('/auth/sign-out', requireDriverAuth, signOutDriverController);
driverRouter.patch('/profile', requireDriverAuth, validateBody(driverProfileSchema), updateDriverProfileController);
