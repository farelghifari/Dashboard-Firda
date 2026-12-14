import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export function KpiCard({
  label,
  value,
  subtext,
  targetLabel,
  tone = 'default',
  onClick,
  icon,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  targetLabel?: string;
  tone?: 'default' | 'emerald' | 'amber' | 'red' | 'blue';
  onClick?: () => void;
  icon?: React.ReactNode;
}) {
  const accentBorder =
    tone === 'emerald'
      ? 'border-l-4 border-l-emerald-600'
      : tone === 'amber'
      ? 'border-l-4 border-l-amber-500'
      : tone === 'red'
      ? 'border-l-4 border-l-red-600'
      : tone === 'blue'
      ? 'border-l-4 border-l-mandiri-blue'
      : '';

  return (
    <Card
      onClick={onClick}
      className={cn(
        'p-4 transition-all',
        accentBorder,
        onClick && 'cursor-pointer hover:border-mandiri-blue/50 hover:shadow-panel'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        {icon ? <span className="text-slate-400">{icon}</span> : onClick ? <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" /> : null}
      </div>
      <div className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
        {value}
      </div>
      {(subtext || targetLabel) && (
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
          <span className="truncate">{subtext}</span>
          {targetLabel && <span className="shrink-0 font-medium text-slate-600 tabular-nums">{targetLabel}</span>}
        </div>
      )}
    </Card>
  );
}
