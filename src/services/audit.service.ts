import { query } from '@/lib/db/pool';
import type { SessionUser } from '@/types/domain';

export interface AuditLogInput {
  actor?: SessionUser | null;
  actorUsername?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  areaId?: string | null;
  branchId?: string | null;
  status?: 'SUCCESS' | 'DENIED' | 'ERROR';
  ipAddress?: string | null;
  metadata?: Record<string, unknown>;
}

export async function recordAuditLog(input: AuditLogInput): Promise<void> {
  try {
    await query(
      `INSERT INTO audit_logs (
          actor_user_id, actor_username, actor_role, action,
          entity_type, entity_id, area_id, branch_id, status, ip_address, metadata
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        input.actor?.id ?? null,
        input.actor?.username ?? input.actorUsername ?? null,
        input.actor?.roleCode ?? input.actorRole ?? null,
        input.action,
        input.entityType,
        input.entityId ?? null,
        input.areaId ?? input.actor?.areaId ?? null,
        input.branchId ?? input.actor?.branchId ?? null,
        input.status ?? 'SUCCESS',
        input.ipAddress ?? null,
        JSON.stringify(input.metadata ?? {}),
      ]
    );
  } catch (err) {
    console.error('[AuditLog] Failed to persist audit entry:', err);
  }
}
