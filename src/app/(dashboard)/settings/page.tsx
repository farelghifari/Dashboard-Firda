'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Save, ShieldAlert } from 'lucide-react';
import { useControlTower } from '@/components/dashboard/control-tower-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatDateID, formatIDR } from '@/lib/utils';

interface SettingsPayload {
  settings: { key: string; value_json: { days?: number; pct?: number; enabled?: boolean }; category: string; description: string | null }[];
  streams: { id: string; code: string; name: string; threshold_metric: string; threshold_amount: number; reference_limit: number | null }[];
  targets: { id: string; reporting_period: string; area_name: string | null; target_leads: number; target_approved_cards: number; target_activated_cards: number; target_tx_amount: number }[];
  auditLogs: { id: string; actor_username: string | null; actor_role: string | null; action: string; entity_type: string; status: string; created_at: string }[];
}

export default function SettingsPage() {
  const { user, reference } = useControlTower();
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [branchForm, setBranchForm] = useState({
    areaId: reference.areas[0]?.id ?? '',
    code: '',
    name: '',
    branchType: 'KCP',
    city: '',
  });
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    const res = await fetch('/api/settings');
    if (res.ok) setData(await res.json());
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  async function updateStreamThreshold(streamId: string, thresholdAmount: number) {
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'STREAM_THRESHOLD', streamId, thresholdAmount }),
    });
    if (res.ok) {
      setSavedNotice('Acquisition stream threshold updated.');
      loadSettings();
    }
  }

  async function updateBiDays(key: string, days: number) {
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'SETTING', key, valueJson: { days } }),
    });
    if (res.ok) {
      setSavedNotice('BI rule threshold updated.');
      loadSettings();
    }
  }

  async function createBranch(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'BRANCH_CREATE', ...branchForm }),
    });
    if (res.ok) {
      setSavedNotice('New branch added to organizational hierarchy.');
      setBranchForm({ ...branchForm, code: '', name: '', city: '' });
      loadSettings();
    }
  }

  if (!data) {
    return <div className="h-72 bg-slate-200 rounded-xl animate-pulse" />;
  }

  const isSuper = user.roleCode === 'SUPER_ADMIN';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Control Tower Configuration & Audit Trail
          </h1>
          <p className="text-xs text-slate-500">
            Configurable stream thresholds, BI aging SLAs, organizational hierarchy, and security audit logs
          </p>
        </div>
        {savedNotice && <Badge tone="emerald">{savedNotice}</Badge>}
      </div>

      {/* Acquisition Stream Thresholds */}
      <Card>
        <CardHeader>
          <CardTitle>Acquisition Stream Eligibility Thresholds</CardTitle>
          <CardDescription>Configurable criteria per acquisition stream (IDR)</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {data.streams.map((s) => (
            <div
              key={s.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs"
            >
              <div>
                <div className="font-semibold text-slate-900">{s.name}</div>
                <div className="text-slate-500">{s.threshold_metric}</div>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-mandiri-navy tabular-nums">
                  {formatIDR(s.threshold_amount)}
                </span>
                {isSuper && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={() => {
                      const next = window.prompt(`New threshold (IDR) for ${s.name}:`, String(s.threshold_amount));
                      if (next && !Number.isNaN(Number(next))) updateStreamThreshold(s.id, Number(next));
                    }}
                  >
                    <Save className="h-3 w-3 mr-1" /> Edit
                  </Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* BI Aging Thresholds & Monthly Targets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>BI Aging & Alert Thresholds</CardTitle>
            <CardDescription>Drives High & Medium Priority Action Queue rules</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.settings
              .filter((st) => st.category === 'BI_RULES' && typeof st.value_json.days === 'number')
              .map((st) => (
                <div key={st.key} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs">
                  <div className="pr-3">
                    <div className="font-medium text-slate-800">{st.key}</div>
                    <div className="text-[11px] text-slate-500">{st.description}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge tone="blue">{st.value_json.days} days</Badge>
                    {isSuper && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        onClick={() => {
                          const next = window.prompt('New day threshold:', String(st.value_json.days));
                          if (next && !Number.isNaN(Number(next))) updateBiDays(st.key, Number(next));
                        }}
                      >
                        Edit
                      </Button>
                    )}
                  </div>
                </div>
              ))}
          </CardContent>
        </Card>

        {isSuper && (
          <Card>
            <CardHeader>
              <CardTitle>Add Branch to Region VII Hierarchy</CardTitle>
              <CardDescription>Organizational structure is database-driven, not hardcoded</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={createBranch} className="space-y-3">
                <select
                  value={branchForm.areaId}
                  onChange={(e) => setBranchForm({ ...branchForm, areaId: e.target.value })}
                  className="w-full h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                >
                  {reference.areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2.5">
                  <Input
                    placeholder="Branch Code (e.g. KCP-SOL-04)"
                    value={branchForm.code}
                    onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })}
                    required
                  />
                  <select
                    value={branchForm.branchType}
                    onChange={(e) => setBranchForm({ ...branchForm, branchType: e.target.value })}
                    className="h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                  >
                    <option value="KC">KC (Kantor Cabang)</option>
                    <option value="KCP">KCP (Cabang Pembantu)</option>
                    <option value="KK">KK (Kantor Kas)</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <Input
                    placeholder="Branch Name"
                    value={branchForm.name}
                    onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })}
                    required
                  />
                  <Input
                    placeholder="City"
                    value={branchForm.city}
                    onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })}
                    required
                  />
                </div>
                <Button type="submit" size="sm">
                  Add Branch
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Security Audit Log (Super Admin) */}
      {isSuper && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-mandiri-navy" />
              Security & Operational Audit Logs
            </CardTitle>
            <CardDescription>Latest 50 audited authentication, RBAC, import, export, and mutation events</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Timestamp</th>
                  <th className="py-2 pr-3">Actor</th>
                  <th className="py-2 pr-3">Role</th>
                  <th className="py-2 pr-3">Action</th>
                  <th className="py-2 pr-3">Entity</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 pr-3 whitespace-nowrap">{formatDateID(log.created_at)}</td>
                    <td className="py-2 pr-3 font-medium">{log.actor_username ?? 'system'}</td>
                    <td className="py-2 pr-3">{log.actor_role ?? '—'}</td>
                    <td className="py-2 pr-3 font-mono text-[11px]">{log.action}</td>
                    <td className="py-2 pr-3">{log.entity_type}</td>
                    <td className="py-2">
                      <Badge tone={log.status === 'SUCCESS' ? 'emerald' : 'red'}>{log.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
