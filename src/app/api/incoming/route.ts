import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission } from '@/lib/permissions/rbac';
import { createIncomingSchema } from '@/lib/validations/schemas';
import { createDailyIncoming, getIncomingDashboard } from '@/services/incoming.service';
import { recordAuditLog } from '@/services/audit.service';

export async function GET(req: NextRequest) {
  try {
    const user = await requirePermission('leads.read');
    const sp = req.nextUrl.searchParams;
    const data = await getIncomingDashboard(user, {
      period: sp.get('period') ?? '2026-12',
      areaId: sp.get('areaId'),
      channel: sp.get('channel'),
      status: sp.get('status'),
      date: sp.get('date'),
      search: sp.get('search'),
    });
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission('leads.create');
    const parsed = createIncomingSchema.parse(await req.json());
    const created = await createDailyIncoming(user, parsed);

    await recordAuditLog({
      actor: user,
      action: 'DAILY_INCOMING_SUBMITTED',
      entityType: 'DAILY_INCOMING',
      entityId: created.id,
      areaId: parsed.areaId,
      branchId: parsed.branchId ?? null,
      status: 'SUCCESS',
      metadata: { incomingCode: created.incoming_code, loanId: created.loan_id, channel: parsed.channel },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
