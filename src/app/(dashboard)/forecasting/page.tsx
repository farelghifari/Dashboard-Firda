'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Calculator, Info, Save } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useControlTower } from '@/components/dashboard/control-tower-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatIDR, formatNumber, formatPercent } from '@/lib/utils';

interface ForecastMetrics {
  leads: number;
  applications: number;
  approvedCards: number;
  activatedCards: number;
  transactingCards: number;
  txVolume: number;
  txAmount: number;
}

interface EntityForecast {
  id: string;
  name: string;
  areaName?: string;
  priorMonthFull: ForecastMetrics;
  currentMtdActual: ForecastMetrics;
  confidenceScore: number;
  scenarios: {
    conservative: ForecastMetrics;
    baseCase: ForecastMetrics;
    optimistic: ForecastMetrics;
  };
}

interface ForecastReport {
  targetPeriod: string;
  targetPeriodLabel: string;
  assumptions: {
    leadGrowthRate: number;
    conversionRateDelta: number;
    activationRateDelta: number;
    firstTxRateDelta: number;
    avgSpendMultiplier: number;
    conservativeFactor: number;
    optimisticFactor: number;
    lookbackMonths: number;
    methodologyNotes: string;
  };
  monthlyTarget: ForecastMetrics;
  summary: {
    priorMonthFull: ForecastMetrics;
    currentMtdActual: ForecastMetrics;
    proratedCurrentRunRate: { leads: number; elapsedDays: number; totalDays: number; elapsedPct: number };
    rates: {
      submissionRatePct: number;
      approvalRatePct: number;
      activationRatePct: number;
      firstTxRatePct: number;
      avgSpendPerActiveCard: number;
    };
    scenarios: {
      conservative: ForecastMetrics;
      baseCase: ForecastMetrics;
      optimistic: ForecastMetrics;
    };
    confidenceScore: number;
  };
  byArea: EntityForecast[];
  byBranch: EntityForecast[];
  byStream: EntityForecast[];
}

export default function ForecastingPage() {
  const { user, areaId } = useControlTower();
  const [report, setReport] = useState<ForecastReport | null>(null);
  const [scenario, setScenario] = useState<'conservative' | 'baseCase' | 'optimistic'>('baseCase');
  const [breakdownTab, setBreakdownTab] = useState<'AREA' | 'BRANCH' | 'STREAM'>('AREA');
  const [loading, setLoading] = useState(true);
  const [editingAssumptions, setEditingAssumptions] = useState(false);
  const [form, setForm] = useState({
    leadGrowthRate: '0.06',
    conversionRateDelta: '0.015',
    activationRateDelta: '0.02',
    firstTxRateDelta: '0.025',
    avgSpendMultiplier: '1.04',
    conservativeFactor: '0.85',
    optimisticFactor: '1.18',
    lookbackMonths: '3',
  });
  const [saving, setSaving] = useState(false);

  const loadForecast = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (areaId && areaId !== 'ALL') qs.set('areaId', areaId);
      const res = await fetch(`/api/forecasting?${qs.toString()}`);
      if (res.ok) {
        const json: ForecastReport = await res.json();
        setReport(json);
        setForm({
          leadGrowthRate: String(json.assumptions.leadGrowthRate),
          conversionRateDelta: String(json.assumptions.conversionRateDelta),
          activationRateDelta: String(json.assumptions.activationRateDelta),
          firstTxRateDelta: String(json.assumptions.firstTxRateDelta),
          avgSpendMultiplier: String(json.assumptions.avgSpendMultiplier),
          conservativeFactor: String(json.assumptions.conservativeFactor),
          optimisticFactor: String(json.assumptions.optimisticFactor),
          lookbackMonths: String(json.assumptions.lookbackMonths),
        });
      }
    } finally {
      setLoading(false);
    }
  }, [areaId]);

  useEffect(() => {
    loadForecast();
  }, [loadForecast]);

  async function saveAssumptions(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/forecasting', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leadGrowthRate: Number(form.leadGrowthRate),
          conversionRateDelta: Number(form.conversionRateDelta),
          activationRateDelta: Number(form.activationRateDelta),
          firstTxRateDelta: Number(form.firstTxRateDelta),
          avgSpendMultiplier: Number(form.avgSpendMultiplier),
          conservativeFactor: Number(form.conservativeFactor),
          optimisticFactor: Number(form.optimisticFactor),
          lookbackMonths: Number(form.lookbackMonths),
        }),
      });
      if (res.ok) {
        setEditingAssumptions(false);
        loadForecast();
      }
    } finally {
      setSaving(false);
    }
  }

  if (loading || !report) {
    return <div className="h-72 bg-slate-200 rounded-xl animate-pulse" />;
  }

  const activeProj = report.summary.scenarios[scenario];
  const prior = report.summary.priorMonthFull;
  const mtd = report.summary.currentMtdActual;
  const tgt = report.monthlyTarget;

  const metricRows: { label: string; key: keyof ForecastMetrics; isCurrency?: boolean }[] = [
    { label: "Next Month's Total Leads", key: 'leads' },
    { label: 'Expected Applications', key: 'applications' },
    { label: 'Expected Approved Cards', key: 'approvedCards' },
    { label: 'Expected Activated Cards', key: 'activatedCards' },
    { label: 'Expected Transacting Cards', key: 'transactingCards' },
    { label: 'Expected Transaction Volume', key: 'txVolume' },
    { label: 'Expected Transaction Amount (IDR)', key: 'txAmount', isCurrency: true },
  ];

  const scenarioChartData = [
    {
      name: 'Conservative',
      Approved: report.summary.scenarios.conservative.approvedCards,
      Activated: report.summary.scenarios.conservative.activatedCards,
      Transacting: report.summary.scenarios.conservative.transactingCards,
    },
    {
      name: 'Base Case',
      Approved: report.summary.scenarios.baseCase.approvedCards,
      Activated: report.summary.scenarios.baseCase.activatedCards,
      Transacting: report.summary.scenarios.baseCase.transactingCards,
    },
    {
      name: 'Optimistic',
      Approved: report.summary.scenarios.optimistic.approvedCards,
      Activated: report.summary.scenarios.optimistic.activatedCards,
      Transacting: report.summary.scenarios.optimistic.transactingCards,
    },
    {
      name: 'Monthly Target',
      Approved: tgt.approvedCards,
      Activated: tgt.activatedCards,
      Transacting: tgt.transactingCards,
    },
  ];

  const breakdownList =
    breakdownTab === 'AREA'
      ? report.byArea
      : breakdownTab === 'BRANCH'
      ? report.byBranch
      : report.byStream;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Forecasting & Performance Projection — {report.targetPeriodLabel}
          </h1>
          <p className="text-xs text-slate-500">
            Statistical funnel projection with partial-month MTD proration & configurable scenario multipliers
          </p>
        </div>
        <div className="flex items-center gap-2">
          {(['conservative', 'baseCase', 'optimistic'] as const).map((s) => (
            <Button
              key={s}
              size="sm"
              variant={scenario === s ? 'default' : 'outline'}
              onClick={() => setScenario(s)}
            >
              {s === 'conservative' ? 'Conservative' : s === 'baseCase' ? 'Base Case' : 'Optimistic'}
            </Button>
          ))}
          {user.roleCode === 'SUPER_ADMIN' && (
            <Button size="sm" variant="outline" onClick={() => setEditingAssumptions((v) => !v)}>
              <Calculator className="h-4 w-4 mr-1" />
              Assumptions
            </Button>
          )}
        </div>
      </div>

      {/* Methodology & Partial-Month Disclosure Banner */}
      <Card className="p-4 bg-mandiri-tint/60 border-blue-200">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Info className="h-4 w-4 text-mandiri-blue shrink-0 mt-0.5" />
            <div className="text-xs text-slate-700 space-y-0.5">
              <div className="font-semibold text-mandiri-navy">
                Transparent Statistical Methodology (Confidence: {report.summary.confidenceScore}%)
              </div>
              <p>
                {report.assumptions.methodologyNotes} Current month (Dec 2026 MTD) is{' '}
                <strong>
                  {report.summary.proratedCurrentRunRate.elapsedDays}/
                  {report.summary.proratedCurrentRunRate.totalDays} days (
                  {report.summary.proratedCurrentRunRate.elapsedPct}%)
                </strong>{' '}
                elapsed — prorated run-rate ({formatNumber(report.summary.proratedCurrentRunRate.leads)}{' '}
                leads) is blended with {report.assumptions.lookbackMonths}-month weighted moving average.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Badge tone="blue">Sub Rate {report.summary.rates.submissionRatePct}%</Badge>
            <Badge tone="blue">Appr Rate {report.summary.rates.approvalRatePct}%</Badge>
            <Badge tone="emerald">Act Rate {report.summary.rates.activationRatePct}%</Badge>
            <Badge tone="emerald">1st Tx {report.summary.rates.firstTxRatePct}%</Badge>
          </div>
        </div>
      </Card>

      {/* Super Admin Assumptions Editor */}
      {editingAssumptions && user.roleCode === 'SUPER_ADMIN' && (
        <Card className="p-5 border-mandiri-blue/40">
          <form onSubmit={saveAssumptions} className="space-y-4">
            <div className="text-sm font-semibold text-slate-900">Adjust Forecasting Assumptions</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="text-slate-600">Lead Growth Rate (e.g. 0.06 = +6%)</label>
                <Input
                  type="number"
                  step="0.005"
                  value={form.leadGrowthRate}
                  onChange={(e) => setForm({ ...form, leadGrowthRate: e.target.value })}
                />
              </div>
              <div>
                <label className="text-slate-600">Conversion Delta</label>
                <Input
                  type="number"
                  step="0.005"
                  value={form.conversionRateDelta}
                  onChange={(e) => setForm({ ...form, conversionRateDelta: e.target.value })}
                />
              </div>
              <div>
                <label className="text-slate-600">Activation Delta</label>
                <Input
                  type="number"
                  step="0.005"
                  value={form.activationRateDelta}
                  onChange={(e) => setForm({ ...form, activationRateDelta: e.target.value })}
                />
              </div>
              <div>
                <label className="text-slate-600">Avg Spend Multiplier</label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.avgSpendMultiplier}
                  onChange={(e) => setForm({ ...form, avgSpendMultiplier: e.target.value })}
                />
              </div>
              <div>
                <label className="text-slate-600">Conservative Factor</label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.conservativeFactor}
                  onChange={(e) => setForm({ ...form, conservativeFactor: e.target.value })}
                />
              </div>
              <div>
                <label className="text-slate-600">Optimistic Factor</label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.optimisticFactor}
                  onChange={(e) => setForm({ ...form, optimisticFactor: e.target.value })}
                />
              </div>
              <div>
                <label className="text-slate-600">Lookback Months</label>
                <Input
                  type="number"
                  min="1"
                  max="12"
                  value={form.lookbackMonths}
                  onChange={(e) => setForm({ ...form, lookbackMonths: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setEditingAssumptions(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                <Save className="h-3.5 w-3.5 mr-1" />
                {saving ? 'Saving...' : 'Save & Recalculate'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* 7 Projected Outputs Table + Scenario Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Projected Performance Matrix ({scenario === 'baseCase' ? 'Base Case' : scenario})</CardTitle>
            <CardDescription>Actuals clearly separated from statistical projections & monthly targets</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Metric</th>
                  <th className="py-2 pr-3 text-right">Nov Full (Actual)</th>
                  <th className="py-2 pr-3 text-right">Dec MTD (Actual)</th>
                  <th className="py-2 pr-3 text-right">Monthly Target</th>
                  <th className="py-2 pr-3 text-right">Jan Forecast</th>
                  <th className="py-2 pr-3 text-right">Gap vs Target</th>
                  <th className="py-2 text-right">Growth vs Nov</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {metricRows.map((m) => {
                  const forecastVal = activeProj[m.key];
                  const targetVal = tgt[m.key];
                  const priorVal = prior[m.key];
                  const mtdVal = mtd[m.key];
                  const gap = forecastVal - targetVal;
                  const growthPct = priorVal > 0 ? ((forecastVal - priorVal) / priorVal) * 100 : 0;
                  const fmt = (v: number) => (m.isCurrency ? formatIDR(v, true) : formatNumber(v));

                  return (
                    <tr key={m.key}>
                      <td className="py-2.5 pr-3 font-medium text-slate-800">{m.label}</td>
                      <td className="py-2.5 pr-3 text-right text-slate-600">{fmt(priorVal)}</td>
                      <td className="py-2.5 pr-3 text-right text-slate-600">{fmt(mtdVal)}</td>
                      <td className="py-2.5 pr-3 text-right text-slate-700 font-medium">{fmt(targetVal)}</td>
                      <td className="py-2.5 pr-3 text-right font-bold text-mandiri-navy">{fmt(forecastVal)}</td>
                      <td
                        className={`py-2.5 pr-3 text-right font-semibold ${
                          gap >= 0 ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {gap >= 0 ? '+' : ''}
                        {fmt(gap)}
                      </td>
                      <td
                        className={`py-2.5 text-right font-medium ${
                          growthPct >= 0 ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {growthPct >= 0 ? '+' : ''}
                        {formatPercent(growthPct)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Three-Scenario Comparison</CardTitle>
            <CardDescription>Approved, Activated & Transacting Cards vs Target</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={scenarioChartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Approved" fill="#003D79" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Activated" fill="#059669" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Transacting" fill="#EAAA00" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Multi-level Breakdown (Area / Branch / Stream) */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle>Granular Forecast Breakdown</CardTitle>
            <CardDescription>Projections segmented by Area, Branch, and Acquisition Stream</CardDescription>
          </div>
          <div className="flex gap-1.5">
            {(['AREA', 'BRANCH', 'STREAM'] as const).map((tab) => (
              <Button
                key={tab}
                size="sm"
                variant={breakdownTab === tab ? 'default' : 'outline'}
                onClick={() => setBreakdownTab(tab)}
              >
                {tab === 'AREA' ? 'By Area' : tab === 'BRANCH' ? 'Top Branches' : 'By Stream'}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-4">Segment</th>
                <th className="py-2 pr-4 text-right">Nov Approved</th>
                <th className="py-2 pr-4 text-right">Forecast Leads</th>
                <th className="py-2 pr-4 text-right">Forecast Approved</th>
                <th className="py-2 pr-4 text-right">Forecast Activated</th>
                <th className="py-2 pr-4 text-right">Forecast Tx Amount</th>
                <th className="py-2 text-right">Confidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {breakdownList.map((row) => {
                const sc = row.scenarios[scenario];
                return (
                  <tr key={row.id}>
                    <td className="py-2.5 pr-4 font-semibold text-slate-800">
                      {row.name}
                      {row.areaName && <span className="text-[11px] font-normal text-slate-400"> · {row.areaName}</span>}
                    </td>
                    <td className="py-2.5 pr-4 text-right">{formatNumber(row.priorMonthFull.approvedCards)}</td>
                    <td className="py-2.5 pr-4 text-right">{formatNumber(sc.leads)}</td>
                    <td className="py-2.5 pr-4 text-right font-bold text-mandiri-navy">{formatNumber(sc.approvedCards)}</td>
                    <td className="py-2.5 pr-4 text-right text-emerald-700 font-medium">{formatNumber(sc.activatedCards)}</td>
                    <td className="py-2.5 pr-4 text-right font-semibold">{formatIDR(sc.txAmount, true)}</td>
                    <td className="py-2.5 text-right">
                      <Badge tone={row.confidenceScore >= 75 ? 'emerald' : 'amber'}>{row.confidenceScore}%</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
