import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission } from '@/lib/permissions/rbac';
import { createLeadSchema } from '@/lib/validations/schemas';
import { createLead, getAcquisitionAnalytics, listLeads } from '@/services/acquisition.service';
import { recordAuditLog } from '@/services/audit.service';

export async function GET(req: NextRequest) {
  try {
    const user = await requirePermission('leads.read');
    const sp = req.nextUrl.searchParams;
    const period = sp.get('period') ?? '2026-12';
    const areaId = sp.get('areaId');
    const branchId = sp.get('branchId');
    const streamId = sp.get('streamId');
    const picUserId = sp.get('picUserId');
    const pipelineStatus = sp.get('pipelineStatus');
    const followUpStatus = sp.get('followUpStatus');
    const search = sp.get('search');
    const page = Number(sp.get('page') ?? 1);
    const pageSize = Number(sp.get('pageSize') ?? 20);
    const sortBy = sp.get('sortBy') ?? 'lead_received_date';
    const sortDir = sp.get('sortDir') === 'asc' ? 'asc' : 'desc';

    const [analytics, leads] = await Promise.all([
      getAcquisitionAnalytics(user, { period, areaId, branchId, streamId }),
      listLeads(user, {
        period,
        areaId,
        branchId,
        streamId,
        picUserId,
        pipelineStatus,
        followUpStatus,
        search,
        page,
        pageSize,
        sortBy,
        sortDir,
      }),
    ]);

    return NextResponse.json({ analytics, leads });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission('leads.create');
    const body = await req.json();
    const parsed = createLeadSchema.parse(body);
    const created = await createLead(user, parsed);

    await recordAuditLog({
      actor: user,
      action: 'LEAD_CREATED',
      entityType: 'LEAD',
      entityId: created.id,
      areaId: parsed.areaId,
      branchId: parsed.branchId ?? null,
      status: 'SUCCESS',
      metadata: { leadCode: created.leadCode, cif: parsed.cif },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
