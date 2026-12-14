import { z } from 'zod';

export const loginSchema = z.object({
  username: z.string().trim().min(2).max(64),
  password: z.string().min(4).max(128),
});

export const createLeadSchema = z.object({
  cif: z.string().trim().min(4).max(32),
  fullName: z.string().trim().min(2).max(180),
  phone: z.string().trim().max(32).optional().nullable(),
  email: z.string().trim().email().max(160).optional().nullable().or(z.literal('')),
  streamId: z.string().uuid(),
  areaId: z.string().uuid(),
  branchId: z.string().uuid().optional().nullable(),
  picUserId: z.string().uuid().optional().nullable(),
  cardProductId: z.string().uuid().optional().nullable(),
  proposedLimit: z.coerce.number().min(0).max(2_000_000_000).optional().nullable(),
  leadReceivedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  nextAction: z.string().trim().max(255).optional().nullable(),
  nextFollowUpDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

export const updateFollowUpSchema = z.object({
  channel: z.enum([
    'VIP',
    'CAKRA',
    'WL_LIVIN',
    'MKK',
    'SIAGA',
    'PHONE',
    'WHATSAPP',
    'VISIT',
    'EMAIL',
    'BRANCH_DESK',
  ]),
  outcome: z.enum([
    'INTERESTED',
    'CALLBACK_REQUESTED',
    'NOT_INTERESTED',
    'NO_ANSWER',
    'INVALID_CONTACT',
    'DOCS_COLLECTED',
    'SUBMITTED',
  ]),
  newPipelineStatus: z.enum([
    'NEW_LEAD',
    'ASSIGNED',
    'NOT_YET_CONTACTED',
    'CONTACTED',
    'INTERESTED',
    'NOT_INTERESTED',
    'APPLICATION_IN_PROGRESS',
    'APPLICATION_SUBMITTED',
    'UNDER_REVIEW',
    'APPROVED',
    'REJECTED',
    'CANCELLED',
  ]),
  followUpStatus: z
    .enum(['NOT_STARTED', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'UNREACHABLE'])
    .optional(),
  loanId: z.string().trim().max(48).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  nextAction: z.string().trim().max(255).optional().nullable(),
  nextFollowUpDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  cardProductId: z.string().uuid().optional().nullable(),
  proposedLimit: z.coerce.number().min(0).max(2_000_000_000).optional().nullable(),
  rejectionReason: z.string().trim().max(255).optional().nullable(),
});

export const createIncomingSchema = z.object({
  incomingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  areaId: z.string().uuid(),
  branchId: z.string().uuid().optional().nullable(),
  streamId: z.string().uuid(),
  cif: z.string().trim().max(32).optional().nullable(),
  customerName: z.string().trim().min(2).max(180),
  loanId: z.string().trim().max(48).optional().nullable(),
  channel: z.enum(['VIP', 'CAKRA', 'WL_LIVIN', 'MKK', 'SIAGA']),
  cardProductId: z.string().uuid().optional().nullable(),
  proposedLimit: z.coerce.number().min(0).max(2_000_000_000),
  notes: z.string().trim().max(2000).optional().nullable(),
});

export const reconcileIncomingSchema = z.object({
  incomingStatus: z.enum(['SUBMITTED_TO_PEGA', 'ON_PROCESS', 'APPROVED_HO', 'REJECTED_HO', 'CANCELLED']),
  loanId: z.string().trim().max(48).optional().nullable(),
  hoReportDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  approvedLimit: z.coerce.number().min(0).max(2_000_000_000).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

export const bulkLeadUpdateSchema = z.object({
  leadIds: z.array(z.string().uuid()).min(1).max(200),
  action: z.enum(['ASSIGN', 'UPDATE_FOLLOWUP_STATUS']),
  areaId: z.string().uuid().optional(),
  branchId: z.string().uuid().optional().nullable(),
  picUserId: z.string().uuid().optional().nullable(),
  followUpStatus: z
    .enum(['NOT_STARTED', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'UNREACHABLE'])
    .optional(),
  nextAction: z.string().trim().max(255).optional().nullable(),
});

export const updateCardLifecycleSchema = z.object({
  toStatus: z.enum([
    'APPROVED',
    'IN_PRODUCTION',
    'DISPATCHED',
    'DELIVERED',
    'RECEIVED',
    'ACTIVATED',
    'FIRST_TRANSACTION',
    'ACTIVE_TRANSACTING',
  ]),
  remarks: z.string().trim().max(1000).optional().nullable(),
  nextAction: z.string().trim().max(255).optional().nullable(),
  eventDate: z.string().optional(),
});

export const forecastAssumptionsSchema = z.object({
  leadGrowthRate: z.coerce.number().min(-0.5).max(1.5),
  conversionRateDelta: z.coerce.number().min(-0.3).max(0.3),
  activationRateDelta: z.coerce.number().min(-0.3).max(0.3),
  firstTxRateDelta: z.coerce.number().min(-0.3).max(0.3),
  avgSpendMultiplier: z.coerce.number().min(0.5).max(2.0),
  conservativeFactor: z.coerce.number().min(0.5).max(1.0),
  optimisticFactor: z.coerce.number().min(1.0).max(1.8),
  lookbackMonths: z.coerce.number().int().min(1).max(12),
  methodologyNotes: z.string().trim().max(1000).optional().nullable(),
});

export const createUserSchema = z.object({
  employeeId: z.string().trim().min(3).max(32),
  username: z.string().trim().min(3).max(64),
  email: z.string().trim().email().max(160),
  fullName: z.string().trim().min(2).max(150),
  title: z.string().trim().max(120).optional().nullable(),
  password: z.string().min(8).max(128),
  roleCode: z.enum(['SUPER_ADMIN', 'AREA_ADMIN', 'BRANCH_USER']),
  areaId: z.string().uuid().optional().nullable(),
  branchId: z.string().uuid().optional().nullable(),
});
