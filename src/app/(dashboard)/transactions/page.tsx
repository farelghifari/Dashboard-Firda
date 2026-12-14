'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowRightCircle, Search } from 'lucide-react';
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
import { CardLifecycleBadge } from '@/components/dashboard/status-badge';
import { DataTable } from '@/components/tables/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatDateID, formatIDR, formatNumber, formatPercent } from '@/lib/utils';

interface CardRow {
  id: string;
  card_ref: string;
  masked_card_number: string;
  customer_id: string;
  cif: string;
  customer_name: string;
  area_name: string;
  branch_name: string | null;
  stream_name: string;
  card_type: string;
  credit_limit: number;
  current_lifecycle_status: string;
  approval_date: string;
  activation_date: string | null;
  total_transaction_volume: number;
  total_transaction_amount: number;
  days_since_approval: number;
  days_since_activation_no_tx: number | null;
}

interface TransactionResponse {
  analytics: {
    kpis: {
      totalApprovedCards: number;
      cardsInProduction: number;
      cardsDispatched: number;
      cardsDelivered: number;
      cardsReceived: number;
      activatedCards: number;
      notYetActivatedCards: number;
      cardsWithFirstTransaction: number;
      cardsWithoutTransactions: number;
      activatedWithoutTransactions: number;
      totalTransactionVolume: number;
      totalTransactionAmount: number;
      estimatedRevenue: number;
      averageSpendingPerActiveCard: number;
      activationRate: number;
      firstTransactionRate: number;
      cardUtilizationRate: number;
    };
    lifecycleFunnel: { stage: string; count: number; status: string }[];
    byArea: { areaId: string; name: string; approved: number; activated: number; txAmount: number }[];
    monthlyTrend: { period: string; label: string; txVolume: number; txAmount: number }[];
  };
  cards: { total: number; page: number; pageSize: number; items: CardRow[] };
  transactions: {
    id: string;
    tx_ref: string;
    card_ref: string;
    customer_id: string;
    customer_name: string;
    area_name: string;
    merchant_name: string;
    merchant_category: string;
    tx_channel: string;
    tx_amount: number;
    tx_date: string;
  }[];
}

const LIFECYCLE_STAGES = [
  'APPROVED',
  'IN_PRODUCTION',
  'DISPATCHED',
  'DELIVERED',
  'RECEIVED',
  'ACTIVATED',
  'FIRST_TRANSACTION',
  'ACTIVE_TRANSACTING',
];

export default function TransactionsPage() {
  const searchParams = useSearchParams();
  const { period, areaId } = useControlTower();

  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') ?? 'ALL');
  const [preset, setPreset] = useState(searchParams.get('filter') ?? 'ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<TransactionResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [selectedCard, setSelectedCard] = useState<CardRow | null>(null);
  const [nextStage, setNextStage] = useState('ACTIVATED');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ period, page: String(page), pageSize: '15' });
      if (areaId && areaId !== 'ALL') qs.set('areaId', areaId);
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      if (preset !== 'ALL') qs.set('filter', preset);
      if (search.trim()) qs.set('search', search.trim());
      const res = await fetch(`/api/transactions?${qs.toString()}`);
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [period, areaId, statusFilter, preset, search, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleUpdateLifecycle(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCard) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/transactions/cards/${selectedCard.id}/lifecycle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toStatus: nextStage, remarks }),
      });
      if (res.ok) {
        setSelectedCard(null);
        setRemarks('');
        loadData();
      }
    } finally {
      setSaving(false);
    }
  }

  const columns: ColumnDef<CardRow, unknown>[] = useMemo(
    () => [
      {
        accessorKey: 'card_ref',
        header: 'Card & Customer',
        cell: ({ row }) => (
          <div>
            <Link
              href={`/customers/${row.original.customer_id}`}
              className="font-semibold text-mandiri-navy hover:underline"
            >
              {row.original.customer_name}
            </Link>
            <div className="text-[11px] text-slate-400">
              {row.original.card_ref} · {row.original.masked_card_number}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'card_type',
        header: 'Product / Limit',
        cell: ({ row }) => (
          <div className="tabular-nums">
            <div className="font-medium text-slate-800">{row.original.card_type}</div>
            <div className="text-[11px] text-slate-500">{formatIDR(row.original.credit_limit)}</div>
          </div>
        ),
      },
      {
        accessorKey: 'area_name',
        header: 'Area / Stream',
        cell: ({ row }) => (
          <div>
            <div className="font-medium text-slate-800">{row.original.area_name}</div>
            <div className="text-[11px] text-slate-400">{row.original.stream_name}</div>
          </div>
        ),
      },
      {
        accessorKey: 'current_lifecycle_status',
        header: 'Lifecycle Stage',
        cell: ({ row }) => (
          <div>
            <CardLifecycleBadge status={row.original.current_lifecycle_status} />
            <div className="text-[10px] text-slate-400 mt-0.5">
              Appr: {formatDateID(row.original.approval_date)} ({row.original.days_since_approval}d)
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'total_transaction_amount',
        header: 'Spending & Volume',
        cell: ({ row }) => (
          <div className="tabular-nums">
            <div className="font-semibold text-slate-900">
              {formatIDR(row.original.total_transaction_amount)}
            </div>
            <div className="text-[11px] text-slate-500">
              {row.original.total_transaction_volume} tx
              {row.original.days_since_activation_no_tx !== null && (
                <span className="text-amber-700 font-medium">
                  {' '}
                  · {row.original.days_since_activation_no_tx}d inactive
                </span>
              )}
            </div>
          </div>
        ),
      },
      {
        id: 'actions',
        header: 'Lifecycle',
        cell: ({ row }) => (
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px]"
            onClick={() => {
              setSelectedCard(row.original);
              const idx = LIFECYCLE_STAGES.indexOf(row.original.current_lifecycle_status);
              setNextStage(LIFECYCLE_STAGES[Math.min(idx + 1, LIFECYCLE_STAGES.length - 1)]);
            }}
          >
            <ArrowRightCircle className="h-3 w-3 mr-1" />
            Advance
          </Button>
        ),
      },
    ],
    []
  );

  const k = data?.analytics.kpis;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Module B — Credit Card Transaction Monitoring
          </h1>
          <p className="text-xs text-slate-500">
            Issuance, Delivery, Activation, First Transaction & Spending Utilization Control
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'ALL', label: 'All Cards' },
            { key: 'not_activated', label: 'Not Yet Activated' },
            { key: 'activated_no_tx', label: 'Activated (0 Tx)' },
            { key: 'active_transacting', label: 'Active Transacting' },
          ].map((p) => (
            <Button
              key={p.key}
              size="sm"
              variant={preset === p.key ? 'default' : 'outline'}
              onClick={() => {
                setPreset(p.key);
                setPage(1);
              }}
            >
              {p.label}
            </Button>
          ))}
        </div>
      </div>

      {/* KPI Grid */}
      {k && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <KpiCard
            label="Total Approved Cards"
            value={formatNumber(k.totalApprovedCards)}
            subtext={`Prod: ${k.cardsInProduction} · Disp: ${k.cardsDispatched} · Deliv: ${k.cardsDelivered + k.cardsReceived}`}
            tone="blue"
            onClick={() => setPreset('ALL')}
          />
          <KpiCard
            label="Activated Cards"
            value={formatNumber(k.activatedCards)}
            subtext={`Act. Rate ${formatPercent(k.activationRate)}`}
            tone="emerald"
          />
          <KpiCard
            label="Not Yet Activated"
            value={formatNumber(k.notYetActivatedCards)}
            subtext="Pending delivery / Livin activation"
            tone={k.notYetActivatedCards > 10 ? 'red' : 'amber'}
            onClick={() => setPreset('not_activated')}
          />
          <KpiCard
            label="First Transaction Cards"
            value={formatNumber(k.cardsWithFirstTransaction)}
            subtext={`1st Tx Rate ${formatPercent(k.firstTransactionRate)}`}
            tone="emerald"
          />
          <KpiCard
            label="Activated Without Tx"
            value={formatNumber(k.activatedWithoutTransactions)}
            subtext={`Total w/o Tx: ${formatNumber(k.cardsWithoutTransactions)}`}
            tone={k.activatedWithoutTransactions > 5 ? 'amber' : 'default'}
            onClick={() => setPreset('activated_no_tx')}
          />
          <KpiCard
            label="Total Tx Amount"
            value={formatIDR(k.totalTransactionAmount, true)}
            subtext={`${formatNumber(k.totalTransactionVolume)} tx · Avg ${formatIDR(k.averageSpendingPerActiveCard, true)}`}
            tone="blue"
          />
        </div>
      )}

      {/* Charts */}
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Card Lifecycle Funnel</CardTitle>
              <CardDescription>Click any stage to filter cards below</CardDescription>
            </CardHeader>
            <CardContent className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.analytics.lifecycleFunnel} layout="vertical" margin={{ left: 24, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="stage" width={125} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar
                    dataKey="count"
                    fill="#00529C"
                    radius={[0, 4, 4, 0]}
                    className="cursor-pointer"
                    onClick={(e) => {
                      const s = (e as unknown as { status?: string })?.status;
                      if (s) setStatusFilter(s);
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Transaction Amount by Area (IDR)</CardTitle>
              <CardDescription>Sales volume contribution across Region VII</CardDescription>
            </CardHeader>
            <CardContent className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.analytics.byArea}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-12} textAnchor="end" height={45} />
                  <YAxis tickFormatter={(v) => `${Math.round(v / 1_000_000)}M`} tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(v: number) => [formatIDR(v), 'Tx Amount']} />
                  <Bar dataKey="txAmount" fill="#059669" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filter & Cards Table */}
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search customer name, CIF, or card reference..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-9"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs"
          >
            <option value="ALL">All Lifecycle Stages</option>
            {LIFECYCLE_STAGES.map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {loading && !data ? (
        <div className="h-64 bg-slate-200 rounded-xl animate-pulse" />
      ) : (
        <>
          <DataTable columns={columns} data={data?.cards.items ?? []} />
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Showing {data?.cards.items.length ?? 0} of {formatNumber(data?.cards.total ?? 0)} cards
            </span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <span>Page {page}</span>
              <Button
                variant="outline"
                size="sm"
                disabled={!data || page * data.cards.pageSize >= data.cards.total}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}

      {/* Recent Transactions Ledger */}
      {data && (
        <Card>
          <CardHeader>
            <CardTitle>Recent Credit Card Transactions</CardTitle>
            <CardDescription>Latest cardholder spending entries within authorized scope</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Cardholder</th>
                  <th className="py-2 pr-4">Area</th>
                  <th className="py-2 pr-4">Merchant</th>
                  <th className="py-2 pr-4">Channel</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.transactions.slice(0, 12).map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2 pr-4 whitespace-nowrap">{formatDateID(tx.tx_date)}</td>
                    <td className="py-2 pr-4">
                      <Link href={`/customers/${tx.customer_id}`} className="font-medium text-mandiri-navy hover:underline">
                        {tx.customer_name}
                      </Link>
                    </td>
                    <td className="py-2 pr-4">{tx.area_name}</td>
                    <td className="py-2 pr-4">
                      {tx.merchant_name}{' '}
                      <span className="text-[10px] text-slate-400">({tx.merchant_category})</span>
                    </td>
                    <td className="py-2 pr-4">
                      <Badge tone="neutral">{tx.tx_channel}</Badge>
                    </td>
                    <td className="py-2 text-right font-semibold tabular-nums">{formatIDR(tx.tx_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Advance Card Lifecycle Modal */}
      {selectedCard && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <Card className="w-full max-w-md shadow-panel">
            <CardHeader>
              <CardTitle>Update Card Lifecycle Stage</CardTitle>
              <CardDescription>
                {selectedCard.customer_name} · {selectedCard.card_ref} ({selectedCard.masked_card_number})
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleUpdateLifecycle} className="space-y-3">
                <div>
                  <label className="text-[11px] font-medium text-slate-600">New Lifecycle Status</label>
                  <select
                    value={nextStage}
                    onChange={(e) => setNextStage(e.target.value)}
                    className="mt-1 w-full h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                  >
                    {LIFECYCLE_STAGES.map((s) => (
                      <option key={s} value={s}>
                        {s.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                </div>
                <Input
                  placeholder="Event remarks (e.g. Confirmed delivery via JNE / Activated on Livin)"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  required
                />
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setSelectedCard(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? 'Recording...' : 'Record Event'}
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
