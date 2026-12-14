import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission } from '@/lib/permissions/rbac';
import { reconcileIncomingSchema } from '@/lib/validations/schemas';
import { reconcileDailyIncoming } from '@/services/incoming.service';
import { recordAuditLog } from '@/services/audit.service';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission('leads.update_pipeline');
    const { id } = await context.params;
    const parsed = reconcileIncomingSchema.parse(await req.json());

    const result = await reconcileDailyIncoming(user, id, parsed);

    await recordAuditLog({
      actor: user,
      action: 'INCOMING_HO_RECONCILED',
      entityType: 'DAILY_INCOMING',
      entityId: id,
      status: 'SUCCESS',
      metadata: { incomingStatus: parsed.incomingStatus, hoReportDate: parsed.hoReportDate },
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
