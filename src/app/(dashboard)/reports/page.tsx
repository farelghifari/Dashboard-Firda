'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { useControlTower } from '@/components/dashboard/control-tower-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDateID } from '@/lib/utils';

const REPORT_TYPES = [
  { code: 'REGIONAL_ACQUISITION', label: 'Regional Acquisition Performance Report', group: 'Acquisition' },
  { code: 'AREA_ACQUISITION', label: 'Area Acquisition Performance Report', group: 'Acquisition' },
  { code: 'CUSTOMER_FOLLOWUP', label: 'Customer Follow-up & SLA Report', group: 'Acquisition' },
  { code: 'APPLICATION_APPROVAL', label: 'Application Approval & Underwriting Report', group: 'Acquisition' },
  { code: 'CARD_LIFECYCLE', label: 'Card Lifecycle & Issuance Report', group: 'Transaction' },
  { code: 'CARD_ACTIVATION', label: 'Card Activation Monitoring Report', group: 'Transaction' },
  { code: 'TRANSACTION_PERFORMANCE', label: 'Transaction Performance & Utilization Report', group: 'Transaction' },
];

interface ImportBatch {
  id: string;
  batch_code: string;
  import_type: string;
  file_name: string;
  file_format: string;
  uploaded_by_name: string;
  total_rows: number;
  new_count: number;
  duplicate_count: number;
  invalid_count: number;
  rejected_count: number;
  status: string;
  created_at: string;
}

export default function ReportsAndImportPage() {
  const { period, areaId } = useControlTower();
  const [history, setHistory] = useState<ImportBatch[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({
    cif: 'cif',
    fullName: 'full_name',
    phone: 'phone',
    email: 'email',
    streamCode: 'stream_code',
    areaCode: 'area_code',
    branchCode: 'branch_code',
    cardType: 'card_type',
    proposedLimit: 'proposed_limit',
  });
  const [previewResult, setPreviewResult] = useState<{
    committed: boolean;
    batchCode?: string;
    summary: {
      totalRows: number;
      newCount: number;
      updatedCount: number;
      duplicateCount: number;
      invalidCount: number;
      rejectedCount: number;
    };
    errors: { rowNumber: number; errorMessage?: string; cif: string }[];
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadHistory = useCallback(async () => {
    const res = await fetch('/api/imports');
    if (res.ok) {
      const json = await res.json();
      setHistory(json.history ?? []);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  async function handleFileSelect(file: File | null) {
    setSelectedFile(file);
    setPreviewResult(null);
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('mode', 'parse');
    const res = await fetch('/api/imports', { method: 'POST', body: fd });
    if (res.ok) {
      const json = await res.json();
      const hdrs: string[] = json.headers ?? [];
      setHeaders(hdrs);
      // Auto-map matching column headers
      const auto: Record<string, string> = { ...mapping };
      for (const h of hdrs) {
        const lower = h.toLowerCase();
        if (lower.includes('cif')) auto.cif = h;
        if (lower.includes('name') || lower.includes('nama')) auto.fullName = h;
        if (lower.includes('phone') || lower.includes('hp')) auto.phone = h;
        if (lower.includes('email')) auto.email = h;
        if (lower.includes('stream')) auto.streamCode = h;
        if (lower.includes('area')) auto.areaCode = h;
        if (lower.includes('branch') || lower.includes('cabang')) auto.branchCode = h;
        if (lower.includes('card')) auto.cardType = h;
        if (lower.includes('limit')) auto.proposedLimit = h;
      }
      setMapping(auto);
    }
  }

  async function runImport(mode: 'preview' | 'commit') {
    if (!selectedFile) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      fd.append('mode', mode);
      fd.append('columnMapping', JSON.stringify(mapping));
      const res = await fetch('/api/imports', { method: 'POST', body: fd });
      if (res.ok) {
        setPreviewResult(await res.json());
        if (mode === 'commit') loadHistory();
      }
    } finally {
      setBusy(false);
    }
  }

  function downloadReport(reportType: string, format: 'XLSX' | 'CSV') {
    const qs = new URLSearchParams({ reportType, format, period });
    if (areaId && areaId !== 'ALL') qs.set('areaId', areaId);
    window.location.href = `/api/reports/export?${qs.toString()}`;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-900">
          Reports, Excel/CSV Export & Authorized Data Import
        </h1>
        <p className="text-xs text-slate-500">
          All exports enforce server-side Area/Branch isolation and compliance contact masking
        </p>
      </div>

      {/* Export Center */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-mandiri-blue" />
            Management & Operational Report Exports
          </CardTitle>
          <CardDescription>
            Scoped to selected period ({period}) and your authorized Region/Area/Branch access
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {REPORT_TYPES.map((rep) => (
            <div
              key={rep.code}
              className="rounded-lg border border-slate-200 p-3 flex items-center justify-between gap-3"
            >
              <div>
                <div className="text-xs font-semibold text-slate-900">{rep.label}</div>
                <Badge tone={rep.group === 'Acquisition' ? 'blue' : 'emerald'} className="mt-1">
                  {rep.group}
                </Badge>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button size="sm" variant="outline" onClick={() => downloadReport(rep.code, 'CSV')}>
                  <Download className="h-3.5 w-3.5 mr-1" /> CSV
                </Button>
                <Button size="sm" onClick={() => downloadReport(rep.code, 'XLSX')}>
                  <Download className="h-3.5 w-3.5 mr-1" /> XLSX
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Excel/CSV Import Wizard */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-mandiri-navy" />
            Batch Lead Import (Excel .xlsx / CSV)
          </CardTitle>
          <CardDescription>
            Preview, map columns, validate duplicates & area scope, then commit transactionally
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <input
              type="file"
              accept=".xlsx,.csv"
              onChange={(e) => handleFileSelect(e.target.files?.[0] ?? null)}
              className="text-xs text-slate-600 file:mr-3 file:rounded-md file:border file:border-slate-200 file:bg-slate-50 file:px-3 file:py-1.5 file:text-xs file:font-medium"
            />
            {selectedFile && (
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" disabled={busy} onClick={() => runImport('preview')}>
                  Validate & Preview
                </Button>
                <Button size="sm" disabled={busy} onClick={() => runImport('commit')}>
                  Commit Valid Rows
                </Button>
              </div>
            )}
          </div>

          {headers.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              {Object.entries(mapping).map(([field, col]) => (
                <div key={field}>
                  <label className="text-[11px] font-medium text-slate-600">{field}</label>
                  <select
                    value={col}
                    onChange={(e) => setMapping({ ...mapping, [field]: e.target.value })}
                    className="mt-0.5 w-full h-8 rounded border border-slate-200 bg-white px-2 text-xs"
                  >
                    <option value="">-- unmapped --</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}

          {previewResult && (
            <div className="rounded-lg border border-slate-200 p-4 space-y-2 bg-white">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge tone={previewResult.committed ? 'emerald' : 'blue'}>
                  {previewResult.committed ? `Committed (${previewResult.batchCode})` : 'Dry-Run Validation'}
                </Badge>
                <span>Total: {previewResult.summary.totalRows}</span>
                <span className="text-emerald-700 font-semibold">New: {previewResult.summary.newCount}</span>
                <span className="text-amber-700 font-semibold">Duplicates: {previewResult.summary.duplicateCount}</span>
                <span className="text-red-700 font-semibold">Invalid: {previewResult.summary.invalidCount}</span>
              </div>
              {previewResult.errors.length > 0 && (
                <div className="max-h-40 overflow-y-auto text-[11px] text-red-700 space-y-1 pt-2 border-t border-slate-100">
                  {previewResult.errors.slice(0, 20).map((err, i) => (
                    <div key={i}>
                      Row {err.rowNumber} ({err.cif || 'N/A'}): {err.errorMessage}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Import History */}
      <Card>
        <CardHeader>
          <CardTitle>Import Batch History</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-3">Batch Code</th>
                <th className="py-2 pr-3">File Name</th>
                <th className="py-2 pr-3">Uploaded By</th>
                <th className="py-2 pr-3 text-right">Total</th>
                <th className="py-2 pr-3 text-right">New</th>
                <th className="py-2 pr-3 text-right">Rejected</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.map((b) => (
                <tr key={b.id}>
                  <td className="py-2 pr-3 font-medium">{b.batch_code}</td>
                  <td className="py-2 pr-3">{b.file_name}</td>
                  <td className="py-2 pr-3">{b.uploaded_by_name}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{b.total_rows}</td>
                  <td className="py-2 pr-3 text-right tabular-nums text-emerald-700 font-medium">{b.new_count}</td>
                  <td className="py-2 pr-3 text-right tabular-nums text-red-600">{b.rejected_count}</td>
                  <td className="py-2 pr-3">
                    <Badge tone={b.status === 'COMPLETED' ? 'emerald' : b.status === 'PARTIAL' ? 'amber' : 'red'}>
                      {b.status}
                    </Badge>
                  </td>
                  <td className="py-2">{formatDateID(b.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
