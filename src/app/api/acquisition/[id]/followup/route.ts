import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission } from '@/lib/permissions/rbac';
import { updateFollowUpSchema } from '@/lib/validations/schemas';
import { logLeadFollowUpAndUpdatePipeline } from '@/services/acquisition.service';
import { recordAuditLog } from '@/services/audit.service';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission('leads.update_followup');
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateFollowUpSchema.parse(body);

    const result = await logLeadFollowUpAndUpdatePipeline(user, id, parsed);

    await recordAuditLog({
      actor: user,
      action: 'LEAD_FOLLOWUP_AND_PIPELINE_UPDATED',
      entityType: 'LEAD',
      entityId: id,
      status: 'SUCCESS',
      metadata: {
        channel: parsed.channel,
        outcome: parsed.outcome,
        newPipelineStatus: parsed.newPipelineStatus,
        applicationRef: result.applicationRef,
      },
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
