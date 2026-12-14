'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import { PhoneCall, Plus, Search, UserCheck } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useControlTower } from '@/components/dashboard/control-tower-provider';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { PipelineStatusBadge } from '@/components/dashboard/status-badge';
import { DataTable } from '@/components/tables/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatDateID, formatIDR, formatNumber, formatPercent } from '@/lib/utils';

interface LeadRow {
  id: string;
  lead_code: string;
  customer_id: string;
  cif: string;
  customer_name: string;
  phoneMasked: string;
  stream_name: string;
  area_name: string;
  branch_name: string | null;
  pic_name: string | null;
  lead_received_date: string;
  follow_up_status: string;
  pipeline_status: string;
  pipeline_label: string;
  credit_card_type: string | null;
  proposed_limit: number | null;
  loan_id: string | null;
  next_action: string | null;
  aging_days: number;
}

interface AcquisitionResponse {
  analytics: {
    kpis: {
      uniqueCustomers: number;
      totalLeads: number;
      carryOverUnfollowedLeads: number;
      accumulatedLeadPool: number;
      totalApplications: number;
      newLeadsThisMonth: number;
      leadsNotAssigned: number;
      leadsNotFollowedUp: number;
      leadsAlreadyContacted: number;
      interestedLeads: number;
      appsInProgress: number;
      appsSubmitted: number;
      approvedApps: number;
      rejectedApps: number;
      pendingApps: number;
      totalAcquisitions: number;
      conversionRate: number;
      approvalRate: number;
      rejectionRate: number;
      followUpCompletionRate: number;
      remainingLeadsToFollowUp: number;
    };
    byStream: { streamId: string; name: string; leads: number; approved: number; conversionRate: number }[];
    byArea: { areaId: string; name: string; leads: number; approved: number; targetApproved: number; conversionRate: number }[];
    leadAging: { bucket: string; count: number }[];
    pipelineDistribution: { code: string; label: string; count: number }[];
    monthlyTrend: { period: string; label: string; leads: number; carryOver: number; totalPool: number; submitted: number; approved: number }[];
  };
  leads: { total: number; page: number; pageSize: number; items: LeadRow[] };
}

export default function AcquisitionPage() {
  const searchParams = useSearchParams();
  const { user, reference, period, areaId } = useControlTower();

  const [branchId, setBranchId] = useState('ALL');
  const [streamId, setStreamId] = useState(searchParams.get('streamId') ?? 'ALL');
  const [pipelineStatus, setPipelineStatus] = useState(searchParams.get('pipelineStatus') ?? 'ALL');
  const [followUpStatus, setFollowUpStatus] = useState(searchParams.get('followUpStatus') ?? 'ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<AcquisitionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [activeFollowUpLead, setActiveFollowUpLead] = useState<LeadRow | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Create Lead form state
  const [newLead, setNewLead] = useState({
    cif: '',
    fullName: '',
    phone: '',
    email: '',
    streamId: reference.streams[0]?.id ?? '',
    areaId: user.areaId ?? reference.areas[0]?.id ?? '',
    branchId: user.branchId ?? '',
    cardProductId: reference.products[0]?.id ?? '',
    proposedLimit: '25000000',
    notes: '',
  });

  // Follow-up form state
  const [fuForm, setFuForm] = useState({
    channel: 'VIP',
    outcome: 'INTERESTED',
    newPipelineStatus: 'INTERESTED',
    loanId: '',
    notes: '',
    nextAction: '',
    nextFollowUpDate: '2026-12-16',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ period, page: String(page), pageSize: '15' });
      if (areaId && areaId !== 'ALL') qs.set('areaId', areaId);
      if (branchId !== 'ALL') qs.set('branchId', branchId);
      if (streamId !== 'ALL') qs.set('streamId', streamId);
      if (pipelineStatus !== 'ALL') qs.set('pipelineStatus', pipelineStatus);
      if (followUpStatus !== 'ALL') qs.set('followUpStatus', followUpStatus);
      if (search.trim()) qs.set('search', search.trim());

      const res = await fetch(`/api/acquisition?${qs.toString()}`);
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [period, areaId, branchId, streamId, pipelineStatus, followUpStatus, search, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateLead(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/acquisition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...newLead,
          branchId: newLead.branchId || null,
          proposedLimit: Number(newLead.proposedLimit || 15000000),
        }),
      });
      if (res.ok) {
        setShowCreateModal(false);
        setNewLead((p) => ({ ...p, cif: '', fullName: '', phone: '', email: '', notes: '' }));
        loadData();
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!activeFollowUpLead) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/acquisition/${activeFollowUpLead.id}/followup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fuForm),
      });
      if (res.ok) {
        setActiveFollowUpLead(null);
        loadData();
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBulkComplete() {
    if (selectedIds.length === 0) return;
    await fetch('/api/acquisition/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        leadIds: selectedIds,
        action: 'UPDATE_FOLLOWUP_STATUS',
        followUpStatus: 'IN_PROGRESS',
        nextAction: 'Bulk follow-up scheduled by Coordinator',
      }),
    });
    setSelectedIds([]);
    loadData();
  }

  const columns: ColumnDef<LeadRow, unknown>[] = useMemo(
    () => [
      {
        id: 'select',
        header: () => (
          <input
            type="checkbox"
            checked={
              (data?.leads.items.length ?? 0) > 0 &&
              selectedIds.length === (data?.leads.items.length ?? 0)
            }
            onChange={(e) =>
              setSelectedIds(e.target.checked ? (data?.leads.items.map((i) => i.id) ?? []) : [])
            }
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            checked={selectedIds.includes(row.original.id)}
            onChange={(e) => {
              const id = row.original.id;
              setSelectedIds((prev) =>
                e.target.checked ? [...prev, id] : prev.filter((x) => x !== id)
              );
            }}
          />
        ),
      },
      {
        accessorKey: 'lead_code',
        header: 'Lead / CIF',
        cell: ({ row }) => (
          <div>
            <Link
              href={`/customers/${row.original.customer_id}`}
              className="font-semibold text-mandiri-navy hover:underline"
            >
              {row.original.customer_name}
            </Link>
            <div className="text-[11px] text-slate-400">
              {row.original.cif} · {row.original.lead_code}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'stream_name',
        header: 'Stream',
        cell: ({ row }) => <Badge tone="blue">{row.original.stream_name}</Badge>,
      },
      {
        accessorKey: 'area_name',
        header: 'Area / Branch',
        cell: ({ row }) => (
          <div>
            <div className="font-medium text-slate-800">{row.original.area_name}</div>
            <div className="text-[11px] text-slate-400">{row.original.branch_name ?? 'Area Pool'}</div>
          </div>
        ),
      },
      {
        accessorKey: 'pipeline_status',
        header: 'Pipeline Stage',
        cell: ({ row }) => (
          <PipelineStatusBadge
            status={row.original.pipeline_status}
            label={row.original.pipeline_label}
          />
        ),
      },
      {
        accessorKey: 'follow_up_status',
        header: 'Follow-up',
        cell: ({ row }) => (
          <div>
            <Badge
              tone={
                row.original.follow_up_status === 'NOT_STARTED'
                  ? row.original.aging_days > 7
                    ? 'red'
                    : 'amber'
                  : 'emerald'
              }
            >
              {row.original.follow_up_status.replace(/_/g, ' ')}
            </Badge>
            <div className="text-[10px] text-slate-400 mt-0.5">
              Age: {row.original.aging_days}d · {formatDateID(row.original.lead_received_date)}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'loan_id',
        header: 'LOAN ID (LOS PEGA)',
        cell: ({ row }) => {
          const isAppActive = [
            'APPLICATION_IN_PROGRESS',
            'APPLICATION_SUBMITTED',
            'UNDER_REVIEW',
            'APPROVED',
            'REJECTED',
          ].includes(row.original.pipeline_status);
          return isAppActive && row.original.loan_id ? (
            <span className="inline-flex items-center rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-mandiri-navy border border-slate-200">
              {row.original.loan_id}
            </span>
          ) : (
            <span className="text-slate-400">—</span>
          );
        },
      },
      {
        accessorKey: 'proposed_limit',
        header: 'Card / Limit',
        cell: ({ row }) => (
          <div className="tabular-nums">
            <div className="font-medium text-slate-800">{row.original.credit_card_type ?? '—'}</div>
            <div className="text-[11px] text-slate-500">{formatIDR(row.original.proposed_limit)}</div>
          </div>
        ),
      },
      {
        id: 'actions',
        header: 'Action',
        cell: ({ row }) => (
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px]"
            onClick={() => {
              setActiveFollowUpLead(row.original);
              setFuForm((f) => ({
                ...f,
                loanId: row.original.loan_id ?? '',
                newPipelineStatus:
                  row.original.pipeline_status === 'NEW_LEAD'
                    ? 'CONTACTED'
                    : row.original.pipeline_status,
              }));
            }}
          >
            <PhoneCall className="h-3 w-3 mr-1" />
            Update
          </Button>
        ),
      },
    ],
    [data?.leads.items, selectedIds]
  );

  const k = data?.analytics.kpis;
  const filteredBranches = reference.branches.filter(
    (b) => areaId === 'ALL' || b.area_id === areaId
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Module A — Credit Card Acquisition Control
          </h1>
          <p className="text-xs text-slate-500">
            6 Acquisition Streams · 12-Stage Pipeline · Unique Customers vs Lead Records vs Applications
          </p>
        </div>
        <div className="flex items-center gap-2">
          {selectedIds.length > 0 && (
            <Button variant="outline" size="sm" onClick={handleBulkComplete}>
              <UserCheck className="h-4 w-4 mr-1" />
              Mark {selectedIds.length} In-Progress
            </Button>
          )}
          <Button size="sm" onClick={() => setShowCreateModal(true)}>
            <Plus className="h-4 w-4 mr-1" />
            New Lead
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      {k && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <KpiCard
            label="Accumulated Lead Pool"
            value={formatNumber(k.accumulatedLeadPool)}
            subtext={`New: ${formatNumber(k.totalLeads)} + Carry-over: ${formatNumber(k.carryOverUnfollowedLeads)}`}
            tone="blue"
            onClick={() => setPipelineStatus('ALL')}
          />
          <KpiCard
            label="Not Followed Up"
            value={formatNumber(k.leadsNotFollowedUp)}
            subtext={`${formatNumber(k.leadsNotAssigned)} unassigned`}
            tone={k.leadsNotFollowedUp > 10 ? 'red' : 'amber'}
            onClick={() => setFollowUpStatus('NOT_STARTED')}
          />
          <KpiCard
            label="Contacted / Interested"
            value={`${formatNumber(k.leadsAlreadyContacted)} / ${formatNumber(k.interestedLeads)}`}
            subtext={`FU Completion ${formatPercent(k.followUpCompletionRate)}`}
            tone="blue"
            onClick={() => setPipelineStatus('INTERESTED')}
          />
          <KpiCard
            label="Apps Submitted / Pending"
            value={`${formatNumber(k.appsSubmitted)} / ${formatNumber(k.pendingApps)}`}
            subtext={`${formatNumber(k.appsInProgress)} in progress`}
            tone="amber"
            onClick={() => setPipelineStatus('APPLICATION_SUBMITTED')}
          />
          <KpiCard
            label="Approved Acquisitions"
            value={formatNumber(k.approvedApps)}
            subtext={`Approval Rate ${formatPercent(k.approvalRate)}`}
            tone="emerald"
            onClick={() => setPipelineStatus('APPROVED')}
          />
          <KpiCard
            label="Lead Conversion Rate"
            value={formatPercent(k.conversionRate)}
            subtext={`Rejected: ${formatNumber(k.rejectedApps)} (${formatPercent(k.rejectionRate)})`}
            tone="default"
          />
        </div>
      )}

      {/* Monthly Data Leads Breakdown (Jan - Dec) with Carry-Over Accumulation */}
      {data && (
        <Card>
          <CardHeader>
            <CardTitle>Data Leads Monthly Breakdown (Januari – Desember 2026)</CardTitle>
            <CardDescription>
              New monthly leads stacked with accumulated unfollowed-up leads carried over from prior months
            </CardDescription>
          </CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.analytics.monthlyTrend}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="leads" name="New Leads" stackId="pool" fill="#00529C" />
                <Bar dataKey="carryOver" name="Carry-Over Unfollowed-up" stackId="pool" fill="#D97706" radius={[3, 3, 0, 0]} />
                <Bar dataKey="approved" name="Approved" fill="#059669" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Interactive Analytics Charts */}
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Leads & Approvals by Stream</CardTitle>
              <CardDescription>Click a bar to filter table by stream</CardDescription>
            </CardHeader>
            <CardContent className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.analytics.byStream}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-15} textAnchor="end" height={45} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar
                    dataKey="leads"
                    name="Leads"
                    fill="#94a3b8"
                    radius={[3, 3, 0, 0]}
                    className="cursor-pointer"
                    onClick={(e) => {
                      const id = (e as unknown as { streamId?: string })?.streamId;
                      if (id) setStreamId(id);
                    }}
                  />
                  <Bar dataKey="approved" name="Approved" fill="#003D79" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Lead Aging (Open Pipeline)</CardTitle>
              <CardDescription>Days elapsed since lead receipt</CardDescription>
            </CardHeader>
            <CardContent className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.analytics.leadAging}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Open Leads" fill="#D97706" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Area Target vs Actual Approved</CardTitle>
              <CardDescription>Acquisition target attainment</CardDescription>
            </CardHeader>
            <CardContent className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.analytics.byArea}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-15} textAnchor="end" height={45} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="targetApproved" name="Target" fill="#cbd5e1" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="approved" name="Actual Approved" fill="#059669" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filter Bar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search customer, CIF, lead, or LOAN ID..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-9"
            />
          </div>
          <select
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs"
          >
            <option value="ALL">All Branches</option>
            {filteredBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <select
            value={streamId}
            onChange={(e) => {
              setStreamId(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs"
          >
            <option value="ALL">All Acquisition Streams</option>
            {reference.streams.map((s) => (
              <option key={s.id} value={s.id}>
                {s.short_label}
              </option>
            ))}
          </select>
          <select
            value={pipelineStatus}
            onChange={(e) => {
              setPipelineStatus(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs"
          >
            <option value="ALL">All Pipeline Stages</option>
            {reference.pipelineStatuses.map((ps) => (
              <option key={ps.code} value={ps.code}>
                {ps.label}
              </option>
            ))}
          </select>
          <select
            value={followUpStatus}
            onChange={(e) => {
              setFollowUpStatus(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs"
          >
            <option value="ALL">All Follow-up Statuses</option>
            <option value="NOT_STARTED">Not Started</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="COMPLETED">Completed</option>
            <option value="UNREACHABLE">Unreachable</option>
          </select>
        </div>
      </Card>

      {/* Lead Records Table */}
      <div className="space-y-3">
        {loading && !data ? (
          <div className="h-64 bg-slate-200 rounded-xl animate-pulse" />
        ) : (
          <>
            <DataTable columns={columns} data={data?.leads.items ?? []} />
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                Showing {(data?.leads.items.length ?? 0)} of {formatNumber(data?.leads.total ?? 0)} leads
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <span>Page {page}</span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!data || page * data.leads.pageSize >= data.leads.total}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Create Lead Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <Card className="w-full max-w-lg shadow-panel">
            <CardHeader>
              <CardTitle>Add New Acquisition Lead</CardTitle>
              <CardDescription>Automatically links to unified customer CIF if already registered</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateLead} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    placeholder="Customer CIF (e.g. CIF0007990001)"
                    value={newLead.cif}
                    onChange={(e) => setNewLead({ ...newLead, cif: e.target.value })}
                    required
                  />
                  <Input
                    placeholder="Customer Full Name"
                    value={newLead.fullName}
                    onChange={(e) => setNewLead({ ...newLead, fullName: e.target.value })}
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    placeholder="Phone (e.g. 081234567890)"
                    value={newLead.phone}
                    onChange={(e) => setNewLead({ ...newLead, phone: e.target.value })}
                  />
                  <Input
                    placeholder="Email"
                    type="email"
                    value={newLead.email}
                    onChange={(e) => setNewLead({ ...newLead, email: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={newLead.streamId}
                    onChange={(e) => setNewLead({ ...newLead, streamId: e.target.value })}
                    className="h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                  >
                    {reference.streams.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.short_label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newLead.areaId}
                    disabled={user.roleCode !== 'SUPER_ADMIN'}
                    onChange={(e) => setNewLead({ ...newLead, areaId: e.target.value })}
                    className="h-9 rounded-md border border-slate-200 px-2.5 text-xs disabled:bg-slate-100"
                  >
                    {reference.areas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={newLead.cardProductId}
                    onChange={(e) => setNewLead({ ...newLead, cardProductId: e.target.value })}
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
                    value={newLead.proposedLimit}
                    onChange={(e) => setNewLead({ ...newLead, proposedLimit: e.target.value })}
                  />
                </div>
                <Input
                  placeholder="Initial notes / context"
                  value={newLead.notes}
                  onChange={(e) => setNewLead({ ...newLead, notes: e.target.value })}
                />
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setShowCreateModal(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={submitting}>
                    {submitting ? 'Saving...' : 'Create Lead'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Log Follow-up & Pipeline Update Modal */}
      {activeFollowUpLead && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <Card className="w-full max-w-md shadow-panel">
            <CardHeader>
              <CardTitle>Update Follow-up & Pipeline</CardTitle>
              <CardDescription>
                {activeFollowUpLead.customer_name} ({activeFollowUpLead.lead_code})
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleLogFollowUp} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600">Channel</label>
                    <select
                      value={fuForm.channel}
                      onChange={(e) => setFuForm({ ...fuForm, channel: e.target.value })}
                      className="mt-1 w-full h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                    >
                      <option value="VIP">VIP (1/2/3/4/6)</option>
                      <option value="CAKRA">CAKRA</option>
                      <option value="WL_LIVIN">WL LIVIN</option>
                      <option value="MKK">MKK</option>
                      <option value="SIAGA">SIAGA</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600">Outcome</label>
                    <select
                      value={fuForm.outcome}
                      onChange={(e) => setFuForm({ ...fuForm, outcome: e.target.value })}
                      className="mt-1 w-full h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                    >
                      <option value="INTERESTED">Interested</option>
                      <option value="DOCS_COLLECTED">Docs Collected</option>
                      <option value="SUBMITTED">Submitted</option>
                      <option value="CALLBACK_REQUESTED">Callback Requested</option>
                      <option value="NO_ANSWER">No Answer</option>
                      <option value="NOT_INTERESTED">Not Interested</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600">
                    New Pipeline Status (setting APPROVED auto-creates Card in Transaction Monitoring)
                  </label>
                  <select
                    value={fuForm.newPipelineStatus}
                    onChange={(e) => setFuForm({ ...fuForm, newPipelineStatus: e.target.value })}
                    className="mt-1 w-full h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                  >
                    {reference.pipelineStatuses.map((ps) => (
                      <option key={ps.code} value={ps.code}>
                        {ps.label}
                      </option>
                    ))}
                  </select>
                </div>
                {['APPLICATION_IN_PROGRESS', 'APPLICATION_SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED'].includes(
                  fuForm.newPipelineStatus
                ) && (
                  <div>
                    <label className="text-[11px] font-medium text-slate-600">
                      LOAN ID (LOS PEGA) — auto-generated if left blank
                    </label>
                    <Input
                      placeholder="e.g. PEGA-135-202612-00142"
                      value={fuForm.loanId}
                      onChange={(e) => setFuForm({ ...fuForm, loanId: e.target.value })}
                      className="mt-1 font-mono"
                    />
                  </div>
                )}
                <Input
                  placeholder="Next action (e.g. Collect NPWP & slip gaji)"
                  value={fuForm.nextAction}
                  onChange={(e) => setFuForm({ ...fuForm, nextAction: e.target.value })}
                />
                <Input
                  placeholder="Follow-up remarks"
                  value={fuForm.notes}
                  onChange={(e) => setFuForm({ ...fuForm, notes: e.target.value })}
                />
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setActiveFollowUpLead(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={submitting}>
                    {submitting ? 'Updating...' : 'Save Activity'}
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
