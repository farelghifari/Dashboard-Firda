import React from 'react';
import { Badge, type BadgeTone } from '@/components/ui/badge';

const PIPELINE_TONE: Record<string, BadgeTone> = {
  NEW_LEAD: 'neutral',
  ASSIGNED: 'blue',
  NOT_YET_CONTACTED: 'amber',
  CONTACTED: 'blue',
  INTERESTED: 'indigo',
  NOT_INTERESTED: 'neutral',
  APPLICATION_IN_PROGRESS: 'indigo',
  APPLICATION_SUBMITTED: 'blue',
  UNDER_REVIEW: 'amber',
  APPROVED: 'emerald',
  REJECTED: 'red',
  CANCELLED: 'neutral',
};

const CARD_TONE: Record<string, BadgeTone> = {
  APPROVED: 'blue',
  IN_PRODUCTION: 'indigo',
  DISPATCHED: 'amber',
  DELIVERED: 'amber',
  RECEIVED: 'amber',
  ACTIVATED: 'blue',
  FIRST_TRANSACTION: 'emerald',
  ACTIVE_TRANSACTING: 'emerald',
};

export function PipelineStatusBadge({ status, label }: { status: string; label?: string }) {
  return <Badge tone={PIPELINE_TONE[status] ?? 'neutral'}>{label ?? status.replace(/_/g, ' ')}</Badge>;
}

export function CardLifecycleBadge({ status }: { status: string }) {
  return <Badge tone={CARD_TONE[status] ?? 'neutral'}>{status.replace(/_/g, ' ')}</Badge>;
}

export function PriorityBadge({ priority }: { priority: string }) {
  const tone: BadgeTone = priority === 'HIGH' ? 'red' : priority === 'MEDIUM' ? 'amber' : 'emerald';
  return <Badge tone={tone}>{priority}</Badge>;
}
