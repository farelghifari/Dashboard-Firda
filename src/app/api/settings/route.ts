import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { query } from '@/lib/db/pool';
import { handleApiError, requireAuth, requirePermission } from '@/lib/permissions/rbac';
import { recordAuditLog } from '@/services/audit.service';

export async function GET() {
  try {
    const user = await requireAuth();
    const isSuper = user.roleCode === 'SUPER_ADMIN';

    const [settingsRes, streamsRes, targetsRes, notificationsRes, auditRes] = await Promise.all([
      query<{ key: string; value_json: unknown; category: string; description: string | null }>(
        `SELECT key, value_json, category, description FROM system_settings ORDER BY category, key`
      ),
      query<{ id: string; code: string; name: string; threshold_metric: string; threshold_amount: string; reference_limit: string | null }>(
        `SELECT id, code, name, threshold_metric, threshold_amount::text, reference_limit::text FROM acquisition_streams ORDER BY display_order`
      ),
      query<{
        id: string;
        reporting_period: string;
        area_name: string | null;
        target_leads: number;
        target_approved_cards: number;
        target_activated_cards: number;
        target_tx_amount: string;
      }>(
        `SELECT mt.id, mt.reporting_period, a.name AS area_name,
                mt.target_leads, mt.target_approved_cards, mt.target_activated_cards, mt.target_tx_amount::text
         FROM monthly_targets mt
         LEFT JOIN areas a ON a.id = mt.area_id
         WHERE mt.reporting_period = '2026-12'
           AND ($1::uuid IS NULL OR mt.area_id = $1::uuid)
         ORDER BY a.name`,
        [isSuper ? null : user.areaId]
      ),
      query<{ id: string; severity: string; category: string; title: string; message: string; action_url: string | null; is_read: boolean; created_at: string }>(
        `SELECT id, severity, category, title, message, action_url, is_read, created_at::text
         FROM notifications
         WHERE ($1::uuid IS NULL OR area_id = $1::uuid OR area_id IS NULL)
         ORDER BY created_at DESC
         LIMIT 20`,
        [isSuper ? null : user.areaId]
      ),
      isSuper
        ? query<{ id: string; actor_username: string | null; actor_role: string | null; action: string; entity_type: string; entity_id: string | null; status: string; created_at: string }>(
            `SELECT id, actor_username, actor_role, action, entity_type, entity_id, status, created_at::text
             FROM audit_logs ORDER BY created_at DESC LIMIT 50`
          )
        : Promise.resolve({ rows: [] }),
    ]);

    return NextResponse.json({
      settings: settingsRes.rows,
      streams: streamsRes.rows.map((s) => ({
        ...s,
        threshold_amount: Number(s.threshold_amount),
        reference_limit: s.reference_limit ? Number(s.reference_limit) : null,
      })),
      targets: targetsRes.rows.map((t) => ({ ...t, target_tx_amount: Number(t.target_tx_amount) })),
      notifications: notificationsRes.rows,
      auditLogs: auditRes.rows,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const updateSettingSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SETTING'),
    key: z.string(),
    valueJson: z.record(z.unknown()),
  }),
  z.object({
    type: z.literal('STREAM_THRESHOLD'),
    streamId: z.string().uuid(),
    thresholdAmount: z.coerce.number().min(0),
    referenceLimit: z.coerce.number().min(0).optional(),
  }),
  z.object({
    type: z.literal('TARGET'),
    targetId: z.string().uuid(),
    targetLeads: z.coerce.number().int().min(0),
    targetApprovedCards: z.coerce.number().int().min(0),
    targetActivatedCards: z.coerce.number().int().min(0),
    targetTxAmount: z.coerce.number().min(0),
  }),
  z.object({
    type: z.literal('BRANCH_CREATE'),
    areaId: z.string().uuid(),
    code: z.string().min(3).max(32),
    name: z.string().min(3).max(150),
    branchType: z.enum(['KC', 'KCP', 'KK']),
    city: z.string().min(2).max(80),
  }),
]);

export async function PATCH(req: NextRequest) {
  try {
    const user = await requirePermission('org.configure');
    const parsed = updateSettingSchema.parse(await req.json());

    if (parsed.type === 'SETTING') {
      await query(
        `UPDATE system_settings SET value_json = $2, updated_by = $3 WHERE key = $1`,
        [parsed.key, JSON.stringify(parsed.valueJson), user.id]
      );
    } else if (parsed.type === 'STREAM_THRESHOLD') {
      await query(
        `UPDATE acquisition_streams SET threshold_amount = $2, reference_limit = COALESCE($3, reference_limit) WHERE id = $1`,
        [parsed.streamId, parsed.thresholdAmount, parsed.referenceLimit ?? null]
      );
    } else if (parsed.type === 'TARGET') {
      await query(
        `UPDATE monthly_targets SET
            target_leads = $2, target_approved_cards = $3,
            target_activated_cards = $4, target_tx_amount = $5
         WHERE id = $1`,
        [parsed.targetId, parsed.targetLeads, parsed.targetApprovedCards, parsed.targetActivatedCards, parsed.targetTxAmount]
      );
    } else if (parsed.type === 'BRANCH_CREATE') {
      await query(
        `INSERT INTO branches (area_id, code, name, branch_type, city) VALUES ($1,$2,$3,$4,$5)`,
        [parsed.areaId, parsed.code, parsed.name, parsed.branchType, parsed.city]
      );
    }

    await recordAuditLog({
      actor: user,
      action: `CONFIG_${parsed.type}_UPDATED`,
      entityType: 'CONFIGURATION',
      status: 'SUCCESS',
      metadata: parsed,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
