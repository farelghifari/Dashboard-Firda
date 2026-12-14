'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCopy, Inbox, Plus, Search } from 'lucide-react';
import { useControlTower } from '@/components/dashboard/control-tower-provider';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatDateID, formatIDR, formatNumber, formatPercent } from '@/lib/utils';

interface IncomingRow {
  id: string;
  incoming_code: string;
  incoming_date: string;
  area_id: string;
  area_name: string;
  branch_name: string | null;
  stream_name: string;
  cif: string | null;
  customer_name: string;
  loan_id: string | null;
  channel: string;
  credit_card_type: string;
  proposed_limit: number;
  approved_limit: number | null;
  incoming_status: string;
  ho_report_date: string | null;
  approval_date: string | null;
  pic_name: string | null;
  notes: string | null;
}

interface IncomingResponse {
  kpis: {
    todayIncoming: number;
    mtdIncoming: number;
    onProcessCount: number;
    approvedHoCount: number;
    rejectedHoCount: number;
    approvalRate: number;
    totalProposedLimit: number;
  };
  areaBreakdown: {
    areaId: string;
    areaCode: string;
    areaName: string;
    todayCount: number;
    mtdCount: number;
    onProcessCount: number;
    approvedHoCount: number;
    rejectedHoCount: number;
  }[];
  items: IncomingRow[];
}

const CHANNEL_LABELS: Record<string, string> = {
  VIP: 'VIP (1/2/3/4/6)',
  CAKRA: 'CAKRA',
  WL_LIVIN: 'WL LIVIN',
  MKK: 'MKK',
  SIAGA: 'SIAGA',
};

export default function IncomingPage() {
  const { user, reference, period, areaId } = useControlTower();
  const [data, setData] = useState<IncomingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [channelFilter, setChannelFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);

  // Submit Daily Incoming modal
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    incomingDate: '2026-12-14',
    areaId: user.areaId ?? reference.areas[0]?.id ?? '',
    branchId: user.branchId ?? '',
    streamId: reference.streams[0]?.id ?? '',
    cif: '',
    customerName: '',
    loanId: '',
    channel: 'VIP',
    cardProductId: reference.products[0]?.id ?? '',
    proposedLimit: '25000000',
    notes: '',
  });

  // H+1 HO Reconciliation modal
  const [reconcileRow, setReconcileRow] = useState<IncomingRow | null>(null);
  const [recForm, setRecForm] = useState({
    incomingStatus: 'APPROVED_HO',
    loanId: '',
    hoReportDate: '2026-12-14',
    approvedLimit: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ period });
      if (areaId && areaId !== 'ALL') qs.set('areaId', areaId);
      if (channelFilter !== 'ALL') qs.set('channel', channelFilter);
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());
      const res = await fetch(`/api/incoming?${qs.toString()}`);
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [period, areaId, channelFilter, statusFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleSubmitIncoming(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/incoming', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          branchId: form.branchId || null,
          proposedLimit: Number(form.proposedLimit || 15000000),
        }),
      });
      if (res.ok) {
        setShowAdd(false);
        setForm((p) => ({ ...p, cif: '', customerName: '', loanId: '', notes: '' }));
        loadData();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleReconcile(e: React.FormEvent) {
    e.preventDefault();
    if (!reconcileRow) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/incoming/${reconcileRow.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          incomingStatus: recForm.incomingStatus,
          loanId: recForm.loanId || null,
          hoReportDate: recForm.hoReportDate,
          approvedLimit: recForm.approvedLimit ? Number(recForm.approvedLimit) : null,
          notes: recForm.notes || null,
        }),
      });
      if (res.ok) {
        setReconcileRow(null);
        loadData();
      }
    } finally {
      setSaving(false);
    }
  }

  function copyWhatsAppRecap() {
    if (!data) return;
    const lines = [
      `*REKAP INCOMING HARIAN KARTU KREDIT — REGION VII / JAWA 2*`,
      `Tanggal: 14 Des 2026 | Total Hari Ini: ${data.kpis.todayIncoming} | MTD: ${data.kpis.mtdIncoming}`,
      ``,
      ...data.areaBreakdown.map(
        (a) =>
          `• ${a.areaName}: Today ${a.todayCount} | MTD ${a.mtdCount} | On Process ${a.onProcessCount} | Approved (H+1) ${a.approvedHoCount}`
      ),
    ];
    navigator.clipboard.writeText(lines.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  const k = data?.kpis;
  const filteredBranches = reference.branches.filter(
    (b) => !form.areaId || b.area_id === form.areaId
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Daily Incoming Applications (Real-Time)
          </h1>
          <p className="text-xs text-slate-500">
            Replaces manual Area-to-Region WhatsApp reporting · Reconciled with Kantor Pusat H+1 Approval Report
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={copyWhatsAppRecap}>
            <ClipboardCopy className="h-4 w-4 mr-1" />
            {copied ? 'Copied Recap!' : 'Copy WA Recap'}
          </Button>
          <Button size="sm" onClick={() => setShowAdd(true)}>
            <Plus className="h-4 w-4 mr-1" />
            Submit Incoming
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      {k && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <KpiCard
            label="Today's Incoming (14 Dec)"
            value={formatNumber(k.todayIncoming)}
            subtext="Real-time Area submissions"
            tone="blue"
            icon={<Inbox className="h-4 w-4" />}
          />
          <KpiCard
            label="MTD Incoming"
            value={formatNumber(k.mtdIncoming)}
            subtext={formatIDR(k.totalProposedLimit, true) + ' proposed'}
            tone="blue"
          />
          <KpiCard
            label="On Process (LOS PEGA)"
            value={formatNumber(k.onProcessCount)}
            subtext="Awaiting H+1 HO Report"
            tone="amber"
            onClick={() => setStatusFilter('ON_PROCESS')}
          />
          <KpiCard
            label="Approved (H+1 HO Report)"
            value={formatNumber(k.approvedHoCount)}
            subtext="Confirmed by Kantor Pusat"
            tone="emerald"
            onClick={() => setStatusFilter('APPROVED_HO')}
          />
          <KpiCard
            label="Rejected (H+1 HO)"
            value={formatNumber(k.rejectedHoCount)}
            subtext="Declined applications"
            tone="red"
            onClick={() => setStatusFilter('REJECTED_HO')}
          />
          <KpiCard
            label="HO Approval Rate"
            value={formatPercent(k.approvalRate)}
            subtext="Approved / Decided"
            tone="emerald"
          />
        </div>
      )}

      {/* 8-Area Daily Incoming Matrix */}
      {data && (
        <Card>
          <CardHeader>
            <CardTitle>Region VII Area Incoming Recap (All 8 Areas)</CardTitle>
            <CardDescription>
              Live daily & MTD incoming counts vs H+1 Kantor Pusat approval outcomes
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Area</th>
                  <th className="py-2 pr-4 text-right">Today (14 Dec)</th>
                  <th className="py-2 pr-4 text-right">MTD Incoming</th>
                  <th className="py-2 pr-4 text-right">On Process (PEGA)</th>
                  <th className="py-2 pr-4 text-right">Approved (H+1 HO)</th>
                  <th className="py-2 text-right">Rejected (H+1 HO)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {data.areaBreakdown.map((a) => (
                  <tr key={a.areaId} className="hover:bg-slate-50">
                    <td className="py-2 pr-4 font-semibold text-slate-800">{a.areaName}</td>
                    <td className="py-2 pr-4 text-right font-bold text-mandiri-navy">{a.todayCount}</td>
                    <td className="py-2 pr-4 text-right">{a.mtdCount}</td>
                    <td className="py-2 pr-4 text-right text-amber-700 font-medium">{a.onProcessCount}</td>
                    <td className="py-2 pr-4 text-right text-emerald-700 font-semibold">{a.approvedHoCount}</td>
                    <td className="py-2 text-right text-red-600">{a.rejectedHoCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Filter Bar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search customer, CIF, or LOAN ID (LOS PEGA)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs"
          >
            <option value="ALL">All Channels</option>
            <option value="VIP">VIP (1/2/3/4/6)</option>
            <option value="CAKRA">CAKRA</option>
            <option value="WL_LIVIN">WL LIVIN</option>
            <option value="MKK">MKK</option>
            <option value="SIAGA">SIAGA</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs"
          >
            <option value="ALL">All Statuses</option>
            <option value="ON_PROCESS">On Process (PEGA)</option>
            <option value="SUBMITTED_TO_PEGA">Submitted to PEGA</option>
            <option value="APPROVED_HO">Approved (H+1 HO)</option>
            <option value="REJECTED_HO">Rejected (H+1 HO)</option>
          </select>
        </div>
      </Card>

      {/* Incoming List Table */}
      <Card>
        <CardContent className="pt-5 overflow-x-auto">
          {loading && !data ? (
            <div className="h-48 bg-slate-200 rounded animate-pulse" />
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Incoming Date</th>
                  <th className="py-2 pr-3">Customer / CIF</th>
                  <th className="py-2 pr-3">LOAN ID (LOS PEGA)</th>
                  <th className="py-2 pr-3">Area / Channel</th>
                  <th className="py-2 pr-3">Card / Limit</th>
                  <th className="py-2 pr-3">Status (H+1 HO)</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.items ?? []).map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <div className="font-medium text-slate-800">{formatDateID(row.incoming_date)}</div>
                      <div className="text-[10px] text-slate-400">{row.incoming_code}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-slate-900">{row.customer_name}</div>
                      <div className="text-[11px] text-slate-400">
                        {row.cif ?? 'New CIF'} · PIC: {row.pic_name ?? '—'}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3">
                      {row.loan_id ? (
                        <span className="inline-flex rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-mandiri-navy border border-slate-200">
                          {row.loan_id}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-800">{row.area_name}</div>
                      <Badge tone="blue" className="mt-0.5">
                        {CHANNEL_LABELS[row.channel] ?? row.channel}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">
                      <div className="font-medium">{row.credit_card_type}</div>
                      <div className="text-[11px] text-slate-500">{formatIDR(row.proposed_limit)}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge
                        tone={
                          row.incoming_status === 'APPROVED_HO'
                            ? 'emerald'
                            : row.incoming_status === 'REJECTED_HO'
                            ? 'red'
                            : 'amber'
                        }
                      >
                        {row.incoming_status.replace(/_/g, ' ')}
                      </Badge>
                      {row.ho_report_date && (
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          HO Report: {formatDateID(row.ho_report_date)}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        onClick={() => {
                          setReconcileRow(row);
                          setRecForm({
                            incomingStatus:
                              row.incoming_status === 'APPROVED_HO' ? 'APPROVED_HO' : 'APPROVED_HO',
                            loanId: row.loan_id ?? '',
                            hoReportDate: '2026-12-14',
                            approvedLimit: String(row.proposed_limit),
                            notes: '',
                          });
                        }}
                      >
                        <CheckCircle2 className="h-3 w-3 mr-1" />
                        H+1 Update
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Submit Daily Incoming Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <Card className="w-full max-w-lg shadow-panel">
            <CardHeader>
              <CardTitle>Submit Real-Time Daily Incoming</CardTitle>
              <CardDescription>
                Records incoming application directly to Region VII Control Tower (replaces WhatsApp manual report)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmitIncoming} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    type="date"
                    value={form.incomingDate}
                    onChange={(e) => setForm({ ...form, incomingDate: e.target.value })}
                    required
                  />
                  <select
                    value={form.channel}
                    onChange={(e) => setForm({ ...form, channel: e.target.value })}
                    className="h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                  >
                    <option value="VIP">VIP (1/2/3/4/6)</option>
                    <option value="CAKRA">CAKRA</option>
                    <option value="WL_LIVIN">WL LIVIN</option>
                    <option value="MKK">MKK</option>
                    <option value="SIAGA">SIAGA</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    placeholder="Customer Full Name"
                    value={form.customerName}
                    onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                    required
                  />
                  <Input
                    placeholder="CIF (optional)"
                    value={form.cif}
                    onChange={(e) => setForm({ ...form, cif: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={form.areaId}
                    disabled={user.roleCode !== 'SUPER_ADMIN'}
                    onChange={(e) => setForm({ ...form, areaId: e.target.value, branchId: '' })}
                    className="h-9 rounded-md border border-slate-200 px-2.5 text-xs disabled:bg-slate-100"
                  >
                    {reference.areas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={form.branchId}
                    onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                    className="h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                  >
                    <option value="">Area Pool / Select Branch</option>
                    {filteredBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={form.streamId}
                    onChange={(e) => setForm({ ...form, streamId: e.target.value })}
                    className="h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                  >
                    {reference.streams.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.short_label}
                      </option>
                    ))}
                  </select>
                  <Input
                    placeholder="LOAN ID (LOS PEGA) — auto if blank"
                    value={form.loanId}
                    onChange={(e) => setForm({ ...form, loanId: e.target.value })}
                    className="font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={form.cardProductId}
                    onChange={(e) => setForm({ ...form, cardProductId: e.target.value })}
                    className="h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                  >
                    {reference.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <Input
                    type="number"
                    placeholder="Proposed Limit (IDR)"
                    value={form.proposedLimit}
                    onChange={(e) => setForm({ ...form, proposedLimit: e.target.value })}
                    required
                  />
                </div>
                <Input
                  placeholder="Notes / PIC remarks"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setShowAdd(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? 'Submitting...' : 'Submit Incoming'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* H+1 Head Office Approval Reconciliation Modal */}
      {reconcileRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <Card className="w-full max-w-md shadow-panel">
            <CardHeader>
              <CardTitle>Kantor Pusat H+1 Approval Reconciliation</CardTitle>
              <CardDescription>
                {reconcileRow.customer_name} · {reconcileRow.area_name}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleReconcile} className="space-y-3">
                <div>
                  <label className="text-[11px] font-medium text-slate-600">HO Report Outcome</label>
                  <select
                    value={recForm.incomingStatus}
                    onChange={(e) => setRecForm({ ...recForm, incomingStatus: e.target.value })}
                    className="mt-1 w-full h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                  >
                    <option value="APPROVED_HO">Approved by Kantor Pusat (H+1)</option>
                    <option value="REJECTED_HO">Rejected by Kantor Pusat (H+1)</option>
                    <option value="ON_PROCESS">Still On Process (LOS PEGA)</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600">HO Report Date (H+1)</label>
                    <Input
                      type="date"
                      value={recForm.hoReportDate}
                      onChange={(e) => setRecForm({ ...recForm, hoReportDate: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600">Approved Limit (IDR)</label>
                    <Input
                      type="number"
                      value={recForm.approvedLimit}
                      onChange={(e) => setRecForm({ ...recForm, approvedLimit: e.target.value })}
                    />
                  </div>
                </div>
                <Input
                  placeholder="LOAN ID (LOS PEGA)"
                  value={recForm.loanId}
                  onChange={(e) => setRecForm({ ...recForm, loanId: e.target.value })}
                  className="font-mono"
                />
                <Input
                  placeholder="H+1 reconciliation remarks"
                  value={recForm.notes}
                  onChange={(e) => setRecForm({ ...recForm, notes: e.target.value })}
                />
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setReconcileRow(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? 'Updating...' : 'Save H+1 Result'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
