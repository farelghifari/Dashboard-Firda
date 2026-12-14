export type RoleCode = 'SUPER_ADMIN' | 'AREA_ADMIN' | 'BRANCH_USER';

export interface SessionUser {
  id: string;
  employeeId: string;
  username: string;
  email: string;
  fullName: string;
  title: string | null;
  roleCode: RoleCode;
  roleName: string;
  regionId: string;
  regionName: string;
  areaId: string | null;
  areaCode: string | null;
  areaName: string | null;
  branchId: string | null;
  branchCode: string | null;
  branchName: string | null;
  permissions: string[];
}

export type PipelineStatusCode =
  | 'NEW_LEAD'
  | 'ASSIGNED'
  | 'NOT_YET_CONTACTED'
  | 'CONTACTED'
  | 'INTERESTED'
  | 'NOT_INTERESTED'
  | 'APPLICATION_IN_PROGRESS'
  | 'APPLICATION_SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED';

export type CardLifecycleStatus =
  | 'APPROVED'
  | 'IN_PRODUCTION'
  | 'DISPATCHED'
  | 'DELIVERED'
  | 'RECEIVED'
  | 'ACTIVATED'
  | 'FIRST_TRANSACTION'
  | 'ACTIVE_TRANSACTING';

export type FollowUpStatus =
  | 'NOT_STARTED'
  | 'SCHEDULED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'UNREACHABLE';

export type PriorityLevel = 'HIGH' | 'MEDIUM' | 'LOW';

export interface DashboardFilterParams {
  period: string;
  areaId?: string | null;
  branchId?: string | null;
  streamId?: string | null;
  picUserId?: string | null;
  pipelineStatus?: string | null;
}

export interface PriorityActionItem {
  id: string;
  ruleCode: string;
  entityType: 'LEAD' | 'APPLICATION' | 'CREDIT_CARD';
  entityId: string;
  referenceCode: string;
  customerId: string;
  customerName: string;
  customerCif: string;
  areaId: string;
  areaName: string;
  branchName: string | null;
  picName: string | null;
  issue: string;
  priority: PriorityLevel;
  recommendedAction: string;
  agingDays: number;
  dueDate: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'DISMISSED';
  actionUrl: string;
}

export interface BusinessInsightItem {
  id: string;
  domain: 'ACQUISITION' | 'TRANSACTION';
  severity: PriorityLevel;
  title: string;
  metricLabel: string;
  metricValue: string;
  description: string;
  recommendedAction: string;
  drilldownUrl: string;
}
