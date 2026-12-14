'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Clock, PhoneCall } from 'lucide-react';
import { useControlTower } from '@/components/dashboard/control-tower-provider';
import { PriorityBadge } from '@/components/dashboard/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { PriorityActionItem } from '@/types/domain';

export default function FollowUpsPage() {
  const { areaId, reference } = useControlTower();
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [items, setItems] = useState<PriorityActionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeLead, setActiveLead] = useState<PriorityActionItem | null>(null);
  const [channel, setChannel] = useState('VIP');
  const [outcome, setOutcome] = useState('INTERESTED');
  const [newStatus, setNewStatus] = useState('CONTACTED');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: '100' });
      if (areaId && areaId !== 'ALL') qs.set('areaId', areaId);
      if (priorityFilter !== 'ALL') qs.set('priority', priorityFilter);
      const res = await fetch(`/api/bi/actions?${qs.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setItems(json.items ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [areaId, priorityFilter]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  async function handleQuickFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!activeLead) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/acquisition/${activeLead.entityId}/followup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          outcome,
          newPipelineStatus: newStatus,
          notes,
          nextAction: 'Follow-up logged from Priority Queue',
        }),
      });
      if (res.ok) {
        setActiveLead(null);
        setNotes('');
        loadQueue();
      }
    } finally {
      setSaving(false);
    }
  }

  async function markResolved(item: PriorityActionItem) {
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
    loadQueue();
  }

  const highCount = items.filter((i) => i.priority === 'HIGH').length;
  const medCount = items.filter((i) => i.priority === 'MEDIUM').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Follow-up Management & Priority Queue
          </h1>
          <p className="text-xs text-slate-500">
            Prioritized operational tasks generated from live SLA & card activation rules
          </p>
        </div>
        <div className="flex items-center gap-2">
          {(['ALL', 'HIGH', 'MEDIUM'] as const).map((p) => (
            <Button
              key={p}
              size="sm"
              variant={priorityFilter === p ? 'default' : 'outline'}
              onClick={() => setPriorityFilter(p)}
            >
              {p === 'ALL'
                ? `All (${items.length})`
                : p === 'HIGH'
                ? `High Priority (${highCount})`
                : `Medium (${medCount})`}
            </Button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="h-24 bg-slate-200 rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card className="p-10 text-center">
          <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-800">All Priority Actions Cleared</p>
          <p className="text-xs text-slate-500 mt-1">
            No overdue leads or stalled card activations match the current filter.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card key={item.id} className="p-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <PriorityBadge priority={item.priority} />
                    <Link
                      href={`/customers/${item.customerId}`}
                      className="text-sm font-semibold text-mandiri-navy hover:underline"
                    >
                      {item.customerName}
                    </Link>
                    <span className="text-xs text-slate-400">
                      {item.customerCif} · {item.referenceCode}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600">
                      <Clock className="h-3 w-3" /> {item.agingDays}d aging
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-800">{item.issue}</p>
                  <p className="text-xs text-slate-500">
                    Area: <strong className="text-slate-700">{item.areaName}</strong>
                    {item.branchName ? ` · ${item.branchName}` : ''} · PIC:{' '}
                    <strong className="text-slate-700">{item.picName}</strong> · Next:{' '}
                    {item.recommendedAction}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {item.entityType === 'LEAD' ? (
                    <Button size="sm" onClick={() => setActiveLead(item)}>
                      <PhoneCall className="h-3.5 w-3.5 mr-1" />
                      Log Follow-up
                    </Button>
                  ) : (
                    <Link href={item.actionUrl}>
                      <Button size="sm">Update Card</Button>
                    </Link>
                  )}
                  <Button size="sm" variant="outline" onClick={() => markResolved(item)}>
                    Resolve
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {activeLead && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <Card className="w-full max-w-md shadow-panel">
            <CardHeader>
              <CardTitle>Quick Follow-up Log</CardTitle>
              <CardDescription>
                {activeLead.customerName} · {activeLead.referenceCode}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleQuickFollowUp} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value)}
                    className="h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                  >
                    <option value="VIP">VIP (1/2/3/4/6)</option>
                    <option value="CAKRA">CAKRA</option>
                    <option value="WL_LIVIN">WL LIVIN</option>
                    <option value="MKK">MKK</option>
                    <option value="SIAGA">SIAGA</option>
                  </select>
                  <select
                    value={outcome}
                    onChange={(e) => setOutcome(e.target.value)}
                    className="h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                  >
                    <option value="INTERESTED">Interested</option>
                    <option value="CALLBACK_REQUESTED">Callback Requested</option>
                    <option value="DOCS_COLLECTED">Docs Collected</option>
                    <option value="NO_ANSWER">No Answer</option>
                    <option value="NOT_INTERESTED">Not Interested</option>
                  </select>
                </div>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  className="w-full h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                >
                  {reference.pipelineStatuses.map((ps) => (
                    <option key={ps.code} value={ps.code}>
                      {ps.label}
                    </option>
                  ))}
                </select>
                <Input
                  placeholder="Call summary / customer feedback"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  required
                />
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setActiveLead(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? 'Saving...' : 'Save Follow-up'}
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
