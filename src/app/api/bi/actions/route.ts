import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { query } from '@/lib/db/pool';
import { assertRecordInScope, handleApiError, requireAuth } from '@/lib/permissions/rbac';
import { getPriorityActionList } from '@/services/bi.service';
import { recordAuditLog } from '@/services/audit.service';

const actionUpdateSchema = z.object({
  ruleCode: z.string().min(3),
  entityType: z.enum(['LEAD', 'APPLICATION', 'CREDIT_CARD', 'AREA', 'BRANCH']),
  entityId: z.string().uuid(),
  customerId: z.string().uuid().optional().nullable(),
  areaId: z.string().uuid(),
  issue: z.string(),
  priority: z.enum(['HIGH', 'MEDIUM', 'LOW']),
  recommendedAction: z.string(),
  dueDate: z.string(),
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'DISMISSED']),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const sp = req.nextUrl.searchParams;
    const items = await getPriorityActionList(user, {
      areaId: sp.get('areaId'),
      priority: sp.get('priority'),
      limit: Number(sp.get('limit') ?? 100),
    });
    return NextResponse.json({ items });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const parsed = actionUpdateSchema.parse(await req.json());
    assertRecordInScope(user, parsed.areaId);

    await query(
      `INSERT INTO action_recommendations (
          rule_code, entity_type, entity_id, customer_id, area_id,
          issue, priority, recommended_action, due_date, status,
          resolved_by, resolved_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::date,$10,$11,$12)
       ON CONFLICT (rule_code, entity_id) DO UPDATE SET
          status = EXCLUDED.status,
          resolved_by = EXCLUDED.resolved_by,
          resolved_at = EXCLUDED.resolved_at`,
      [
        parsed.ruleCode,
        parsed.entityType,
        parsed.entityId,
        parsed.customerId ?? null,
        parsed.areaId,
        parsed.issue,
        parsed.priority,
        parsed.recommendedAction,
        parsed.dueDate,
        parsed.status,
        parsed.status === 'RESOLVED' || parsed.status === 'DISMISSED' ? user.id : null,
        parsed.status === 'RESOLVED' || parsed.status === 'DISMISSED' ? new Date().toISOString() : null,
      ]
    );

    await recordAuditLog({
      actor: user,
      action: 'BI_ACTION_STATUS_UPDATED',
      entityType: parsed.entityType,
      entityId: parsed.entityId,
      areaId: parsed.areaId,
      status: 'SUCCESS',
      metadata: { ruleCode: parsed.ruleCode, newStatus: parsed.status },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
