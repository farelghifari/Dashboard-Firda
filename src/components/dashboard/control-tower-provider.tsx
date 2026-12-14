'use client';

import React, { createContext, useContext, useState } from 'react';
import type { SessionUser } from '@/types/domain';

export interface ReferenceData {
  areas: { id: string; code: string; name: string; city: string; head_name: string | null }[];
  branches: { id: string; area_id: string; code: string; name: string; branch_type: string; city: string | null }[];
  streams: {
    id: string;
    code: string;
    name: string;
    short_label: string;
    threshold_metric: string;
    threshold_amount: number;
    reference_card_type: string | null;
    reference_limit: number | null;
  }[];
  products: { id: string; code: string; name: string; tier: string; default_limit: number }[];
  pipelineStatuses: {
    code: string;
    label: string;
    step_order: number;
    category: string;
    is_terminal: boolean;
    color_token: string;
  }[];
  pipelineTransitions: { from_status: string; to_status: string; requires_note: boolean }[];
  reportingPeriods: {
    period_code: string;
    label: string;
    start_date: string;
    end_date: string;
    is_current: boolean;
  }[];
  pics: { id: string; full_name: string; area_id: string | null; branch_id: string | null; role_code: string }[];
}

interface ControlTowerContextValue {
  user: SessionUser;
  reference: ReferenceData;
  period: string;
  setPeriod: (period: string) => void;
  areaId: string;
  setAreaId: (areaId: string) => void;
}

const ControlTowerContext = createContext<ControlTowerContextValue | null>(null);

export function ControlTowerProvider({
  user,
  reference,
  children,
}: {
  user: SessionUser;
  reference: ReferenceData;
  children: React.ReactNode;
}) {
  const defaultPeriod =
    reference.reportingPeriods.find((p) => p.is_current)?.period_code ?? '2026-12';
  const [period, setPeriod] = useState<string>(defaultPeriod);
  const [areaId, setAreaIdState] = useState<string>(
    user.roleCode === 'SUPER_ADMIN' ? 'ALL' : user.areaId ?? 'ALL'
  );

  const setAreaId = (next: string) => {
    if (user.roleCode !== 'SUPER_ADMIN') return; // Enforced UI lock matching server RBAC
    setAreaIdState(next);
  };

  return (
    <ControlTowerContext.Provider
      value={{ user, reference, period, setPeriod, areaId, setAreaId }}
    >
      {children}
    </ControlTowerContext.Provider>
  );
}

export function useControlTower() {
  const ctx = useContext(ControlTowerContext);
  if (!ctx) {
    throw new Error('useControlTower must be used inside ControlTowerProvider');
  }
  return ctx;
}
