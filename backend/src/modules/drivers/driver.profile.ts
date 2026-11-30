import type { Request, Response } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  getDriverRequest,
  type AuthenticatedDriver,
} from '../../middleware/driverAuth.js';
import { supabase as systemDb } from '../../database/supabase.js';
import { publicErrorMessage } from '../../security/errors.js';
import { recordAuditEvent } from '../audit/audit.service.js';

type ProfileChanges = { isOnline?: boolean; fullName?: string; phone?: string };

/**
 * A driver updates only their own row: online/offline, display name, phone.
 * Branch, code, status of deliveries and vehicle details stay with admins.
 */
export async function updateDriverProfile(
  driver: AuthenticatedDriver,
  changes: ProfileChanges,
  db: SupabaseClient,
) {
  const update: Record<string, unknown> = {};
  const details: Record<string, unknown> = {};

  if (changes.fullName !== undefined) details.full_name = changes.fullName;
  if (changes.phone !== undefined) details.phone = changes.phone;

  if (changes.isOnline !== undefined) {
    if (!changes.isOnline && driver.status === 'busy') {
      throw new Error('Finish your current delivery before going offline');
    }
    update.is_online = changes.isOnline;
    if (driver.status !== 'busy') {
      update.status = changes.isOnline ? 'available' : 'offline';
    }
  }

  if (Object.keys(update).length) {
    const { error } = await db.from('drivers').update(update).eq('id', driver.id);
    if (error) throw new Error(`Failed to update profile: ${error.message}`);
  }

  // Drivers have no database grant on name/phone, so the API writes them for
  // the driver whose identity it has just verified, and nothing else.
  if (Object.keys(details).length) {
    const { error } = await systemDb.from('drivers').update(details).eq('id', driver.id);
    if (error) throw new Error(`Failed to update profile: ${error.message}`);

    // Keep the driver's profiles row (where their role is shown) in step.
    if (driver.auth_user_id) {
      const { error: profileError } = await systemDb
        .from('profiles')
        .update(details)
        .eq('auth_user_id', driver.auth_user_id);
      if (profileError) throw new Error(`Failed to update profile: ${profileError.message}`);
    }
  }

  const { data, error } = await db
    .from('drivers')
    .select('id, full_name, phone, is_online, status')
    .eq('id', driver.id)
    .single();

  if (error || !data) {
    throw new Error(`Failed to update profile: ${error?.message ?? 'not found'}`);
  }

  return data;
}

export async function updateDriverProfileController(req: Request, res: Response) {
  try {
    const { driver, driverDb, driverUser } = getDriverRequest(req);
    const updated = await updateDriverProfile(driver, req.body, driverDb);
    await recordAuditEvent(req, {
      actorUserId: driverUser.id,
      actorRole: 'driver',
      branchId: driver.branch_id,
      action: 'driver.profile_updated',
      entityType: 'driver',
      entityId: driver.id,
      metadata: { fields: Object.keys(req.body) },
    });
    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: publicErrorMessage(error, 'Failed to update profile'),
    });
  }
}
