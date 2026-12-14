import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission } from '@/lib/permissions/rbac';
import { updateCardLifecycleSchema } from '@/lib/validations/schemas';
import { advanceCardLifecycle } from '@/services/transaction.service';
import { recordAuditLog } from '@/services/audit.service';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission('cards.update_lifecycle');
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateCardLifecycleSchema.parse(body);

    const result = await advanceCardLifecycle(user, id, parsed);

    await recordAuditLog({
      actor: user,
      action: 'CARD_LIFECYCLE_UPDATED',
      entityType: 'CREDIT_CARD',
      entityId: id,
      status: 'SUCCESS',
      metadata: { fromStatus: result.fromStatus, toStatus: result.toStatus },
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
