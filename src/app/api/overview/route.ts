import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requireAuth } from '@/lib/permissions/rbac';
import { getOverviewDashboardData } from '@/services/overview.service';
import { generateBusinessInsights, getPriorityActionList } from '@/services/bi.service';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const sp = req.nextUrl.searchParams;
    const period = sp.get('period') ?? '2026-12';
    const areaId = sp.get('areaId');

    const [overview, priorityActions, insights] = await Promise.all([
      getOverviewDashboardData(user, period, areaId),
      getPriorityActionList(user, { areaId, limit: 15 }),
      generateBusinessInsights(user, period, areaId),
    ]);

    return NextResponse.json({ ...overview, priorityActions, insights });
  } catch (err) {
    return handleApiError(err);
  }
}
