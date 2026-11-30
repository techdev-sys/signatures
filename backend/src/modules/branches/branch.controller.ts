import type { Request, Response } from 'express';

import {
  recommendBranchForOrder,
} from './branchAssignment.service.js';
import { getBranches } from './branch.service.js';
import { findNearbyBranches } from './branchNearby.service.js';
import { publicErrorMessage } from '../../security/errors.js';

export async function listBranches(
  _req: Request,
  res: Response,
) {
  try {
    const branches = await getBranches();

    return res.status(200).json({
      success: true,
      count: branches.length,
      data: branches,
    });
  } catch (error) {
    console.error('Failed to load branches:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to load branches',
    });
  }
}

export async function nearbyBranchesController(
  req: Request,
  res: Response,
) {
  try {
    const { latitude, longitude, dish } = req.body;
    const data = await findNearbyBranches({ latitude, longitude }, dish);

    return res.status(200).json({ success: true, data });
  } catch (error) {
    console.error('Nearby branch lookup failed:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to find nearby branches',
    });
  }
}

export async function recommendBranchController(
  req: Request,
  res: Response,
) {
  try {
    const { deliveryLocation, items } = req.body;
    const latitude = deliveryLocation?.latitude;
    const longitude = deliveryLocation?.longitude;

    if (
      typeof latitude !== 'number' ||
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      typeof longitude !== 'number' ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      return res.status(400).json({
        success: false,
        message: 'Valid delivery coordinates are required',
      });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one cart item is required',
      });
    }

    const recommendation =
      await recommendBranchForOrder(
        { latitude, longitude },
        items,
      );

    return res.status(200).json({
      success: true,
      data: recommendation,
    });
  } catch (error) {
    const message = publicErrorMessage(
      error,
      'Failed to recommend a branch',
    );

    console.error('Branch recommendation failed:', error);

    return res.status(400).json({
      success: false,
      message,
    });
  }
}
