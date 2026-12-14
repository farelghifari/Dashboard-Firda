'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CreditCard, Eye, ShieldCheck } from 'lucide-react';
import { CardLifecycleBadge, PipelineStatusBadge } from '@/components/dashboard/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDateID, formatIDR } from '@/lib/utils';

interface Customer360 {
  customer: {
    id: string;
    cif: string;
    fullName: string;
    phone: string;
    email: string;
    isContactUnmasked: boolean;
    segment: string | null;
    occupation: string | null;
    companyName: string | null;
    monthlyIncome: number | null;
    fundBalance: number | null;
    areaName: string;
    branchName: string | null;
    lifecycleStage: string;
    totalSpending: number;
    totalTxVolume: number;
    estimatedRevenue: number;
    lastTransactionDate: string | null;
  };
  leads: {
    id: string;
    lead_code: string;
    stream_name: string;
    pipeline_status: string;
    pipeline_label: string;
    lead_received_date: string;
    credit_card_type: string | null;
    proposed_limit: number | null;
    pic_name: string | null;
  }[];
  followUps: {
    id: string;
    channel: string;
    outcome: string;
    pic_name: string | null;
    notes: string | null;
    followed_up_at: string;
  }[];
  applications: {
    id: string;
    application_ref: string;
    stream_name: string;
    credit_card_type: string;
    approved_limit: number | null;
    status: string;
    submission_date: string | null;
    approval_date: string | null;
  }[];
  creditCards: {
    id: string;
    card_ref: string;
    masked_card_number: string;
    card_type: string;
    credit_limit: number;
    current_lifecycle_status: string;
    approval_date: string;
    activation_date: string | null;
    total_transaction_volume: number;
    total_transaction_amount: number;
  }[];
  lifecycleEvents: {
    id: string;
    card_ref: string;
    from_status: string | null;
    to_status: string;
    event_date: string;
    aging_days: number;
    remarks: string | null;
  }[];
  transactions: {
    id: string;
    tx_ref: string;
    card_ref: string;
    merchant_name: string;
    merchant_category: string;
    tx_channel: string;
    tx_amount: number;
    tx_date: string;
  }[];
}

export default function CustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const [profile, setProfile] = useState<Customer360 | null>(null);
  const [loading, setLoading] = useState(true);
  const [unmasked, setUnmasked] = useState(false);

  const loadProfile = useCallback(async (reveal: boolean) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/customers/${params.id}${reveal ? '?unmask=true' : ''}`);
      if (res.ok) setProfile(await res.json());
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    loadProfile(false);
  }, [loadProfile]);

  if (loading || !profile) {
    return <div className="h-72 bg-slate-200 rounded-xl animate-pulse" />;
  }

  const { customer } = profile;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/customers">
            <Button variant="outline" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl font-bold text-slate-900">{customer.fullName}</h1>
              <Badge tone="emerald">{customer.lifecycleStage.replace(/_/g, ' ')}</Badge>
            </div>
            <p className="text-xs text-slate-500">
              {customer.cif} · {customer.areaName} {customer.branchName ? `· ${customer.branchName}` : ''} · {customer.segment ?? 'Retail'}
            </p>
          </div>
        </div>
        {!customer.isContactUnmasked && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setUnmasked(true);
              loadProfile(true);
            }}
          >
            <Eye className="h-4 w-4 mr-1" />
            Reveal Contact (Audited)
          </Button>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Card className="p-4">
          <div className="text-[11px] text-slate-500">Contact (Compliance)</div>
          <div className="mt-1 text-xs font-semibold text-slate-900">{customer.phone}</div>
          <div className="text-[11px] text-slate-500 truncate">{customer.email}</div>
          {unmasked && (
            <div className="mt-1 flex items-center gap-1 text-[10px] text-emerald-700">
              <ShieldCheck className="h-3 w-3" /> Unmask audited
            </div>
          )}
        </Card>
        <Card className="p-4">
          <div className="text-[11px] text-slate-500">Monthly Income / Fund</div>
          <div className="mt-1 text-sm font-semibold tabular-nums">{formatIDR(customer.monthlyIncome)}</div>
          <div className="text-[11px] text-slate-500 tabular-nums">DPK: {formatIDR(customer.fundBalance, true)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] text-slate-500">Cards & Applications</div>
          <div className="mt-1 text-sm font-semibold tabular-nums">
            {profile.creditCards.length} Cards · {profile.applications.length} Apps
          </div>
          <div className="text-[11px] text-slate-500">{profile.leads.length} Lead records</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] text-slate-500">Total Card Spending</div>
          <div className="mt-1 text-sm font-bold text-mandiri-navy tabular-nums">
            {formatIDR(customer.totalSpending)}
          </div>
          <div className="text-[11px] text-slate-500">{customer.totalTxVolume} transactions</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] text-slate-500">Est. Revenue Contribution</div>
          <div className="mt-1 text-sm font-bold text-emerald-700 tabular-nums">
            {formatIDR(customer.estimatedRevenue)}
          </div>
          <div className="text-[11px] text-slate-500">Last Tx: {formatDateID(customer.lastTransactionDate)}</div>
        </Card>
      </div>

      {/* Credit Cards & Acquisition History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-mandiri-blue" />
              Issued Credit Cards ({profile.creditCards.length})
            </CardTitle>
            <CardDescription>Supports multiple cards per customer</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {profile.creditCards.length === 0 ? (
              <p className="text-xs text-slate-500">No approved credit cards yet.</p>
            ) : (
              profile.creditCards.map((c) => (
                <div key={c.id} className="rounded-lg border border-slate-200 p-3 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      {c.card_type} · <span className="text-slate-500">{c.masked_card_number}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      Limit: {formatIDR(c.credit_limit)} · Approved: {formatDateID(c.approval_date)}
                    </div>
                  </div>
                  <div className="text-right">
                    <CardLifecycleBadge status={c.current_lifecycle_status} />
                    <div className="text-xs font-semibold mt-1 tabular-nums">
                      {formatIDR(c.total_transaction_amount)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Acquisition Lead & Application History</CardTitle>
            <CardDescription>All acquisition touchpoints under this CIF</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {profile.leads.map((l) => (
              <div key={l.id} className="rounded-lg border border-slate-200 p-3 flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    {l.lead_code} · {l.stream_name}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {l.credit_card_type} · Received {formatDateID(l.lead_received_date)}
                  </div>
                </div>
                <PipelineStatusBadge status={l.pipeline_status} label={l.pipeline_label} />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Follow-up & Card Lifecycle Timelines */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Follow-up Activity Timeline</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-72 overflow-y-auto">
            {profile.followUps.length === 0 ? (
              <p className="text-xs text-slate-500">No follow-up activities recorded yet.</p>
            ) : (
              profile.followUps.map((f) => (
                <div key={f.id} className="border-l-2 border-mandiri-blue pl-3 py-1 text-xs">
                  <div className="font-semibold text-slate-800">
                    {f.channel} · {f.outcome.replace(/_/g, ' ')}
                  </div>
                  <div className="text-slate-600">{f.notes}</div>
                  <div className="text-[10px] text-slate-400">
                    {f.pic_name} · {formatDateID(f.followed_up_at)}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Card Lifecycle Event History</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-72 overflow-y-auto">
            {profile.lifecycleEvents.length === 0 ? (
              <p className="text-xs text-slate-500">No card lifecycle events yet.</p>
            ) : (
              profile.lifecycleEvents.map((ev) => (
                <div key={ev.id} className="border-l-2 border-emerald-600 pl-3 py-1 text-xs">
                  <div className="font-semibold text-slate-800">
                    {ev.card_ref}: {ev.to_status.replace(/_/g, ' ')} ({ev.aging_days}d)
                  </div>
                  <div className="text-slate-600">{ev.remarks}</div>
                  <div className="text-[10px] text-slate-400">{formatDateID(ev.event_date)}</div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Transaction History */}
      <Card>
        <CardHeader>
          <CardTitle>Transaction History ({profile.transactions.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Card Ref</th>
                <th className="py-2 pr-4">Merchant</th>
                <th className="py-2 pr-4">Channel</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {profile.transactions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    No transactions recorded yet.
                  </td>
                </tr>
              ) : (
                profile.transactions.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2 pr-4">{formatDateID(t.tx_date)}</td>
                    <td className="py-2 pr-4">{t.card_ref}</td>
                    <td className="py-2 pr-4">
                      {t.merchant_name}{' '}
                      <span className="text-[10px] text-slate-400">({t.merchant_category})</span>
                    </td>
                    <td className="py-2 pr-4">
                      <Badge tone="neutral">{t.tx_channel}</Badge>
                    </td>
                    <td className="py-2 text-right font-semibold tabular-nums">{formatIDR(t.tx_amount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
