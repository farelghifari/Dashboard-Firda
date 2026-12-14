'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { Search } from 'lucide-react';
import { useControlTower } from '@/components/dashboard/control-tower-provider';
import { DataTable } from '@/components/tables/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatDateID, formatIDR, formatNumber } from '@/lib/utils';

interface CustomerRow {
  id: string;
  cif: string;
  full_name: string;
  phoneMasked: string;
  emailMasked: string;
  segment: string | null;
  area_name: string;
  branch_name: string | null;
  lifecycle_stage: string;
  leads_count: number;
  apps_count: number;
  cards_count: number;
  total_spending: number;
  tx_volume: number;
  last_tx_date: string | null;
}

export default function CustomersPage() {
  const { areaId } = useControlTower();
  const [lifecycleStage, setLifecycleStage] = useState('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; pageSize: number; items: CustomerRow[] } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: '20' });
      if (areaId && areaId !== 'ALL') qs.set('areaId', areaId);
      if (lifecycleStage !== 'ALL') qs.set('lifecycleStage', lifecycleStage);
      if (search.trim()) qs.set('search', search.trim());
      const res = await fetch(`/api/customers?${qs.toString()}`);
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [areaId, lifecycleStage, search, page]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const columns: ColumnDef<CustomerRow, unknown>[] = useMemo(
    () => [
      {
        accessorKey: 'full_name',
        header: 'Customer / CIF',
        cell: ({ row }) => (
          <div>
            <Link
              href={`/customers/${row.original.id}`}
              className="font-semibold text-mandiri-navy hover:underline"
            >
              {row.original.full_name}
            </Link>
            <div className="text-[11px] text-slate-400">
              {row.original.cif} · {row.original.segment ?? 'Retail'}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'phoneMasked',
        header: 'Masked Contact',
        cell: ({ row }) => (
          <div>
            <div className="text-slate-700">{row.original.phoneMasked}</div>
            <div className="text-[11px] text-slate-400">{row.original.emailMasked}</div>
          </div>
        ),
      },
      {
        accessorKey: 'area_name',
        header: 'Area / Branch',
        cell: ({ row }) => (
          <div>
            <div className="font-medium">{row.original.area_name}</div>
            <div className="text-[11px] text-slate-400">{row.original.branch_name ?? '—'}</div>
          </div>
        ),
      },
      {
        accessorKey: 'lifecycle_stage',
        header: 'Lifecycle Stage',
        cell: ({ row }) => (
          <Badge
            tone={
              row.original.lifecycle_stage === 'ACTIVE_TRANSACTING'
                ? 'emerald'
                : row.original.lifecycle_stage === 'ACTIVATED'
                ? 'blue'
                : 'neutral'
            }
          >
            {row.original.lifecycle_stage.replace(/_/g, ' ')}
          </Badge>
        ),
      },
      {
        accessorKey: 'cards_count',
        header: 'Leads / Apps / Cards',
        cell: ({ row }) => (
          <span className="tabular-nums font-medium">
            {row.original.leads_count} / {row.original.apps_count} / {row.original.cards_count}
          </span>
        ),
      },
      {
        accessorKey: 'total_spending',
        header: 'Total Spending',
        cell: ({ row }) => (
          <div className="tabular-nums">
            <div className="font-semibold text-slate-900">{formatIDR(row.original.total_spending)}</div>
            <div className="text-[11px] text-slate-400">
              {row.original.tx_volume} tx · Last: {formatDateID(row.original.last_tx_date)}
            </div>
          </div>
        ),
      },
    ],
    []
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-900">
          Unified Customer Database (CIF Master)
        </h1>
        <p className="text-xs text-slate-500">
          Deduplicated customer records linking multiple leads, applications, credit cards, and transactions
        </p>
      </div>

      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search customer name or CIF..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-9"
            />
          </div>
          <select
            value={lifecycleStage}
            onChange={(e) => {
              setLifecycleStage(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs"
          >
            <option value="ALL">All Lifecycle Stages</option>
            <option value="LEAD">Lead</option>
            <option value="APPLICATION">Application</option>
            <option value="APPROVED">Approved</option>
            <option value="CARD_ISSUANCE">Card Issuance</option>
            <option value="ACTIVATED">Activated</option>
            <option value="ACTIVE_TRANSACTING">Active Transacting</option>
          </select>
        </div>
      </Card>

      {loading && !data ? (
        <div className="h-64 bg-slate-200 rounded-xl animate-pulse" />
      ) : (
        <>
          <DataTable columns={columns} data={data?.items ?? []} />
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Showing {data?.items.length ?? 0} of {formatNumber(data?.total ?? 0)} unique customers
            </span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <span>Page {page}</span>
              <Button
                variant="outline"
                size="sm"
                disabled={!data || page * data.pageSize >= data.total}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
