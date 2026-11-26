import type { Request, Response } from 'express';
import { publicErrorMessage } from '../../security/errors.js';

import {
  getAvailableCustomerMenu,
  getBranchMenu,
  getPublicBranchMenu,
} from './menu.service.js';

function pathValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

// Public menu mutations intentionally live behind the authenticated staff API.
function errorMessage(error: unknown, fallback: string) {
  return publicErrorMessage(error, fallback);
}

export async function listAvailableMenuController(
  _req: Request,
  res: Response,
) {
  try {
    const items = await getAvailableCustomerMenu();
    return res.status(200).json({ success: true, count: items.length, data: items });
  } catch (error) {
    console.error('Failed to load customer menu:', error);
    return res.status(400).json({
      success: false,
      message: errorMessage(error, 'Failed to load menu'),
    });
  }
}
export async function listBranchMenuController(req: Request, res: Response) {
  try {
    const branchCode = pathValue(req.params.branchCode);
    if (!branchCode) {
      return res.status(400).json({ success: false, message: 'Branch code is required' });
    }

    const result = await getBranchMenu(branchCode);
    return res.status(200).json({
      success: true,
      count: result.items.length,
      branch: result.branch,
      data: result.items,
    });
  } catch (error) {
    console.error('Failed to load branch menu:', error);
    return res.status(400).json({
      success: false,
      message: errorMessage(error, 'Failed to load branch menu'),
    });
  }
}
export async function getPublicBranchMenuController(req: Request, res: Response) {
  try {
    const branchCode = pathValue(req.params.branchCode);
    if (!branchCode) {
      return res.status(400).json({ success: false, message: 'Branch code is required' });
    }

    const result = await getPublicBranchMenu(branchCode);
    return res.status(200).json({
      success: true,
      count: result.items.length,
      branch: result.branch,
      data: result.items,
    });
  } catch (error) {
    console.error('Failed to load branch menu:', error);
    return res.status(404).json({
      success: false,
      message: errorMessage(error, 'Menu unavailable'),
    });
  }
}
// End of public menu controllers.
