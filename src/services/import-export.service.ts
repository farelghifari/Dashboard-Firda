import ExcelJS from 'exceljs';
import { query, withTransaction } from '@/lib/db/pool';
import { AuthorizationError, resolveOrgScope } from '@/lib/permissions/rbac';
import { maskEmail, maskPhone } from '@/lib/utils/masking';
import type { SessionUser } from '@/types/domain';

export interface ParsedSpreadsheet {
  headers: string[];
  rows: Record<string, string>[];
  fileFormat: 'XLSX' | 'CSV';
}

function parseCsvText(text: string): ParsedSpreadsheet {
  const lines: string[][] = [];
  let row: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(current.trim());
      current = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i++;
      row.push(current.trim());
      if (row.some((cell) => cell !== '')) lines.push(row);
      row = [];
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.length > 0 || row.length > 0) {
    row.push(current.trim());
    if (row.some((cell) => cell !== '')) lines.push(row);
  }

  if (lines.length === 0) return { headers: [], rows: [], fileFormat: 'CSV' };
  const headers = lines[0].map((h) => h.trim());
  const rows = lines.slice(1).map((vals) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = (vals[idx] ?? '').trim();
    });
    return obj;
  });
  return { headers, rows, fileFormat: 'CSV' };
}

export async function parseUploadedSpreadsheet(
  fileName: string,
  buffer: Buffer
): Promise<ParsedSpreadsheet> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.csv')) {
    return parseCsvText(buffer.toString('utf8'));
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return { headers: [], rows: [], fileFormat: 'XLSX' };

  const headers: string[] = [];
  const rows: Record<string, string>[] = [];

  sheet.eachRow((excelRow, rowNumber) => {
    const values = (excelRow.values as unknown[]).slice(1).map((v) =>
      v === null || v === undefined ? '' : String(v).trim()
    );
    if (rowNumber === 1) {
      values.forEach((h) => headers.push(h));
    } else if (values.some((v) => v !== '')) {
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = values[idx] ?? '';
      });
      rows.push(obj);
    }
  });

  return { headers, rows, fileFormat: 'XLSX' };
}

export interface LeadImportValidationRow {
  rowNumber: number;
  cif: string;
  fullName: string;
  phone: string;
  email: string;
  streamCode: string;
  areaCode: string;
  branchCode: string;
  cardType: string;
  proposedLimit: number;
  status: 'NEW' | 'UPDATE' | 'DUPLICATE' | 'INVALID';
  errorMessage?: string;
}

export async function validateAndCommitLeadImport(
  user: SessionUser,
  params: {
    fileName: string;
    fileFormat: 'XLSX' | 'CSV';
    rows: Record<string, string>[];
    columnMapping: Record<string, string>;
    commit: boolean;
  }
) {
  const scope = resolveOrgScope(user);

  const [areasRes, branchesRes, streamsRes, existingLeadsRes] = await Promise.all([
    query<{ id: string; code: string; name: string; region_id: string }>(`SELECT id, code, name, region_id FROM areas WHERE deleted_at IS NULL`),
    query<{ id: string; code: string; area_id: string }>(`SELECT id, code, area_id FROM branches WHERE deleted_at IS NULL`),
    query<{ id: string; code: string; name: string }>(`SELECT id, code, name FROM acquisition_streams`),
    query<{ cif: string; stream_code: string; reporting_period: string }>(
      `SELECT c.cif, s.code AS stream_code, l.reporting_period
       FROM leads l
       JOIN customers c ON c.id = l.customer_id
       JOIN acquisition_streams s ON s.id = l.stream_id
       WHERE l.deleted_at IS NULL AND l.reporting_period = '2026-12'`
    ),
  ]);

  const areaByCode = new Map(areasRes.rows.map((a) => [a.code.toUpperCase(), a]));
  const areaByName = new Map(areasRes.rows.map((a) => [a.name.toUpperCase(), a]));
  const branchByCode = new Map(branchesRes.rows.map((b) => [b.code.toUpperCase(), b]));
  const streamByCode = new Map(streamsRes.rows.map((s) => [s.code.toUpperCase(), s]));
  const existingKeys = new Set(existingLeadsRes.rows.map((e) => `${e.cif}:${e.stream_code}`));
  const seenInFile = new Set<string>();

  const m = params.columnMapping;
  const evaluated: LeadImportValidationRow[] = [];

  params.rows.forEach((raw, idx) => {
    const rowNumber = idx + 2;
    const cif = (raw[m.cif ?? 'cif'] ?? '').trim();
    const fullName = (raw[m.fullName ?? 'full_name'] ?? '').trim();
    const phone = (raw[m.phone ?? 'phone'] ?? '').trim();
    const email = (raw[m.email ?? 'email'] ?? '').trim();
    const streamCode = (raw[m.streamCode ?? 'stream_code'] ?? '').trim().toUpperCase();
    const areaRaw = (raw[m.areaCode ?? 'area_code'] ?? '').trim().toUpperCase();
    const branchCode = (raw[m.branchCode ?? 'branch_code'] ?? '').trim().toUpperCase();
    const cardType = (raw[m.cardType ?? 'card_type'] ?? 'Mandiri Gold').trim();
    const proposedLimit = Number(raw[m.proposedLimit ?? 'proposed_limit'] ?? 15000000);

    const area = areaByCode.get(areaRaw) ?? areaByName.get(areaRaw);
    const stream = streamByCode.get(streamCode);

    let status: LeadImportValidationRow['status'] = 'NEW';
    let errorMessage: string | undefined;

    if (!cif || cif.length < 4 || !fullName) {
      status = 'INVALID';
      errorMessage = 'Missing or invalid CIF / Customer Name.';
    } else if (!stream) {
      status = 'INVALID';
      errorMessage = `Unknown Acquisition Stream code "${streamCode}".`;
    } else if (!area) {
      status = 'INVALID';
      errorMessage = `Unknown Area "${areaRaw}".`;
    } else if (scope.areaId && area.id !== scope.areaId) {
      status = 'INVALID';
      errorMessage = `Permission denied: Area "${area.name}" is outside your assigned Area scope.`;
    } else if (Number.isNaN(proposedLimit) || proposedLimit < 0) {
      status = 'INVALID';
      errorMessage = 'Invalid proposed credit limit.';
    } else {
      const key = `${cif}:${stream.code}`;
      if (seenInFile.has(key) || existingKeys.has(key)) {
        status = 'DUPLICATE';
        errorMessage = `Duplicate lead for CIF ${cif} and stream ${stream.code} in current period.`;
      } else {
        seenInFile.add(key);
      }
    }

    evaluated.push({
      rowNumber,
      cif,
      fullName,
      phone,
      email,
      streamCode,
      areaCode: area?.code ?? areaRaw,
      branchCode,
      cardType,
      proposedLimit: Number.isFinite(proposedLimit) ? proposedLimit : 15000000,
      status,
      errorMessage,
    });
  });

  const summary = {
    totalRows: evaluated.length,
    newCount: evaluated.filter((r) => r.status === 'NEW').length,
    updatedCount: evaluated.filter((r) => r.status === 'UPDATE').length,
    duplicateCount: evaluated.filter((r) => r.status === 'DUPLICATE').length,
    invalidCount: evaluated.filter((r) => r.status === 'INVALID').length,
    rejectedCount: evaluated.filter((r) => r.status === 'DUPLICATE' || r.status === 'INVALID').length,
  };

  if (!params.commit) {
    return { committed: false, summary, previewRows: evaluated.slice(0, 100), errors: evaluated.filter((r) => r.errorMessage) };
  }

  const batchResult = await withTransaction(async (client) => {
    const batchCode = `IMP-${Date.now().toString(36).toUpperCase()}`;
    const batchStatus =
      summary.newCount === 0 && summary.rejectedCount > 0
        ? 'FAILED'
        : summary.rejectedCount > 0
        ? 'PARTIAL'
        : 'COMPLETED';

    const batchIns = await client.query<{ id: string }>(
      `INSERT INTO import_batches (
          batch_code, import_type, file_name, file_format, uploaded_by, area_id,
          total_rows, new_count, updated_count, duplicate_count, invalid_count, rejected_count,
          status, column_mapping, completed_at
       ) VALUES ($1,'LEADS',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,NOW())
       RETURNING id`,
      [
        batchCode,
        params.fileName,
        params.fileFormat,
        user.id,
        scope.areaId,
        summary.totalRows,
        summary.newCount,
        summary.updatedCount,
        summary.duplicateCount,
        summary.invalidCount,
        summary.rejectedCount,
        batchStatus,
        JSON.stringify(params.columnMapping),
      ]
    );
    const batchId = batchIns.rows[0].id;

    for (const row of evaluated) {
      if (row.status === 'INVALID' || row.status === 'DUPLICATE') {
        await client.query(
          `INSERT INTO import_batch_errors (batch_id, row_number, error_type, raw_identifier, error_message, raw_payload)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [
            batchId,
            row.rowNumber,
            row.status === 'DUPLICATE' ? 'DUPLICATE' : 'VALIDATION',
            row.cif || null,
            row.errorMessage ?? 'Rejected row',
            JSON.stringify(row),
          ]
        );
        continue;
      }

      const area = areaByCode.get(row.areaCode.toUpperCase())!;
      const stream = streamByCode.get(row.streamCode.toUpperCase())!;
      const branch = row.branchCode ? branchByCode.get(row.branchCode.toUpperCase()) : null;

      let customerId: string;
      const custRes = await client.query<{ id: string }>(`SELECT id FROM customers WHERE cif = $1`, [row.cif]);
      if (custRes.rows[0]) {
        customerId = custRes.rows[0].id;
      } else {
        const insCust = await client.query<{ id: string }>(
          `INSERT INTO customers (cif, full_name, phone, email, region_id, area_id, branch_id, lifecycle_stage)
           VALUES ($1,$2,$3,$4,$5,$6,$7,'LEAD') RETURNING id`,
          [row.cif, row.fullName, row.phone || null, row.email || null, area.region_id, area.id, branch?.id ?? null]
        );
        customerId = insCust.rows[0].id;
      }

      const leadCode = `LD-IMP-${Date.now().toString(36).toUpperCase()}-${row.rowNumber}`;
      const insLead = await client.query<{ id: string }>(
        `INSERT INTO leads (
            lead_code, customer_id, stream_id, region_id, area_id, branch_id,
            lead_received_date, follow_up_status, pipeline_status, credit_card_type,
            proposed_limit, next_action, reporting_period, import_batch_id
         ) VALUES ($1,$2,$3,$4,$5,$6,DATE '2026-12-13','NOT_STARTED','NEW_LEAD',$7,$8,'Initial RM outreach','2026-12',$9)
         RETURNING id`,
        [leadCode, customerId, stream.id, area.region_id, area.id, branch?.id ?? null, row.cardType, row.proposedLimit, batchId]
      );

      await client.query(
        `INSERT INTO lead_status_history (lead_id, from_status, to_status, changed_by, remarks)
         VALUES ($1, NULL, 'NEW_LEAD', $2, $3)`,
        [insLead.rows[0].id, user.id, `Imported via batch ${batchCode}`]
      );
    }

    return { batchId, batchCode, status: batchStatus };
  });

  return { committed: true, ...batchResult, summary, errors: evaluated.filter((r) => r.errorMessage) };
}

export async function listImportHistory(user: SessionUser) {
  const scope = resolveOrgScope(user);
  const { rows } = await query<{
    id: string;
    batch_code: string;
    import_type: string;
    file_name: string;
    file_format: string;
    uploaded_by_name: string;
    total_rows: number;
    new_count: number;
    updated_count: number;
    duplicate_count: number;
    invalid_count: number;
    rejected_count: number;
    status: string;
    created_at: string;
  }>(
    `SELECT ib.id, ib.batch_code, ib.import_type, ib.file_name, ib.file_format,
            u.full_name AS uploaded_by_name, ib.total_rows, ib.new_count, ib.updated_count,
            ib.duplicate_count, ib.invalid_count, ib.rejected_count, ib.status, ib.created_at::text
     FROM import_batches ib
     JOIN users u ON u.id = ib.uploaded_by
     WHERE ($1::uuid IS NULL OR ib.area_id = $1::uuid)
     ORDER BY ib.created_at DESC
     LIMIT 30`,
    [scope.areaId]
  );
  return rows;
}

export async function generateScopedReportExport(
  user: SessionUser,
  params: {
    reportType: string;
    format: 'XLSX' | 'CSV';
    period: string;
    areaId?: string | null;
  }
): Promise<{ buffer: Buffer; fileName: string; contentType: string; rowCount: number }> {
  const scope = resolveOrgScope(user, params.areaId ?? null, null);
  const periodParam = params.period === 'ALL' ? null : params.period;

  let columns: { header: string; key: string; width?: number }[] = [];
  let dataRows: Record<string, unknown>[] = [];

  if (
    params.reportType === 'CUSTOMER_FOLLOWUP' ||
    params.reportType === 'APPLICATION_APPROVAL' ||
    params.reportType === 'REGIONAL_ACQUISITION' ||
    params.reportType === 'AREA_ACQUISITION'
  ) {
    const { rows } = await query<{
      lead_code: string;
      cif: string;
      customer_name: string;
      phone: string | null;
      email: string | null;
      area_name: string;
      branch_name: string | null;
      stream_name: string;
      pic_name: string | null;
      pipeline_status: string;
      follow_up_status: string;
      credit_card_type: string | null;
      proposed_limit: string | null;
      lead_received_date: string;
      reporting_period: string;
    }>(
      `SELECT l.lead_code, c.cif, c.full_name AS customer_name, c.phone, c.email,
              a.name AS area_name, b.name AS branch_name, s.short_label AS stream_name,
              l.pic_name, l.pipeline_status, l.follow_up_status, l.credit_card_type,
              l.proposed_limit::text, l.lead_received_date::text, l.reporting_period
       FROM leads l
       JOIN customers c ON c.id = l.customer_id
       JOIN areas a ON a.id = l.area_id
       LEFT JOIN branches b ON b.id = l.branch_id
       JOIN acquisition_streams s ON s.id = l.stream_id
       WHERE l.deleted_at IS NULL
         AND ($1::text IS NULL OR l.reporting_period = $1::text)
         AND ($2::uuid IS NULL OR l.area_id = $2::uuid)
         AND ($3::uuid IS NULL OR l.branch_id = $3::uuid)
       ORDER BY l.lead_received_date DESC`,
      [periodParam, scope.areaId, scope.branchId]
    );

    columns = [
      { header: 'Lead Code', key: 'lead_code', width: 22 },
      { header: 'CIF', key: 'cif', width: 16 },
      { header: 'Customer Name', key: 'customer_name', width: 24 },
      { header: 'Phone (Masked)', key: 'phone_masked', width: 18 },
      { header: 'Email (Masked)', key: 'email_masked', width: 24 },
      { header: 'Area', key: 'area_name', width: 20 },
      { header: 'Branch', key: 'branch_name', width: 24 },
      { header: 'Stream', key: 'stream_name', width: 20 },
      { header: 'PIC', key: 'pic_name', width: 20 },
      { header: 'Pipeline Status', key: 'pipeline_status', width: 22 },
      { header: 'Follow-up Status', key: 'follow_up_status', width: 18 },
      { header: 'Card Type', key: 'credit_card_type', width: 22 },
      { header: 'Proposed Limit (IDR)', key: 'proposed_limit', width: 18 },
      { header: 'Received Date', key: 'lead_received_date', width: 14 },
      { header: 'Period', key: 'reporting_period', width: 10 },
    ];

    dataRows = rows.map((r) => ({
      ...r,
      phone_masked: maskPhone(r.phone),
      email_masked: maskEmail(r.email),
      proposed_limit: Number(r.proposed_limit ?? 0),
    }));
  } else if (
    params.reportType === 'CARD_LIFECYCLE' ||
    params.reportType === 'CARD_ACTIVATION' ||
    params.reportType === 'TRANSACTION_PERFORMANCE'
  ) {
    const { rows } = await query<{
      card_ref: string;
      masked_card_number: string;
      cif: string;
      customer_name: string;
      area_name: string;
      branch_name: string | null;
      card_type: string;
      credit_limit: string;
      current_lifecycle_status: string;
      approval_date: string;
      activation_date: string | null;
      total_transaction_volume: number;
      total_transaction_amount: string;
      estimated_revenue: string;
    }>(
      `SELECT cc.card_ref, cc.masked_card_number, c.cif, c.full_name AS customer_name,
              a.name AS area_name, b.name AS branch_name, cc.card_type,
              cc.credit_limit::text, cc.current_lifecycle_status, cc.approval_date::text,
              cc.activation_date::text, cc.total_transaction_volume,
              cc.total_transaction_amount::text, cc.estimated_revenue::text
       FROM credit_cards cc
       JOIN customers c ON c.id = cc.customer_id
       JOIN areas a ON a.id = cc.area_id
       LEFT JOIN branches b ON b.id = cc.branch_id
       WHERE cc.deleted_at IS NULL
         AND ($1::text IS NULL OR cc.reporting_period = $1::text)
         AND ($2::uuid IS NULL OR cc.area_id = $2::uuid)
         AND ($3::uuid IS NULL OR cc.branch_id = $3::uuid)
       ORDER BY cc.approval_date DESC`,
      [periodParam, scope.areaId, scope.branchId]
    );

    columns = [
      { header: 'Card Ref', key: 'card_ref', width: 18 },
      { header: 'Masked Card No', key: 'masked_card_number', width: 22 },
      { header: 'CIF', key: 'cif', width: 16 },
      { header: 'Customer Name', key: 'customer_name', width: 24 },
      { header: 'Area', key: 'area_name', width: 20 },
      { header: 'Branch', key: 'branch_name', width: 24 },
      { header: 'Card Type', key: 'card_type', width: 22 },
      { header: 'Credit Limit (IDR)', key: 'credit_limit', width: 18 },
      { header: 'Lifecycle Status', key: 'current_lifecycle_status', width: 22 },
      { header: 'Approval Date', key: 'approval_date', width: 14 },
      { header: 'Activation Date', key: 'activation_date', width: 14 },
      { header: 'Tx Volume', key: 'total_transaction_volume', width: 12 },
      { header: 'Tx Amount (IDR)', key: 'total_transaction_amount', width: 18 },
      { header: 'Est. Revenue (IDR)', key: 'estimated_revenue', width: 18 },
    ];

    dataRows = rows.map((r) => ({
      ...r,
      credit_limit: Number(r.credit_limit),
      total_transaction_amount: Number(r.total_transaction_amount),
      estimated_revenue: Number(r.estimated_revenue),
    }));
  } else {
    throw new AuthorizationError(`Unsupported report type: ${params.reportType}`, 400);
  }

  const stamp = new Date().toISOString().slice(0, 10);
  if (params.format === 'CSV') {
    const headerLine = columns.map((c) => `"${c.header}"`).join(',');
    const bodyLines = dataRows.map((row) =>
      columns
        .map((c) => {
          const val = String(row[c.key] ?? '').replace(/"/g, '""');
          return `"${val}"`;
        })
        .join(',')
    );
    const csv = [headerLine, ...bodyLines].join('\n');
    return {
      buffer: Buffer.from(csv, 'utf8'),
      fileName: `Mandiri_R7_${params.reportType}_${stamp}.csv`,
      contentType: 'text/csv; charset=utf-8',
      rowCount: dataRows.length,
    };
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Bank Mandiri Region VII Control Tower';
  const sheet = workbook.addWorksheet(params.reportType.slice(0, 31));
  sheet.columns = columns;
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF003D79' } };
  dataRows.forEach((r) => sheet.addRow(r));

  const outBuf = Buffer.from(await workbook.xlsx.writeBuffer());
  return {
    buffer: outBuf,
    fileName: `Mandiri_R7_${params.reportType}_${stamp}.xlsx`,
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    rowCount: dataRows.length,
  };
}
