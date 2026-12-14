import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission } from '@/lib/permissions/rbac';
import { forecastAssumptionsSchema } from '@/lib/validations/schemas';
import { generateForecastReport, updateForecastAssumptions } from '@/services/forecast.service';
import { recordAuditLog } from '@/services/audit.service';

export async function GET(req: NextRequest) {
  try {
    const user = await requirePermission('forecasting.read');
    const areaId = req.nextUrl.searchParams.get('areaId');
    const report = await generateForecastReport(user, areaId);
    return NextResponse.json(report);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await requirePermission('forecasting.configure');
    const parsed = forecastAssumptionsSchema.parse(await req.json());
    const updated = await updateForecastAssumptions(user, {
      ...parsed,
      methodologyNotes: parsed.methodologyNotes ?? '',
    });

    await recordAuditLog({
      actor: user,
      action: 'FORECAST_ASSUMPTIONS_UPDATED',
      entityType: 'FORECAST_ASSUMPTION',
      entityId: updated.id,
      status: 'SUCCESS',
      metadata: parsed,
    });

    return NextResponse.json(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
