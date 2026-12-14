import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission } from '@/lib/permissions/rbac';
import { generateScopedReportExport } from '@/services/import-export.service';
import { recordAuditLog } from '@/services/audit.service';

export async function GET(req: NextRequest) {
  try {
    const user = await requirePermission('reports.export');
    const sp = req.nextUrl.searchParams;
    const reportType = sp.get('reportType') ?? 'REGIONAL_ACQUISITION';
    const format = (sp.get('format') ?? 'XLSX').toUpperCase() === 'CSV' ? 'CSV' : 'XLSX';
    const period = sp.get('period') ?? '2026-12';
    const areaId = sp.get('areaId');

    const exported = await generateScopedReportExport(user, {
      reportType,
      format,
      period,
      areaId,
    });

    await recordAuditLog({
      actor: user,
      action: 'REPORT_EXPORTED',
      entityType: 'REPORT',
      entityId: reportType,
      status: 'SUCCESS',
      metadata: { format, period, rowCount: exported.rowCount },
    });

    return new NextResponse(new Uint8Array(exported.buffer), {
      status: 200,
      headers: {
        'Content-Type': exported.contentType,
        'Content-Disposition': `attachment; filename="${exported.fileName}"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
