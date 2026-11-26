import type { Request, Response } from 'express';

import { getDriverRequest } from '../../middleware/driverAuth.js';
import { publicErrorMessage } from '../../security/errors.js';
import {
  refreshDriverSession,
  serializeDriver,
  signInDriver,
  signOutDriver,
} from './driver.auth.service.js';

function message(error: unknown) {
  return publicErrorMessage(error, 'Driver authentication failed');
}

export async function signInDriverController(req: Request, res: Response) {
  try {
    const result = await signInDriver(req.body.email, req.body.password);
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return res.status(401).json({ success: false, message: message(error) });
  }
}

export async function refreshDriverController(req: Request, res: Response) {
  try {
    const result = await refreshDriverSession(req.body.refreshToken);
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return res.status(401).json({ success: false, message: message(error) });
  }
}

export async function getCurrentDriverController(req: Request, res: Response) {
  const { driverUser, accessToken } = getDriverRequest(req);
  return res.status(200).json({
    success: true,
    data: await serializeDriver(driverUser, accessToken),
  });
}

export async function signOutDriverController(req: Request, res: Response) {
  try {
    await signOutDriver(getDriverRequest(req).accessToken);
    return res.status(200).json({ success: true, message: 'Signed out successfully' });
  } catch (error) {
    return res.status(400).json({ success: false, message: message(error) });
  }
}
