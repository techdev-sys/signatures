import type { Request } from 'express';

import { supabase } from '../../database/supabase.js';

export type AuditEvent = {
  actorUserId?: string;
  actorRole: string;
  branchId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  result?: 'success' | 'failure';
  metadata?: Record<string, unknown>;
};

export async function recordAuditEvent(req: Request, event: AuditEvent) {
  const { error } = await supabase.from('audit_logs').insert({
    actor_user_id: event.actorUserId ?? null,
    actor_role: event.actorRole,
    branch_id: event.branchId ?? null,
    action: event.action,
    entity_type: event.entityType,
    entity_id: event.entityId ?? null,
    result: event.result ?? 'success',
    request_id: resHeader(req, 'x-request-id'),
    ip_address: req.ip || null,
    user_agent: req.header('user-agent')?.slice(0, 500) ?? null,
    metadata: event.metadata ?? {},
  });

  if (error) {
    console.error('Failed to write audit log:', error.message);
  }
}

function resHeader(req: Request, name: string) {
  const value = req.res?.getHeader(name);
  return typeof value === 'string' ? value : null;
}
