import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requirePermission } from '@/lib/permissions/rbac';
import { checkRateLimit } from '@/lib/security/rate-limit';
import {
  listImportHistory,
  parseUploadedSpreadsheet,
  validateAndCommitLeadImport,
} from '@/services/import-export.service';
import { recordAuditLog } from '@/services/audit.service';

export async function GET() {
  try {
    const user = await requirePermission('imports.execute');
    const history = await listImportHistory(user);
    return NextResponse.json({ history });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission('imports.execute');
    const rl = checkRateLimit(`import:${user.id}`, 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Import rate limit exceeded. Try again shortly.' }, { status: 429 });
    }

    const formData = await req.formData();
    const file = formData.get('file');
    const mode = String(formData.get('mode') ?? 'preview');
    const mappingRaw = String(formData.get('columnMapping') ?? '{}');
    const columnMapping = JSON.parse(mappingRaw) as Record<string, string>;

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Uploaded file is required.' }, { status: 400 });
    }
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: 'File size exceeds 10 MB limit.' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const parsed = await parseUploadedSpreadsheet(file.name, buffer);

    if (mode === 'parse') {
      return NextResponse.json({
        fileName: file.name,
        fileFormat: parsed.fileFormat,
        headers: parsed.headers,
        sampleRows: parsed.rows.slice(0, 10),
        totalRows: parsed.rows.length,
      });
    }

    const result = await validateAndCommitLeadImport(user, {
      fileName: file.name,
      fileFormat: parsed.fileFormat,
      rows: parsed.rows,
      columnMapping,
      commit: mode === 'commit',
    });

    if (mode === 'commit') {
      await recordAuditLog({
        actor: user,
        action: 'DATA_IMPORT_COMMITTED',
        entityType: 'IMPORT_BATCH',
        entityId: (result as { batchCode?: string }).batchCode ?? null,
        status: 'SUCCESS',
        metadata: { fileName: file.name, summary: result.summary },
      });
    }

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
