import { query, queryOne, withTransaction } from '@/lib/db/pool';
import {
  AuthorizationError,
  assertRecordInScope,
  resolveOrgScope,
} from '@/lib/permissions/rbac';
import { safePct } from '@/lib/utils';
import { maskEmail, maskPhone } from '@/lib/utils/masking';
import type { SessionUser } from '@/types/domain';

export interface LeadQueryFilters {
  period?: string;
  areaId?: string | null;
  branchId?: string | null;
  streamId?: string | null;
  picUserId?: string | null;
  pipelineStatus?: string | null;
  followUpStatus?: string | null;
  search?: string | null;
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}

export async function getAcquisitionAnalytics(
  user: SessionUser,
  filters: { period: string; areaId?: string | null; branchId?: string | null; streamId?: string | null }
) {
  const scope = resolveOrgScope(user, filters.areaId ?? null, filters.branchId ?? null);
  const periodParam = filters.period === 'ALL' ? null : filters.period;
  const streamParam = filters.streamId && filters.streamId !== 'ALL' ? filters.streamId : null;

  const [kpiRes, carryOverRes, byStreamRes, byAreaRes, byBranchRes, agingRes, pipelineRes, trendRes, targetRes] =
    await Promise.all([
      query<{
        unique_customers: string;
        total_leads: string;
        new_this_month: string;
        not_assigned: string;
        not_followed_up: string;
        already_contacted: string;
        interested_leads: string;
        apps_in_progress: string;
        apps_submitted: string;
        apps_approved: string;
        apps_rejected: string;
        apps_pending: string;
        total_applications: string;
      }>(
        `SELECT
            COUNT(DISTINCT l.customer_id)::text AS unique_customers,
            COUNT(*)::text AS total_leads,
            COUNT(*) FILTER (WHERE l.reporting_period = COALESCE($1::text, '2026-12'))::text AS new_this_month,
            COUNT(*) FILTER (WHERE l.pic_user_id IS NULL)::text AS not_assigned,
            COUNT(*) FILTER (WHERE l.follow_up_status = 'NOT_STARTED')::text AS not_followed_up,
            COUNT(*) FILTER (WHERE l.follow_up_status <> 'NOT_STARTED')::text AS already_contacted,
            COUNT(*) FILTER (WHERE l.pipeline_status = 'INTERESTED')::text AS interested_leads,
            COUNT(*) FILTER (WHERE l.pipeline_status = 'APPLICATION_IN_PROGRESS')::text AS apps_in_progress,
            COUNT(*) FILTER (WHERE l.pipeline_status = 'APPLICATION_SUBMITTED')::text AS apps_submitted,
            COUNT(*) FILTER (WHERE l.pipeline_status = 'APPROVED')::text AS apps_approved,
            COUNT(*) FILTER (WHERE l.pipeline_status = 'REJECTED')::text AS apps_rejected,
            COUNT(*) FILTER (WHERE l.pipeline_status IN ('APPLICATION_SUBMITTED','UNDER_REVIEW'))::text AS apps_pending,
            COUNT(*) FILTER (WHERE l.pipeline_status IN ('APPLICATION_IN_PROGRESS','APPLICATION_SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED'))::text AS total_applications
         FROM leads l
         WHERE l.deleted_at IS NULL
           AND ($1::text IS NULL OR l.reporting_period = $1::text)
           AND ($2::uuid IS NULL OR l.area_id = $2::uuid)
           AND ($3::uuid IS NULL OR l.branch_id = $3::uuid)
           AND ($4::uuid IS NULL OR l.stream_id = $4::uuid)`,
        [periodParam, scope.areaId, scope.branchId, streamParam]
      ),
      queryOne<{ carry_over_count: string }>(
        `SELECT COUNT(*)::text AS carry_over_count
         FROM leads l
         WHERE l.deleted_at IS NULL
           AND $1::text IS NOT NULL
           AND l.reporting_period < $1::text
           AND l.follow_up_status = 'NOT_STARTED'
           AND l.pipeline_status NOT IN ('APPROVED','REJECTED','CANCELLED','NOT_INTERESTED')
           AND ($2::uuid IS NULL OR l.area_id = $2::uuid)
           AND ($3::uuid IS NULL OR l.branch_id = $3::uuid)
           AND ($4::uuid IS NULL OR l.stream_id = $4::uuid)`,
        [periodParam, scope.areaId, scope.branchId, streamParam]
      ),
      query<{ stream_id: string; name: string; leads: string; contacted: string; approved: string }>(
        `SELECT s.id AS stream_id, s.short_label AS name,
                COUNT(l.id)::text AS leads,
                COUNT(l.id) FILTER (WHERE l.follow_up_status <> 'NOT_STARTED')::text AS contacted,
                COUNT(l.id) FILTER (WHERE l.pipeline_status = 'APPROVED')::text AS approved
         FROM acquisition_streams s
         LEFT JOIN leads l ON l.stream_id = s.id AND l.deleted_at IS NULL
           AND ($1::text IS NULL OR l.reporting_period = $1::text)
           AND ($2::uuid IS NULL OR l.area_id = $2::uuid)
           AND ($3::uuid IS NULL OR l.branch_id = $3::uuid)
         WHERE s.is_active = TRUE
         GROUP BY s.id, s.short_label, s.display_order
         ORDER BY s.display_order`,
        [periodParam, scope.areaId, scope.branchId]
      ),
      query<{ area_id: string; name: string; leads: string; contacted: string; approved: string; target_leads: string; target_approved: string }>(
        `SELECT a.id AS area_id, a.name,
                COALESCE(ld.leads, 0)::text AS leads,
                COALESCE(ld.contacted, 0)::text AS contacted,
                COALESCE(ld.approved, 0)::text AS approved,
                COALESCE(mt.target_leads, 0)::text AS target_leads,
                COALESCE(mt.target_approved, 0)::text AS target_approved
         FROM areas a
         LEFT JOIN (
           SELECT area_id,
                  COUNT(*) AS leads,
                  COUNT(*) FILTER (WHERE follow_up_status <> 'NOT_STARTED') AS contacted,
                  COUNT(*) FILTER (WHERE pipeline_status = 'APPROVED') AS approved
           FROM leads
           WHERE deleted_at IS NULL
             AND ($1::text IS NULL OR reporting_period = $1::text)
             AND ($3::uuid IS NULL OR stream_id = $3::uuid)
           GROUP BY area_id
         ) ld ON ld.area_id = a.id
         LEFT JOIN (
           SELECT area_id, SUM(target_leads) AS target_leads, SUM(target_approved_cards) AS target_approved
           FROM monthly_targets
           WHERE ($1::text IS NULL OR reporting_period = $1::text)
           GROUP BY area_id
         ) mt ON mt.area_id = a.id
         WHERE a.deleted_at IS NULL AND ($2::uuid IS NULL OR a.id = $2::uuid)
         ORDER BY COALESCE(ld.leads, 0) DESC`,
        [periodParam, scope.areaId, streamParam]
      ),
      query<{ branch_id: string; name: string; area_name: string; leads: string; approved: string }>(
        `SELECT b.id AS branch_id, b.name, a.name AS area_name,
                COUNT(l.id)::text AS leads,
                COUNT(l.id) FILTER (WHERE l.pipeline_status = 'APPROVED')::text AS approved
         FROM branches b
         JOIN areas a ON a.id = b.area_id
         LEFT JOIN leads l ON l.branch_id = b.id AND l.deleted_at IS NULL
           AND ($1::text IS NULL OR l.reporting_period = $1::text)
           AND ($4::uuid IS NULL OR l.stream_id = $4::uuid)
         WHERE b.deleted_at IS NULL
           AND ($2::uuid IS NULL OR b.area_id = $2::uuid)
           AND ($3::uuid IS NULL OR b.id = $3::uuid)
         GROUP BY b.id, b.name, a.name
         ORDER BY COUNT(l.id) FILTER (WHERE l.pipeline_status = 'APPROVED') DESC, COUNT(l.id) DESC
         LIMIT 12`,
        [periodParam, scope.areaId, scope.branchId, streamParam]
      ),
      query<{ bucket: string; count: string }>(
        `SELECT bucket, COUNT(*)::text AS count
         FROM (
           SELECT CASE
             WHEN (DATE '2026-12-13' - lead_received_date) <= 3 THEN '0-3 Days'
             WHEN (DATE '2026-12-13' - lead_received_date) <= 7 THEN '4-7 Days'
             WHEN (DATE '2026-12-13' - lead_received_date) <= 14 THEN '8-14 Days'
             ELSE '15+ Days'
           END AS bucket
           FROM leads
           WHERE deleted_at IS NULL
             AND pipeline_status NOT IN ('APPROVED','REJECTED','CANCELLED','NOT_INTERESTED')
             AND ($1::text IS NULL OR reporting_period = $1::text)
             AND ($2::uuid IS NULL OR area_id = $2::uuid)
             AND ($3::uuid IS NULL OR branch_id = $3::uuid)
             AND ($4::uuid IS NULL OR stream_id = $4::uuid)
         ) sub
         GROUP BY bucket`,
        [periodParam, scope.areaId, scope.branchId, streamParam]
      ),
      query<{ code: string; label: string; count: string }>(
        `SELECT ps.code, ps.label, COUNT(l.id)::text AS count
         FROM pipeline_statuses ps
         LEFT JOIN leads l ON l.pipeline_status = ps.code AND l.deleted_at IS NULL
           AND ($1::text IS NULL OR l.reporting_period = $1::text)
           AND ($2::uuid IS NULL OR l.area_id = $2::uuid)
           AND ($3::uuid IS NULL OR l.branch_id = $3::uuid)
           AND ($4::uuid IS NULL OR l.stream_id = $4::uuid)
         WHERE ps.is_active = TRUE
         GROUP BY ps.code, ps.label, ps.step_order
         ORDER BY ps.step_order`,
        [periodParam, scope.areaId, scope.branchId, streamParam]
      ),
      query<{ period: string; label: string; leads: string; carry_over: string; submitted: string; approved: string }>(
        `SELECT rp.period_code AS period, rp.label,
                COUNT(l.id)::text AS leads,
                (
                  SELECT COUNT(*)
                  FROM leads lc
                  WHERE lc.deleted_at IS NULL
                    AND lc.reporting_period < rp.period_code
                    AND lc.follow_up_status = 'NOT_STARTED'
                    AND lc.pipeline_status NOT IN ('APPROVED','REJECTED','CANCELLED','NOT_INTERESTED')
                    AND ($1::uuid IS NULL OR lc.area_id = $1::uuid)
                    AND ($2::uuid IS NULL OR lc.branch_id = $2::uuid)
                    AND ($3::uuid IS NULL OR lc.stream_id = $3::uuid)
                )::text AS carry_over,
                COUNT(l.id) FILTER (WHERE l.pipeline_status IN ('APPLICATION_SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED'))::text AS submitted,
                COUNT(l.id) FILTER (WHERE l.pipeline_status = 'APPROVED')::text AS approved
         FROM reporting_periods rp
         LEFT JOIN leads l ON l.reporting_period = rp.period_code AND l.deleted_at IS NULL
           AND ($1::uuid IS NULL OR l.area_id = $1::uuid)
           AND ($2::uuid IS NULL OR l.branch_id = $2::uuid)
           AND ($3::uuid IS NULL OR l.stream_id = $3::uuid)
         GROUP BY rp.period_code, rp.label
         ORDER BY rp.period_code ASC`,
        [scope.areaId, scope.branchId, streamParam]
      ),
      query<{ target_leads: string; target_approved: string }>(
        `SELECT COALESCE(SUM(target_leads), 0)::text AS target_leads,
                COALESCE(SUM(target_approved_cards), 0)::text AS target_approved
         FROM monthly_targets
         WHERE ($1::text IS NULL OR reporting_period = $1::text)
           AND ($2::uuid IS NULL OR area_id = $2::uuid)`,
        [periodParam, scope.areaId]
      ),
    ]);

  const k = kpiRes.rows[0];
  const totalLeads = Number(k?.total_leads ?? 0);
  const carryOverUnfollowedLeads = Number(carryOverRes?.carry_over_count ?? 0);
  const accumulatedLeadPool = totalLeads + carryOverUnfollowedLeads;
  const alreadyContacted = Number(k?.already_contacted ?? 0);
  const notFollowedUp = Number(k?.not_followed_up ?? 0);
  const appsApproved = Number(k?.apps_approved ?? 0);
  const appsRejected = Number(k?.apps_rejected ?? 0);
  const decided = appsApproved + appsRejected;

  const agingOrder = ['0-3 Days', '4-7 Days', '8-14 Days', '15+ Days'];
  const agingMap = new Map(agingRes.rows.map((r) => [r.bucket, Number(r.count)]));

  return {
    kpis: {
      uniqueCustomers: Number(k?.unique_customers ?? 0),
      totalLeads,
      carryOverUnfollowedLeads,
      accumulatedLeadPool,
      totalApplications: Number(k?.total_applications ?? 0),
      newLeadsThisMonth: Number(k?.new_this_month ?? 0),
      leadsNotAssigned: Number(k?.not_assigned ?? 0),
      leadsNotFollowedUp: notFollowedUp,
      leadsAlreadyContacted: alreadyContacted,
      interestedLeads: Number(k?.interested_leads ?? 0),
      appsInProgress: Number(k?.apps_in_progress ?? 0),
      appsSubmitted: Number(k?.apps_submitted ?? 0),
      approvedApps: appsApproved,
      rejectedApps: appsRejected,
      pendingApps: Number(k?.apps_pending ?? 0),
      totalAcquisitions: appsApproved,
      conversionRate: safePct(appsApproved, totalLeads),
      approvalRate: safePct(appsApproved, decided),
      rejectionRate: safePct(appsRejected, decided),
      followUpCompletionRate: safePct(alreadyContacted, totalLeads),
      remainingLeadsToFollowUp: notFollowedUp,
      targetLeads: Number(targetRes.rows[0]?.target_leads ?? 0),
      targetApproved: Number(targetRes.rows[0]?.target_approved ?? 0),
    },
    byStream: byStreamRes.rows.map((r) => ({
      streamId: r.stream_id,
      name: r.name,
      leads: Number(r.leads),
      contacted: Number(r.contacted),
      approved: Number(r.approved),
      conversionRate: safePct(Number(r.approved), Number(r.leads)),
      followUpRate: safePct(Number(r.contacted), Number(r.leads)),
    })),
    byArea: byAreaRes.rows.map((r) => ({
      areaId: r.area_id,
      name: r.name,
      leads: Number(r.leads),
      contacted: Number(r.contacted),
      approved: Number(r.approved),
      targetLeads: Number(r.target_leads),
      targetApproved: Number(r.target_approved),
      conversionRate: safePct(Number(r.approved), Number(r.leads)),
      followUpRate: safePct(Number(r.contacted), Number(r.leads)),
    })),
    byBranch: byBranchRes.rows.map((r) => ({
      branchId: r.branch_id,
      name: r.name,
      areaName: r.area_name,
      leads: Number(r.leads),
      approved: Number(r.approved),
      conversionRate: safePct(Number(r.approved), Number(r.leads)),
    })),
    leadAging: agingOrder.map((bucket) => ({
      bucket,
      count: agingMap.get(bucket) ?? 0,
    })),
    pipelineDistribution: pipelineRes.rows.map((r) => ({
      code: r.code,
      label: r.label,
      count: Number(r.count),
    })),
    monthlyTrend: trendRes.rows.map((r) => ({
      period: r.period,
      label: r.label,
      leads: Number(r.leads),
      carryOver: Number(r.carry_over),
      totalPool: Number(r.leads) + Number(r.carry_over),
      submitted: Number(r.submitted),
      approved: Number(r.approved),
    })),
  };
}

export async function listLeads(user: SessionUser, filters: LeadQueryFilters) {
  const scope = resolveOrgScope(user, filters.areaId ?? null, filters.branchId ?? null);
  const periodParam = !filters.period || filters.period === 'ALL' ? null : filters.period;
  const streamParam = filters.streamId && filters.streamId !== 'ALL' ? filters.streamId : null;
  const picParam = filters.picUserId && filters.picUserId !== 'ALL' ? filters.picUserId : null;
  const statusParam = filters.pipelineStatus && filters.pipelineStatus !== 'ALL' ? filters.pipelineStatus : null;
  const followUpParam = filters.followUpStatus && filters.followUpStatus !== 'ALL' ? filters.followUpStatus : null;
  const searchParam = filters.search?.trim() ? `%${filters.search.trim().toLowerCase()}%` : null;

  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 20));
  const offset = (page - 1) * pageSize;

  const sortColMap: Record<string, string> = {
    lead_received_date: 'l.lead_received_date',
    customer_name: 'c.full_name',
    pipeline_status: 'ps.step_order',
    proposed_limit: 'l.proposed_limit',
    next_follow_up_date: 'l.next_follow_up_date',
  };
  const sortCol = sortColMap[filters.sortBy ?? ''] ?? 'l.lead_received_date';
  const sortDir = filters.sortDir === 'asc' ? 'ASC' : 'DESC';

  const countRes = await queryOne<{ total: string }>(
    `SELECT COUNT(*)::text AS total
     FROM leads l
     JOIN customers c ON c.id = l.customer_id
     WHERE l.deleted_at IS NULL
       AND ($1::text IS NULL OR l.reporting_period = $1::text)
       AND ($2::uuid IS NULL OR l.area_id = $2::uuid)
       AND ($3::uuid IS NULL OR l.branch_id = $3::uuid)
       AND ($4::uuid IS NULL OR l.stream_id = $4::uuid)
       AND ($5::uuid IS NULL OR l.pic_user_id = $5::uuid)
       AND ($6::text IS NULL OR l.pipeline_status = $6::text)
       AND ($7::text IS NULL OR l.follow_up_status = $7::text)
       AND ($8::text IS NULL OR LOWER(c.full_name) LIKE $8 OR LOWER(c.cif) LIKE $8 OR LOWER(l.lead_code) LIKE $8 OR LOWER(COALESCE(l.loan_id, '')) LIKE $8)`,
    [periodParam, scope.areaId, scope.branchId, streamParam, picParam, statusParam, followUpParam, searchParam]
  );

  const { rows } = await query<{
    id: string;
    lead_code: string;
    customer_id: string;
    cif: string;
    customer_name: string;
    phone: string | null;
    email: string | null;
    stream_id: string;
    stream_name: string;
    area_id: string;
    area_name: string;
    branch_id: string | null;
    branch_name: string | null;
    pic_user_id: string | null;
    pic_name: string | null;
    lead_received_date: string;
    follow_up_date: string | null;
    last_follow_up_date: string | null;
    follow_up_status: string;
    pipeline_status: string;
    pipeline_label: string;
    pipeline_color: string;
    credit_card_type: string | null;
    proposed_limit: string | null;
    loan_id: string | null;
    application_ref: string | null;
    application_submission_date: string | null;
    approval_date: string | null;
    notes: string | null;
    next_action: string | null;
    next_follow_up_date: string | null;
    reporting_period: string;
    aging_days: number;
  }>(
    `SELECT
        l.id, l.lead_code, l.customer_id, c.cif, c.full_name AS customer_name,
        c.phone, c.email,
        l.stream_id, s.short_label AS stream_name,
        l.area_id, a.name AS area_name,
        l.branch_id, b.name AS branch_name,
        l.pic_user_id, l.pic_name,
        l.lead_received_date::text,
        l.follow_up_date::text,
        l.last_follow_up_date::text,
        l.follow_up_status,
        l.pipeline_status,
        ps.label AS pipeline_label,
        ps.color_token AS pipeline_color,
        l.credit_card_type,
        l.proposed_limit::text,
        l.loan_id,
        l.application_ref,
        l.application_submission_date::text,
        l.approval_date::text,
        l.notes,
        l.next_action,
        l.next_follow_up_date::text,
        l.reporting_period,
        (DATE '2026-12-13' - l.lead_received_date)::int AS aging_days
     FROM leads l
     JOIN customers c ON c.id = l.customer_id
     JOIN acquisition_streams s ON s.id = l.stream_id
     JOIN areas a ON a.id = l.area_id
     LEFT JOIN branches b ON b.id = l.branch_id
     JOIN pipeline_statuses ps ON ps.code = l.pipeline_status
     WHERE l.deleted_at IS NULL
       AND ($1::text IS NULL OR l.reporting_period = $1::text)
       AND ($2::uuid IS NULL OR l.area_id = $2::uuid)
       AND ($3::uuid IS NULL OR l.branch_id = $3::uuid)
       AND ($4::uuid IS NULL OR l.stream_id = $4::uuid)
       AND ($5::uuid IS NULL OR l.pic_user_id = $5::uuid)
       AND ($6::text IS NULL OR l.pipeline_status = $6::text)
       AND ($7::text IS NULL OR l.follow_up_status = $7::text)
       AND ($8::text IS NULL OR LOWER(c.full_name) LIKE $8 OR LOWER(c.cif) LIKE $8 OR LOWER(l.lead_code) LIKE $8 OR LOWER(COALESCE(l.loan_id, '')) LIKE $8)
     ORDER BY ${sortCol} ${sortDir}, l.created_at DESC
     LIMIT $9 OFFSET $10`,
    [periodParam, scope.areaId, scope.branchId, streamParam, picParam, statusParam, followUpParam, searchParam, pageSize, offset]
  );

  return {
    total: Number(countRes?.total ?? 0),
    page,
    pageSize,
    items: rows.map((r) => ({
      ...r,
      phoneMasked: maskPhone(r.phone),
      emailMasked: maskEmail(r.email),
      phone: undefined,
      email: undefined,
      proposed_limit: r.proposed_limit ? Number(r.proposed_limit) : null,
    })),
  };
}

export async function createLead(
  user: SessionUser,
  input: {
    cif: string;
    fullName: string;
    phone?: string | null;
    email?: string | null;
    streamId: string;
    areaId: string;
    branchId?: string | null;
    picUserId?: string | null;
    cardProductId?: string | null;
    proposedLimit?: number | null;
    leadReceivedDate?: string;
    nextAction?: string | null;
    nextFollowUpDate?: string | null;
    notes?: string | null;
  }
) {
  const scope = resolveOrgScope(user, input.areaId, input.branchId ?? null);
  const effectiveAreaId = scope.areaId ?? input.areaId;
  const effectiveBranchId = scope.branchId ?? input.branchId ?? null;

  return withTransaction(async (client) => {
    const regRow = await client.query<{ region_id: string }>(
      `SELECT region_id FROM areas WHERE id = $1 AND deleted_at IS NULL`,
      [effectiveAreaId]
    );
    if (!regRow.rows[0]) {
      throw new AuthorizationError('Invalid Area selected.', 400);
    }
    const regionId = regRow.rows[0].region_id;

    // Upsert unified customer by CIF (avoid duplicate customer records!)
    let customerId: string;
    const existingCust = await client.query<{ id: string }>(
      `SELECT id FROM customers WHERE cif = $1`,
      [input.cif]
    );
    if (existingCust.rows[0]) {
      customerId = existingCust.rows[0].id;
    } else {
      const insCust = await client.query<{ id: string }>(
        `INSERT INTO customers (cif, full_name, phone, email, region_id, area_id, branch_id, pic_user_id, lifecycle_stage)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'LEAD')
         RETURNING id`,
        [
          input.cif,
          input.fullName,
          input.phone ?? null,
          input.email || null,
          regionId,
          effectiveAreaId,
          effectiveBranchId,
          input.picUserId ?? user.id,
        ]
      );
      customerId = insCust.rows[0].id;
    }

    let cardType = 'Mandiri Gold';
    let defaultLimit = 15_000_000;
    if (input.cardProductId) {
      const prod = await client.query<{ name: string; default_limit: string }>(
        `SELECT name, default_limit::text FROM credit_card_products WHERE id = $1`,
        [input.cardProductId]
      );
      if (prod.rows[0]) {
        cardType = prod.rows[0].name;
        defaultLimit = Number(prod.rows[0].default_limit);
      }
    }

    let picName: string | null = null;
    const effectivePicId = input.picUserId ?? (user.roleCode !== 'SUPER_ADMIN' ? user.id : null);
    if (effectivePicId) {
      const u = await client.query<{ full_name: string }>(`SELECT full_name FROM users WHERE id = $1`, [effectivePicId]);
      picName = u.rows[0]?.full_name ?? null;
    }

    const receivedDate = input.leadReceivedDate ?? '2026-12-13';
    const reportingPeriod = receivedDate.slice(0, 7);
    const leadCode = `LD-R7-${Date.now().toString(36).toUpperCase()}`;
    const initialStatus = effectivePicId ? 'ASSIGNED' : 'NEW_LEAD';

    const leadRes = await client.query<{ id: string; lead_code: string }>(
      `INSERT INTO leads (
          lead_code, customer_id, stream_id, region_id, area_id, branch_id,
          pic_user_id, pic_name, lead_received_date, assigned_at,
          follow_up_status, pipeline_status, card_product_id, credit_card_type,
          proposed_limit, notes, next_action, next_follow_up_date, reporting_period
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'NOT_STARTED',$11,$12,$13,$14,$15,$16,$17,$18)
       RETURNING id, lead_code`,
      [
        leadCode,
        customerId,
        input.streamId,
        regionId,
        effectiveAreaId,
        effectiveBranchId,
        effectivePicId,
        picName,
        receivedDate,
        effectivePicId ? new Date().toISOString() : null,
        initialStatus,
        input.cardProductId ?? null,
        cardType,
        input.proposedLimit ?? defaultLimit,
        input.notes ?? null,
        input.nextAction ?? 'Initial RM outreach call',
        input.nextFollowUpDate ?? null,
        reportingPeriod,
      ]
    );

    const leadId = leadRes.rows[0].id;
    await client.query(
      `INSERT INTO lead_status_history (lead_id, from_status, to_status, changed_by, remarks)
       VALUES ($1, NULL, $2, $3, 'Lead created via Control Tower')`,
      [leadId, initialStatus, user.id]
    );

    return { id: leadId, leadCode: leadRes.rows[0].lead_code, customerId };
  });
}

export async function logLeadFollowUpAndUpdatePipeline(
  user: SessionUser,
  leadId: string,
  input: {
    channel: string;
    outcome: string;
    newPipelineStatus: string;
    followUpStatus?: string;
    loanId?: string | null;
    notes?: string | null;
    nextAction?: string | null;
    nextFollowUpDate?: string | null;
    cardProductId?: string | null;
    proposedLimit?: number | null;
    rejectionReason?: string | null;
  }
) {
  return withTransaction(async (client) => {
    const leadRes = await client.query<{
      id: string;
      customer_id: string;
      stream_id: string;
      region_id: string;
      area_id: string;
      branch_id: string | null;
      pic_user_id: string | null;
      pipeline_status: string;
      card_product_id: string | null;
      credit_card_type: string | null;
      proposed_limit: string | null;
      loan_id: string | null;
      application_ref: string | null;
      reporting_period: string;
    }>(
      `SELECT id, customer_id, stream_id, region_id, area_id, branch_id, pic_user_id,
              pipeline_status, card_product_id, credit_card_type, proposed_limit::text,
              loan_id, application_ref, reporting_period
       FROM leads WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
      [leadId]
    );

    const lead = leadRes.rows[0];
    if (!lead) {
      throw new AuthorizationError('Lead not found.', 404);
    }

    assertRecordInScope(user, lead.area_id, lead.branch_id);

    const effectiveFollowUpStatus =
      input.followUpStatus ??
      (['APPROVED', 'REJECTED', 'CANCELLED', 'NOT_INTERESTED'].includes(input.newPipelineStatus)
        ? 'COMPLETED'
        : input.outcome === 'NO_ANSWER' || input.outcome === 'INVALID_CONTACT'
        ? 'UNREACHABLE'
        : 'IN_PROGRESS');

    const nowDate = '2026-12-14';
    let appRef = lead.application_ref;
    let loanId = input.loanId?.trim() || lead.loan_id;
    const isAppStage = [
      'APPLICATION_IN_PROGRESS',
      'APPLICATION_SUBMITTED',
      'UNDER_REVIEW',
      'APPROVED',
      'REJECTED',
    ].includes(input.newPipelineStatus);

    if (isAppStage && !appRef) {
      appRef = `APP-R7-${Date.now().toString(36).toUpperCase()}`;
    }
    if (isAppStage && !loanId) {
      loanId = `PEGA-R7-${Date.now().toString().slice(-7)}`;
    }

    const effectiveLimit = input.proposedLimit ?? (lead.proposed_limit ? Number(lead.proposed_limit) : 20_000_000);
    const effectiveCardType = lead.credit_card_type ?? 'Mandiri Gold';

    await client.query(
      `UPDATE leads SET
          pipeline_status = $2,
          follow_up_status = $3,
          follow_up_date = COALESCE(follow_up_date, $4::date),
          last_follow_up_date = NOW(),
          pic_user_id = COALESCE(pic_user_id, $5),
          pic_name = COALESCE(pic_name, $6),
          notes = COALESCE($7, notes),
          next_action = COALESCE($8, next_action),
          next_follow_up_date = $9,
          application_ref = $10,
          loan_id = $12,
          application_submission_date = CASE
            WHEN $2::text IN ('APPLICATION_SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED')
            THEN COALESCE(application_submission_date, $4::date)
            ELSE application_submission_date
          END,
          approval_date = CASE WHEN $2::text = 'APPROVED' THEN COALESCE(approval_date, $4::date) ELSE approval_date END,
          proposed_limit = $11
       WHERE id = $1`,
      [
        leadId,
        input.newPipelineStatus,
        effectiveFollowUpStatus,
        nowDate,
        user.id,
        user.fullName,
        input.notes ?? null,
        input.nextAction ?? null,
        input.nextFollowUpDate ?? null,
        appRef,
        effectiveLimit,
        loanId,
      ]
    );

    // Log immutable follow-up activity
    await client.query(
      `INSERT INTO follow_up_activities (
          lead_id, customer_id, pic_user_id, pic_name, channel, outcome,
          previous_status, new_status, notes, next_action, next_follow_up_date
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        leadId,
        lead.customer_id,
        user.id,
        user.fullName,
        input.channel,
        input.outcome,
        lead.pipeline_status,
        input.newPipelineStatus,
        input.notes ?? null,
        input.nextAction ?? null,
        input.nextFollowUpDate ?? null,
      ]
    );

    // Record status transition history
    if (lead.pipeline_status !== input.newPipelineStatus) {
      await client.query(
        `INSERT INTO lead_status_history (lead_id, from_status, to_status, changed_by, remarks)
         VALUES ($1, $2, $3, $4, $5)`,
        [leadId, lead.pipeline_status, input.newPipelineStatus, user.id, input.notes ?? null]
      );
    }

    // Upsert Application & automatically create Credit Card upon APPROVED!
    if (isAppStage && appRef) {
      const appStatusMap: Record<string, string> = {
        APPLICATION_IN_PROGRESS: 'IN_PROGRESS',
        APPLICATION_SUBMITTED: 'SUBMITTED',
        UNDER_REVIEW: 'UNDER_REVIEW',
        APPROVED: 'APPROVED',
        REJECTED: 'REJECTED',
      };
      const appStatus = appStatusMap[input.newPipelineStatus] ?? 'IN_PROGRESS';

      const appRes = await client.query<{ id: string }>(
        `INSERT INTO applications (
            application_ref, lead_id, customer_id, stream_id, region_id, area_id, branch_id,
            pic_user_id, card_product_id, credit_card_type, proposed_limit, approved_limit,
            status, rejection_reason, submission_date, approval_date, reporting_period, notes
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
         ON CONFLICT (application_ref) DO UPDATE SET
            status = EXCLUDED.status,
            approved_limit = COALESCE(EXCLUDED.approved_limit, applications.approved_limit),
            rejection_reason = COALESCE(EXCLUDED.rejection_reason, applications.rejection_reason),
            approval_date = COALESCE(EXCLUDED.approval_date, applications.approval_date)
         RETURNING id`,
        [
          appRef,
          leadId,
          lead.customer_id,
          lead.stream_id,
          lead.region_id,
          lead.area_id,
          lead.branch_id,
          lead.pic_user_id ?? user.id,
          input.cardProductId ?? lead.card_product_id,
          effectiveCardType,
          effectiveLimit,
          appStatus === 'APPROVED' ? effectiveLimit : null,
          appStatus,
          appStatus === 'REJECTED' ? input.rejectionReason ?? 'Underwriting review' : null,
          appStatus !== 'IN_PROGRESS' ? nowDate : null,
          appStatus === 'APPROVED' ? nowDate : null,
          lead.reporting_period,
          input.notes ?? null,
        ]
      );

      // Integrate directly with Module B (Transaction Monitoring) when APPROVED!
      if (appStatus === 'APPROVED') {
        const applicationId = appRes.rows[0].id;
        const existingCard = await client.query<{ id: string }>(
          `SELECT id FROM credit_cards WHERE application_id = $1`,
          [applicationId]
        );
        if (!existingCard.rows[0]) {
          const cardRef = `CC-R7-${Date.now().toString(36).toUpperCase()}`;
          const last4 = String(Math.floor(1000 + Math.random() * 9000));
          const cardRes = await client.query<{ id: string }>(
            `INSERT INTO credit_cards (
                card_ref, masked_card_number, application_id, customer_id, stream_id,
                region_id, area_id, branch_id, pic_user_id, card_product_id, card_type,
                credit_limit, current_lifecycle_status, approval_date, next_action, remarks, reporting_period
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'APPROVED',$13,'Queue card production & embossing','Auto-created from approved application',$14)
             RETURNING id`,
            [
              cardRef,
              `4111-XXXX-XXXX-${last4}`,
              applicationId,
              lead.customer_id,
              lead.stream_id,
              lead.region_id,
              lead.area_id,
              lead.branch_id,
              lead.pic_user_id ?? user.id,
              input.cardProductId ?? lead.card_product_id,
              effectiveCardType,
              effectiveLimit,
              nowDate,
              lead.reporting_period,
            ]
          );
          await client.query(
            `INSERT INTO card_lifecycle_events (
                credit_card_id, customer_id, from_status, to_status,
                aging_days, responsible_pic_id, responsible_pic_name, remarks, next_action
             ) VALUES ($1,$2,NULL,'APPROVED',0,$3,$4,'Application approved and queued for card issuance','Queue card production & embossing')`,
            [cardRes.rows[0].id, lead.customer_id, user.id, user.fullName]
          );
        }
        await client.query(
          `UPDATE customers SET lifecycle_stage = 'APPROVED' WHERE id = $1 AND lifecycle_stage IN ('LEAD','FOLLOW_UP','APPLICATION')`,
          [lead.customer_id]
        );
      }
    }

    return { ok: true, leadId, newPipelineStatus: input.newPipelineStatus, applicationRef: appRef };
  });
}

export async function bulkUpdateLeads(
  user: SessionUser,
  input: {
    leadIds: string[];
    action: 'ASSIGN' | 'UPDATE_FOLLOWUP_STATUS';
    areaId?: string;
    branchId?: string | null;
    picUserId?: string | null;
    followUpStatus?: string;
    nextAction?: string | null;
  }
) {
  return withTransaction(async (client) => {
    const existing = await client.query<{ id: string; area_id: string; branch_id: string | null }>(
      `SELECT id, area_id, branch_id FROM leads WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL`,
      [input.leadIds]
    );
    for (const row of existing.rows) {
      assertRecordInScope(user, row.area_id, row.branch_id);
    }

    if (input.action === 'ASSIGN') {
      if (user.roleCode !== 'SUPER_ADMIN' && input.areaId && input.areaId !== user.areaId) {
        throw new AuthorizationError('Cannot reassign leads to another Area.', 403);
      }
      let picName: string | null = null;
      if (input.picUserId) {
        const u = await client.query<{ full_name: string }>(`SELECT full_name FROM users WHERE id = $1`, [input.picUserId]);
        picName = u.rows[0]?.full_name ?? null;
      }
      await client.query(
        `UPDATE leads SET
            area_id = COALESCE($2::uuid, area_id),
            branch_id = COALESCE($3::uuid, branch_id),
            pic_user_id = COALESCE($4::uuid, pic_user_id),
            pic_name = COALESCE($5::text, pic_name),
            assigned_at = NOW(),
            pipeline_status = CASE WHEN pipeline_status = 'NEW_LEAD' THEN 'ASSIGNED' ELSE pipeline_status END
         WHERE id = ANY($1::uuid[])`,
        [input.leadIds, input.areaId ?? null, input.branchId ?? null, input.picUserId ?? null, picName]
      );
    } else {
      await client.query(
        `UPDATE leads SET
            follow_up_status = COALESCE($2::text, follow_up_status),
            next_action = COALESCE($3::text, next_action),
            last_follow_up_date = NOW()
         WHERE id = ANY($1::uuid[])`,
        [input.leadIds, input.followUpStatus ?? null, input.nextAction ?? null]
      );
    }

    return { updatedCount: existing.rows.length };
  });
}
