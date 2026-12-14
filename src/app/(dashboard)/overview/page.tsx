'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Lightbulb,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useControlTower } from '@/components/dashboard/control-tower-provider';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { PriorityBadge } from '@/components/dashboard/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatIDR, formatNumber, formatPercent } from '@/lib/utils';
import type { BusinessInsightItem, PriorityActionItem } from '@/types/domain';

interface OverviewResponse {
  kpis: {
    uniqueCustomers: number;
    totalLeads: number;
    contactedLeads: number;
    interestedLeads: number;
    submittedApps: number;
    approvedCards: number;
    totalIssuedCards: number;
    activatedCards: number;
    transactingCards: number;
    txVolume: number;
    txAmount: number;
    estRevenue: number;
    conversionRate: number;
    activationRate: number;
    utilizationRate: number;
    targetLeads: number;
    targetApproved: number;
    targetActivated: number;
    targetTxAmount: number;
  };
  acquisitionFunnel: { stage: string; count: number; key: string }[];
  cardLifecycleFunnel: { stage: string; count: number; status: string }[];
  areaComparison: {
    areaId: string;
    areaName: string;
    leads: number;
    approved: number;
    activated: number;
    transacting: number;
    txAmount: number;
    targetApproved: number;
    conversionRate: number;
  }[];
  streamPerformance: {
    streamId: string;
    streamName: string;
    leads: number;
    approved: number;
    txAmount: number;
    conversionRate: number;
  }[];
  monthlyTrend: {
    period: string;
    label: string;
    leads: number;
    approved: number;
    activated: number;
    txAmount: number;
  }[];
  priorityActions: PriorityActionItem[];
  insights: BusinessInsightItem[];
}

export default function OverviewPage() {
  const router = useRouter();
  const { period, areaId, setAreaId, user } = useControlTower();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ period });
      if (areaId && areaId !== 'ALL') qs.set('areaId', areaId);
      const res = await fetch(`/api/overview?${qs.toString()}`);
      if (!res.ok) throw new Error((await res.json()).error ?? 'Failed to load overview');
      setData(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load overview');
    } finally {
      setLoading(false);
    }
  }, [period, areaId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function resolveAction(item: PriorityActionItem) {
    await fetch('/api/bi/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ruleCode: item.ruleCode,
        entityType: item.entityType,
        entityId: item.entityId,
        customerId: item.customerId,
        areaId: item.areaId,
        issue: item.issue,
        priority: item.priority,
        recommendedAction: item.recommendedAction,
        dueDate: item.dueDate,
        status: 'RESOLVED',
      }),
    });
    loadData();
  }

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-8 w-64 bg-slate-200 rounded" />
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 bg-slate-200 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="h-72 bg-slate-200 rounded-xl" />
          <div className="h-72 bg-slate-200 rounded-xl" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm text-red-600 font-medium">{error ?? 'No data available'}</p>
        <Button onClick={loadData} variant="outline" size="sm" className="mt-3">
          Retry
        </Button>
      </Card>
    );
  }

  const { kpis } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Executive Control Tower Overview
          </h1>
          <p className="text-xs text-slate-500">
            End-to-end visibility from Customer Acquisition to Card Activation & Transaction Revenue
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/acquisition">
            <Button variant="outline" size="sm">
              Acquisition Control
            </Button>
          </Link>
          <Link href="/transactions">
            <Button size="sm">Transaction Monitoring</Button>
          </Link>
        </div>
      </div>

      {/* Top 6 KPI Cards (Interactive Drill-down) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <KpiCard
          label="Total Acquisition Leads"
          value={formatNumber(kpis.totalLeads)}
          subtext={`${formatNumber(kpis.uniqueCustomers)} unique customers`}
          targetLabel={kpis.targetLeads ? `Tgt ${formatNumber(kpis.targetLeads)}` : undefined}
          tone="blue"
          icon={<Users className="h-4 w-4" />}
          onClick={() => router.push('/acquisition')}
        />
        <KpiCard
          label="Total Approved Cards"
          value={formatNumber(kpis.approvedCards)}
          subtext={`Conv. ${formatPercent(kpis.conversionRate)}`}
          targetLabel={kpis.targetApproved ? `Tgt ${formatNumber(kpis.targetApproved)}` : undefined}
          tone="emerald"
          icon={<CheckCircle2 className="h-4 w-4" />}
          onClick={() => router.push('/acquisition?pipelineStatus=APPROVED')}
        />
        <KpiCard
          label="Total Activated Cards"
          value={formatNumber(kpis.activatedCards)}
          subtext={`Act. Rate ${formatPercent(kpis.activationRate)}`}
          targetLabel={kpis.targetActivated ? `Tgt ${formatNumber(kpis.targetActivated)}` : undefined}
          tone="blue"
          icon={<CreditCard className="h-4 w-4" />}
          onClick={() => router.push('/transactions?filter=activated_no_tx')}
        />
        <KpiCard
          label="Transacting Cards"
          value={formatNumber(kpis.transactingCards)}
          subtext={`Util. ${formatPercent(kpis.utilizationRate)}`}
          tone="emerald"
          icon={<Activity className="h-4 w-4" />}
          onClick={() => router.push('/transactions?filter=active_transacting')}
        />
        <KpiCard
          label="Total Transaction Amount"
          value={formatIDR(kpis.txAmount, true)}
          subtext={`${formatNumber(kpis.txVolume)} transactions`}
          targetLabel={kpis.targetTxAmount ? `Tgt ${formatIDR(kpis.targetTxAmount, true)}` : undefined}
          tone="blue"
          icon={<TrendingUp className="h-4 w-4" />}
          onClick={() => router.push('/transactions')}
        />
        <KpiCard
          label="Est. Revenue Contribution"
          value={formatIDR(kpis.estRevenue, true)}
          subtext="MDR & fee proxy"
          tone="default"
          onClick={() => router.push('/forecasting')}
        />
      </div>

      {/* Funnels Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Acquisition Conversion Funnel</CardTitle>
            <CardDescription>Click any funnel bar to inspect matching customer leads</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.acquisitionFunnel}
                layout="vertical"
                margin={{ top: 4, right: 24, left: 24, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis type="category" dataKey="stage" width={105} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip formatter={(v: number) => [formatNumber(v), 'Records']} />
                <Bar
                  dataKey="count"
                  fill="#00529C"
                  radius={[0, 4, 4, 0]}
                  className="cursor-pointer"
                  onClick={(entry) => {
                    const key = (entry as unknown as { key?: string })?.key;
                    router.push(key && key !== 'ALL' ? `/acquisition?pipelineStatus=${key}` : '/acquisition');
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Card Issuance & Activation Funnel</CardTitle>
            <CardDescription>Tracking approved cards through production, delivery, activation & spend</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.cardLifecycleFunnel}
                layout="vertical"
                margin={{ top: 4, right: 24, left: 24, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis type="category" dataKey="stage" width={125} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip formatter={(v: number) => [formatNumber(v), 'Cards']} />
                <Bar
                  dataKey="count"
                  fill="#059669"
                  radius={[0, 4, 4, 0]}
                  className="cursor-pointer"
                  onClick={(entry) => {
                    const status = (entry as unknown as { status?: string })?.status;
                    router.push(status ? `/transactions?status=${status}` : '/transactions');
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Area Comparison & Monthly Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Area Performance Comparison</CardTitle>
            <CardDescription>
              Leads, Approved Cards & Activated Cards across Region VII Areas
              {user.roleCode === 'SUPER_ADMIN' && ' (click bar to filter Area)'}
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.areaComparison} margin={{ top: 8, right: 12, left: 0, bottom: 12 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="areaName" tick={{ fontSize: 10, fill: '#475569' }} interval={0} angle={-12} textAnchor="end" height={45} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar
                  dataKey="leads"
                  name="Total Leads"
                  fill="#94a3b8"
                  radius={[4, 4, 0, 0]}
                  className="cursor-pointer"
                  onClick={(entry) => {
                    const id = (entry as unknown as { areaId?: string })?.areaId;
                    if (id && user.roleCode === 'SUPER_ADMIN') setAreaId(id);
                  }}
                />
                <Bar dataKey="approved" name="Approved" fill="#003D79" radius={[4, 4, 0, 0]} />
                <Bar dataKey="activated" name="Activated" fill="#059669" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Acquisition Stream Performance</CardTitle>
            <CardDescription>Click a stream to drill down</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.streamPerformance.map((s) => (
              <Link
                key={s.streamId}
                href={`/acquisition?streamId=${s.streamId}`}
                className="block rounded-lg border border-slate-100 p-2.5 hover:border-mandiri-blue/40 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">{s.streamName}</span>
                  <span className="font-medium text-mandiri-navy tabular-nums">
                    {s.approved}/{s.leads} ({formatPercent(s.conversionRate)})
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-mandiri-blue rounded-full"
                    style={{ width: `${Math.min(100, s.conversionRate)}%` }}
                  />
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Monthly Performance Trend */}
      <Card>
        <CardHeader>
          <CardTitle>Monthly Acquisition & Transaction Trend (H2 2026)</CardTitle>
          <CardDescription>Historical completed months vs Dec 2026 MTD</CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data.monthlyTrend}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
              <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                yAxisId="right"
                orientation="right"
                tickFormatter={(v) => `${Math.round(v / 1_000_000)}M`}
                tick={{ fontSize: 11, fill: '#64748b' }}
              />
              <Tooltip
                formatter={(value: number, name: string) =>
                  name === 'Tx Amount (IDR)' ? [formatIDR(value), name] : [formatNumber(value), name]
                }
              />
              <Bar yAxisId="left" dataKey="leads" name="Leads" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
              <Bar yAxisId="left" dataKey="approved" name="Approved" fill="#00529C" radius={[4, 4, 0, 0]} />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="txAmount"
                name="Tx Amount (IDR)"
                stroke="#EAAA00"
                strokeWidth={2.5}
                dot={{ r: 3 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Priority Follow-up List & BI Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Priority Action Queue
              </CardTitle>
              <CardDescription>Rule-driven operational bottlenecks requiring immediate follow-up</CardDescription>
            </div>
            <Link href="/follow-ups">
              <Button variant="ghost" size="sm" className="text-xs">
                View All <ArrowRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5 max-h-96 overflow-y-auto">
            {data.priorityActions.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No overdue priority items.</p>
            ) : (
              data.priorityActions.slice(0, 8).map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-slate-200 p-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <PriorityBadge priority={item.priority} />
                        <span className="text-xs font-semibold text-slate-900">{item.customerName}</span>
                        <span className="text-[11px] text-slate-400">{item.referenceCode}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-700">{item.issue}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {item.areaName} · PIC: {item.picName ?? 'Unassigned'} · {item.recommendedAction}
                      </p>
                    </div>
                    <div className="flex flex-col gap-1 shrink-0">
                      <Link href={item.actionUrl}>
                        <Button size="sm" variant="outline" className="h-7 text-[11px] w-full">
                          Open
                        </Button>
                      </Link>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-[11px] text-emerald-700"
                        onClick={() => resolveAction(item)}
                      >
                        Resolve
                      </Button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lightbulb className="h-4 w-4 text-mandiri-gold" />
              Business Intelligence & Recommendations
            </CardTitle>
            <CardDescription>Automated diagnostics computed from live Region VII records</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 max-h-96 overflow-y-auto">
            {data.insights.map((ins) => (
              <Link
                key={ins.id}
                href={ins.drilldownUrl}
                className="block rounded-lg border border-slate-200 p-3 hover:border-mandiri-blue/40 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge tone={ins.domain === 'ACQUISITION' ? 'blue' : 'indigo'}>{ins.domain}</Badge>
                    <span className="text-xs font-semibold text-slate-900">{ins.title}</span>
                  </div>
                  <span className="text-xs font-bold text-mandiri-navy tabular-nums">{ins.metricValue}</span>
                </div>
                <p className="mt-1 text-xs text-slate-600">{ins.description}</p>
                <p className="mt-1 text-[11px] font-medium text-mandiri-blue">
                  Next Action: {ins.recommendedAction}
                </p>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
