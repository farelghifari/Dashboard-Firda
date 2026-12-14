import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission } from '@/lib/permissions/rbac';
import { bulkLeadUpdateSchema } from '@/lib/validations/schemas';
import { bulkUpdateLeads } from '@/services/acquisition.service';
import { recordAuditLog } from '@/services/audit.service';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = bulkLeadUpdateSchema.parse(body);
    const perm = parsed.action === 'ASSIGN' ? 'leads.assign' : 'leads.update_followup';
    const user = await requirePermission(perm);

    const result = await bulkUpdateLeads(user, parsed);

    await recordAuditLog({
      actor: user,
      action: `LEAD_BULK_${parsed.action}`,
      entityType: 'LEAD',
      status: 'SUCCESS',
      metadata: { count: result.updatedCount },
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
