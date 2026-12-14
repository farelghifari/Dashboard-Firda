import { query, queryOne, withTransaction } from '@/lib/db/pool';
import { AuthorizationError, assertRecordInScope, resolveOrgScope } from '@/lib/permissions/rbac';
import { safePct } from '@/lib/utils';
import type { SessionUser } from '@/types/domain';

export async function getIncomingDashboard(
  user: SessionUser,
  filters: {
    period?: string;
    areaId?: string | null;
    channel?: string | null;
    status?: string | null;
    date?: string | null;
    search?: string | null;
  }
) {
  const scope = resolveOrgScope(user, filters.areaId ?? null, null);
  const periodParam = !filters.period || filters.period === 'ALL' ? null : filters.period;
  const channelParam = filters.channel && filters.channel !== 'ALL' ? filters.channel : null;
  const statusParam = filters.status && filters.status !== 'ALL' ? filters.status : null;
  const dateParam = filters.date && filters.date.trim() ? filters.date.trim() : null;
  const searchParam = filters.search?.trim() ? `%${filters.search.trim().toLowerCase()}%` : null;

  const [kpiRes, areaBreakdownRes, listRes] = await Promise.all([
    queryOne<{
      today_incoming: string;
      mtd_incoming: string;
      on_process: string;
      approved_ho: string;
      rejected_ho: string;
      total_proposed_limit: string;
    }>(
      `SELECT
          COUNT(*) FILTER (WHERE incoming_date = DATE '2026-12-14')::text AS today_incoming,
          COUNT(*)::text AS mtd_incoming,
          COUNT(*) FILTER (WHERE incoming_status IN ('SUBMITTED_TO_PEGA','ON_PROCESS'))::text AS on_process,
          COUNT(*) FILTER (WHERE incoming_status = 'APPROVED_HO')::text AS approved_ho,
          COUNT(*) FILTER (WHERE incoming_status = 'REJECTED_HO')::text AS rejected_ho,
          COALESCE(SUM(proposed_limit), 0)::text AS total_proposed_limit
       FROM daily_incomings
       WHERE deleted_at IS NULL
         AND ($1::text IS NULL OR reporting_period = $1::text)
         AND ($2::uuid IS NULL OR area_id = $2::uuid)
         AND ($3::uuid IS NULL OR branch_id = $3::uuid)`,
      [periodParam, scope.areaId, scope.branchId]
    ),
    query<{
      area_id: string;
      area_code: string;
      area_name: string;
      today_count: string;
      mtd_count: string;
      on_process: string;
      approved_ho: string;
      rejected_ho: string;
    }>(
      `SELECT
          a.id AS area_id,
          a.code AS area_code,
          a.name AS area_name,
          COUNT(di.id) FILTER (WHERE di.incoming_date = DATE '2026-12-14')::text AS today_count,
          COUNT(di.id)::text AS mtd_count,
          COUNT(di.id) FILTER (WHERE di.incoming_status IN ('SUBMITTED_TO_PEGA','ON_PROCESS'))::text AS on_process,
          COUNT(di.id) FILTER (WHERE di.incoming_status = 'APPROVED_HO')::text AS approved_ho,
          COUNT(di.id) FILTER (WHERE di.incoming_status = 'REJECTED_HO')::text AS rejected_ho
       FROM areas a
       LEFT JOIN daily_incomings di ON di.area_id = a.id
         AND di.deleted_at IS NULL
         AND ($1::text IS NULL OR di.reporting_period = $1::text)
       WHERE a.deleted_at IS NULL
         AND ($2::uuid IS NULL OR a.id = $2::uuid)
       GROUP BY a.id, a.code, a.name
       ORDER BY a.code ASC`,
      [periodParam, scope.areaId]
    ),
    query<{
      id: string;
      incoming_code: string;
      incoming_date: string;
      reporting_period: string;
      area_id: string;
      area_name: string;
      branch_name: string | null;
      stream_name: string;
      cif: string | null;
      customer_name: string;
      loan_id: string | null;
      channel: string;
      credit_card_type: string;
      proposed_limit: string;
      approved_limit: string | null;
      incoming_status: string;
      ho_report_date: string | null;
      approval_date: string | null;
      pic_name: string | null;
      notes: string | null;
      created_at: string;
    }>(
      `SELECT
          di.id, di.incoming_code, di.incoming_date::text, di.reporting_period,
          di.area_id, a.name AS area_name, b.name AS branch_name, s.short_label AS stream_name,
          di.cif, di.customer_name, di.loan_id, di.channel, di.credit_card_type,
          di.proposed_limit::text, di.approved_limit::text, di.incoming_status,
          di.ho_report_date::text, di.approval_date::text, di.pic_name, di.notes, di.created_at::text
       FROM daily_incomings di
       JOIN areas a ON a.id = di.area_id
       LEFT JOIN branches b ON b.id = di.branch_id
       JOIN acquisition_streams s ON s.id = di.stream_id
       WHERE di.deleted_at IS NULL
         AND ($1::text IS NULL OR di.reporting_period = $1::text)
         AND ($2::uuid IS NULL OR di.area_id = $2::uuid)
         AND ($3::uuid IS NULL OR di.branch_id = $3::uuid)
         AND ($4::text IS NULL OR di.channel = $4::text)
         AND ($5::text IS NULL OR di.incoming_status = $5::text)
         AND ($6::date IS NULL OR di.incoming_date = $6::date)
         AND ($7::text IS NULL OR LOWER(di.customer_name) LIKE $7 OR LOWER(COALESCE(di.loan_id, '')) LIKE $7 OR LOWER(COALESCE(di.cif, '')) LIKE $7)
       ORDER BY di.incoming_date DESC, di.created_at DESC
       LIMIT 100`,
      [periodParam, scope.areaId, scope.branchId, channelParam, statusParam, dateParam, searchParam]
    ),
  ]);

  const mtdIncoming = Number(kpiRes?.mtd_incoming ?? 0);
  const approvedHo = Number(kpiRes?.approved_ho ?? 0);
  const rejectedHo = Number(kpiRes?.rejected_ho ?? 0);

  return {
    kpis: {
      todayIncoming: Number(kpiRes?.today_incoming ?? 0),
      mtdIncoming,
      onProcessCount: Number(kpiRes?.on_process ?? 0),
      approvedHoCount: approvedHo,
      rejectedHoCount: rejectedHo,
      approvalRate: safePct(approvedHo, approvedHo + rejectedHo),
      totalProposedLimit: Number(kpiRes?.total_proposed_limit ?? 0),
    },
    areaBreakdown: areaBreakdownRes.rows.map((r) => ({
      areaId: r.area_id,
      areaCode: r.area_code,
      areaName: r.area_name,
      todayCount: Number(r.today_count),
      mtdCount: Number(r.mtd_count),
      onProcessCount: Number(r.on_process),
      approvedHoCount: Number(r.approved_ho),
      rejectedHoCount: Number(r.rejected_ho),
    })),
    items: listRes.rows.map((r) => ({
      ...r,
      proposed_limit: Number(r.proposed_limit),
      approved_limit: r.approved_limit ? Number(r.approved_limit) : null,
    })),
  };
}

export async function createDailyIncoming(
  user: SessionUser,
  input: {
    incomingDate?: string;
    areaId: string;
    branchId?: string | null;
    streamId: string;
    cif?: string | null;
    customerName: string;
    loanId?: string | null;
    channel: string;
    cardProductId?: string | null;
    proposedLimit: number;
    notes?: string | null;
  }
) {
  const scope = resolveOrgScope(user, input.areaId, input.branchId ?? null);
  const effectiveAreaId = scope.areaId ?? input.areaId;
  const effectiveBranchId = scope.branchId ?? input.branchId ?? null;

  const areaRow = await queryOne<{ region_id: string; code: string }>(
    `SELECT region_id, code FROM areas WHERE id = $1 AND deleted_at IS NULL`,
    [effectiveAreaId]
  );
  if (!areaRow) throw new AuthorizationError('Invalid Area selected.', 400);

  let cardType = 'Mandiri Gold';
  if (input.cardProductId) {
    const prod = await queryOne<{ name: string }>(
      `SELECT name FROM credit_card_products WHERE id = $1`,
      [input.cardProductId]
    );
    if (prod) cardType = prod.name;
  }

  const incomingDate = input.incomingDate ?? '2026-12-14';
  const reportingPeriod = incomingDate.slice(0, 7);
  const incomingCode = `INC-${incomingDate.replace(/-/g, '')}-${Date.now().toString(36).toUpperCase()}`;
  const loanId =
    input.loanId?.trim() ||
    `PEGA-${areaRow.code}-${reportingPeriod.replace('-', '')}-${Date.now().toString().slice(-5)}`;

  const created = await queryOne<{ id: string; incoming_code: string; loan_id: string }>(
    `INSERT INTO daily_incomings (
        incoming_code, incoming_date, reporting_period, region_id, area_id, branch_id,
        stream_id, cif, customer_name, loan_id, channel, card_product_id, credit_card_type,
        proposed_limit, incoming_status, submitted_by, pic_name, notes
     ) VALUES ($1,$2::date,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'ON_PROCESS',$15,$16,$17)
     RETURNING id, incoming_code, loan_id`,
    [
      incomingCode,
      incomingDate,
      reportingPeriod,
      areaRow.region_id,
      effectiveAreaId,
      effectiveBranchId,
      input.streamId,
      input.cif?.trim() || null,
      input.customerName,
      loanId,
      input.channel,
      input.cardProductId ?? null,
      cardType,
      input.proposedLimit,
      user.id,
      user.fullName,
      input.notes ?? null,
    ]
  );

  return created!;
}

export async function reconcileDailyIncoming(
  user: SessionUser,
  incomingId: string,
  input: {
    incomingStatus: string;
    loanId?: string | null;
    hoReportDate?: string | null;
    approvedLimit?: number | null;
    notes?: string | null;
  }
) {
  return withTransaction(async (client) => {
    const existing = await client.query<{
      id: string;
      region_id: string;
      area_id: string;
      branch_id: string | null;
      stream_id: string;
      cif: string | null;
      customer_name: string;
      loan_id: string | null;
      card_product_id: string | null;
      credit_card_type: string;
      proposed_limit: string;
      reporting_period: string;
    }>(
      `SELECT id, region_id, area_id, branch_id, stream_id, cif, customer_name, loan_id,
              card_product_id, credit_card_type, proposed_limit::text, reporting_period
       FROM daily_incomings WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
      [incomingId]
    );
    const inc = existing.rows[0];
    if (!inc) throw new AuthorizationError('Incoming record not found.', 404);

    assertRecordInScope(user, inc.area_id, inc.branch_id);

    const hoDate = input.hoReportDate ?? '2026-12-14';
    const effectiveLoanId = input.loanId?.trim() || inc.loan_id;
    const effectiveApprovedLimit = input.approvedLimit ?? Number(inc.proposed_limit);

    await client.query(
      `UPDATE daily_incomings SET
          incoming_status = $2,
          loan_id = COALESCE($3, loan_id),
          ho_report_date = CASE WHEN $2::text IN ('APPROVED_HO','REJECTED_HO') THEN COALESCE($4::date, DATE '2026-12-14') ELSE ho_report_date END,
          approval_date = CASE WHEN $2::text = 'APPROVED_HO' THEN COALESCE($4::date, DATE '2026-12-14') ELSE approval_date END,
          approved_limit = CASE WHEN $2::text = 'APPROVED_HO' THEN $5 ELSE approved_limit END,
          notes = COALESCE($6, notes)
       WHERE id = $1`,
      [incomingId, input.incomingStatus, effectiveLoanId, hoDate, effectiveApprovedLimit, input.notes ?? null]
    );

    // When Kantor Pusat H+1 report confirms APPROVED_HO, ensure unified Customer + Application + Credit Card exist!
    if (input.incomingStatus === 'APPROVED_HO') {
      const cif = inc.cif || `CIF-INC-${Date.now().toString().slice(-7)}`;
      let customerId: string;
      const custRes = await client.query<{ id: string }>(`SELECT id FROM customers WHERE cif = $1`, [cif]);
      if (custRes.rows[0]) {
        customerId = custRes.rows[0].id;
      } else {
        const insCust = await client.query<{ id: string }>(
          `INSERT INTO customers (cif, full_name, region_id, area_id, branch_id, pic_user_id, lifecycle_stage)
           VALUES ($1,$2,$3,$4,$5,$6,'APPROVED') RETURNING id`,
          [cif, inc.customer_name, inc.region_id, inc.area_id, inc.branch_id, user.id]
        );
        customerId = insCust.rows[0].id;
      }

      const appRef = `APP-HO-${Date.now().toString(36).toUpperCase()}`;
      const appIns = await client.query<{ id: string }>(
        `INSERT INTO applications (
            application_ref, loan_id, customer_id, stream_id, region_id, area_id, branch_id,
            pic_user_id, card_product_id, credit_card_type, proposed_limit, approved_limit,
            status, submission_date, approval_date, reporting_period, notes
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'APPROVED',$13::date,$13::date,$14,'Approved via Kantor Pusat H+1 Report')
         RETURNING id`,
        [
          appRef,
          effectiveLoanId,
          customerId,
          inc.stream_id,
          inc.region_id,
          inc.area_id,
          inc.branch_id,
          user.id,
          inc.card_product_id,
          inc.credit_card_type,
          Number(inc.proposed_limit),
          effectiveApprovedLimit,
          hoDate,
          inc.reporting_period,
        ]
      );

      const cardRef = `CC-HO-${Date.now().toString(36).toUpperCase()}`;
      const last4 = String(Math.floor(1000 + Math.random() * 9000));
      const cardIns = await client.query<{ id: string }>(
        `INSERT INTO credit_cards (
            card_ref, masked_card_number, application_id, customer_id, stream_id,
            region_id, area_id, branch_id, pic_user_id, card_product_id, card_type,
            credit_limit, current_lifecycle_status, approval_date, next_action, remarks, reporting_period
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'APPROVED',$13::date,'Queue card production & delivery','Created from H+1 HO Approval Report',$14)
         RETURNING id`,
        [
          cardRef,
          `4111-XXXX-XXXX-${last4}`,
          appIns.rows[0].id,
          customerId,
          inc.stream_id,
          inc.region_id,
          inc.area_id,
          inc.branch_id,
          user.id,
          inc.card_product_id,
          inc.credit_card_type,
          effectiveApprovedLimit,
          hoDate,
          inc.reporting_period,
        ]
      );

      await client.query(
        `INSERT INTO card_lifecycle_events (
            credit_card_id, customer_id, from_status, to_status,
            aging_days, responsible_pic_id, responsible_pic_name, remarks
         ) VALUES ($1,$2,NULL,'APPROVED',0,$3,$4,'Reconciled from Kantor Pusat H+1 Approval Report')`,
        [cardIns.rows[0].id, customerId, user.id, user.fullName]
      );
    }

    return { ok: true, incomingId, incomingStatus: input.incomingStatus };
  });
}
