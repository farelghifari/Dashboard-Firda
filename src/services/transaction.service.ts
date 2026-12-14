import { query, queryOne, withTransaction } from '@/lib/db/pool';
import { AuthorizationError, assertRecordInScope, resolveOrgScope } from '@/lib/permissions/rbac';
import { safePct } from '@/lib/utils';
import type { CardLifecycleStatus, SessionUser } from '@/types/domain';

export async function getTransactionDashboardData(
  user: SessionUser,
  filters: { period: string; areaId?: string | null; branchId?: string | null; streamId?: string | null }
) {
  const scope = resolveOrgScope(user, filters.areaId ?? null, filters.branchId ?? null);
  const periodParam = filters.period === 'ALL' ? null : filters.period;
  const streamParam = filters.streamId && filters.streamId !== 'ALL' ? filters.streamId : null;

  const [cardKpiRes, txKpiRes, targetRes, byAreaRes, byBranchRes, byStreamRes, monthlyTrendRes] =
    await Promise.all([
      query<{
        total_approved: string;
        in_production: string;
        dispatched: string;
        delivered: string;
        received: string;
        activated_stage: string;
        activated_total: string;
        not_activated: string;
        first_tx_cards: string;
        active_transacting: string;
        activated_no_tx: string;
      }>(
        `SELECT
            COUNT(*)::text AS total_approved,
            COUNT(*) FILTER (WHERE current_lifecycle_status = 'IN_PRODUCTION')::text AS in_production,
            COUNT(*) FILTER (WHERE current_lifecycle_status = 'DISPATCHED')::text AS dispatched,
            COUNT(*) FILTER (WHERE current_lifecycle_status = 'DELIVERED')::text AS delivered,
            COUNT(*) FILTER (WHERE current_lifecycle_status = 'RECEIVED')::text AS received,
            COUNT(*) FILTER (WHERE current_lifecycle_status = 'ACTIVATED')::text AS activated_stage,
            COUNT(*) FILTER (WHERE activation_date IS NOT NULL)::text AS activated_total,
            COUNT(*) FILTER (WHERE activation_date IS NULL)::text AS not_activated,
            COUNT(*) FILTER (WHERE first_transaction_date IS NOT NULL)::text AS first_tx_cards,
            COUNT(*) FILTER (WHERE current_lifecycle_status IN ('FIRST_TRANSACTION','ACTIVE_TRANSACTING'))::text AS active_transacting,
            COUNT(*) FILTER (WHERE activation_date IS NOT NULL AND total_transaction_volume = 0)::text AS activated_no_tx
         FROM credit_cards
         WHERE deleted_at IS NULL
           AND ($1::text IS NULL OR reporting_period = $1::text)
           AND ($2::uuid IS NULL OR area_id = $2::uuid)
           AND ($3::uuid IS NULL OR branch_id = $3::uuid)
           AND ($4::uuid IS NULL OR stream_id = $4::uuid)`,
        [periodParam, scope.areaId, scope.branchId, streamParam]
      ),
      query<{ tx_volume: string; tx_amount: string; active_tx_cards: string; est_revenue: string }>(
        `SELECT
            COUNT(*)::text AS tx_volume,
            COALESCE(SUM(t.tx_amount), 0)::text AS tx_amount,
            COUNT(DISTINCT t.credit_card_id)::text AS active_tx_cards,
            COALESCE(SUM(t.estimated_mdr_revenue), 0)::text AS est_revenue
         FROM transactions t
         JOIN credit_cards cc ON cc.id = t.credit_card_id
         WHERE cc.deleted_at IS NULL
           AND ($1::text IS NULL OR t.reporting_period = $1::text)
           AND ($2::uuid IS NULL OR t.area_id = $2::uuid)
           AND ($3::uuid IS NULL OR t.branch_id = $3::uuid)
           AND ($4::uuid IS NULL OR cc.stream_id = $4::uuid)`,
        [periodParam, scope.areaId, scope.branchId, streamParam]
      ),
      query<{ target_activated: string; target_transacting: string; target_tx_amount: string }>(
        `SELECT COALESCE(SUM(target_activated_cards), 0)::text AS target_activated,
                COALESCE(SUM(target_transacting_cards), 0)::text AS target_transacting,
                COALESCE(SUM(target_tx_amount), 0)::text AS target_tx_amount
         FROM monthly_targets
         WHERE ($1::text IS NULL OR reporting_period = $1::text)
           AND ($2::uuid IS NULL OR area_id = $2::uuid)`,
        [periodParam, scope.areaId]
      ),
      query<{
        area_id: string;
        name: string;
        approved: string;
        activated: string;
        transacting: string;
        tx_volume: string;
        tx_amount: string;
        target_tx_amount: string;
      }>(
        `SELECT a.id AS area_id, a.name,
                COALESCE(cc.approved, 0)::text AS approved,
                COALESCE(cc.activated, 0)::text AS activated,
                COALESCE(cc.transacting, 0)::text AS transacting,
                COALESCE(tx.tx_volume, 0)::text AS tx_volume,
                COALESCE(tx.tx_amount, 0)::text AS tx_amount,
                COALESCE(mt.target_tx_amount, 0)::text AS target_tx_amount
         FROM areas a
         LEFT JOIN (
           SELECT area_id,
                  COUNT(*) AS approved,
                  COUNT(*) FILTER (WHERE activation_date IS NOT NULL) AS activated,
                  COUNT(*) FILTER (WHERE first_transaction_date IS NOT NULL) AS transacting
           FROM credit_cards
           WHERE deleted_at IS NULL AND ($1::text IS NULL OR reporting_period = $1::text)
           GROUP BY area_id
         ) cc ON cc.area_id = a.id
         LEFT JOIN (
           SELECT area_id, COUNT(*) AS tx_volume, SUM(tx_amount) AS tx_amount
           FROM transactions
           WHERE ($1::text IS NULL OR reporting_period = $1::text)
           GROUP BY area_id
         ) tx ON tx.area_id = a.id
         LEFT JOIN (
           SELECT area_id, SUM(target_tx_amount) AS target_tx_amount
           FROM monthly_targets
           WHERE ($1::text IS NULL OR reporting_period = $1::text)
           GROUP BY area_id
         ) mt ON mt.area_id = a.id
         WHERE a.deleted_at IS NULL AND ($2::uuid IS NULL OR a.id = $2::uuid)
         ORDER BY COALESCE(tx.tx_amount, 0) DESC`,
        [periodParam, scope.areaId]
      ),
      query<{ branch_id: string; name: string; area_name: string; approved: string; activated: string; tx_amount: string }>(
        `SELECT b.id AS branch_id, b.name, a.name AS area_name,
                COALESCE(cc.approved, 0)::text AS approved,
                COALESCE(cc.activated, 0)::text AS activated,
                COALESCE(tx.tx_amount, 0)::text AS tx_amount
         FROM branches b
         JOIN areas a ON a.id = b.area_id
         LEFT JOIN (
           SELECT branch_id, COUNT(*) AS approved, COUNT(*) FILTER (WHERE activation_date IS NOT NULL) AS activated
           FROM credit_cards
           WHERE deleted_at IS NULL AND ($1::text IS NULL OR reporting_period = $1::text)
           GROUP BY branch_id
         ) cc ON cc.branch_id = b.id
         LEFT JOIN (
           SELECT branch_id, SUM(tx_amount) AS tx_amount
           FROM transactions
           WHERE ($1::text IS NULL OR reporting_period = $1::text)
           GROUP BY branch_id
         ) tx ON tx.branch_id = b.id
         WHERE b.deleted_at IS NULL
           AND ($2::uuid IS NULL OR b.area_id = $2::uuid)
           AND ($3::uuid IS NULL OR b.id = $3::uuid)
         ORDER BY COALESCE(tx.tx_amount, 0) DESC
         LIMIT 12`,
        [periodParam, scope.areaId, scope.branchId]
      ),
      query<{ stream_id: string; name: string; approved: string; activated: string; tx_amount: string }>(
        `SELECT s.id AS stream_id, s.short_label AS name,
                COUNT(cc.id)::text AS approved,
                COUNT(cc.id) FILTER (WHERE cc.activation_date IS NOT NULL)::text AS activated,
                COALESCE(SUM(cc.total_transaction_amount), 0)::text AS tx_amount
         FROM acquisition_streams s
         LEFT JOIN credit_cards cc ON cc.stream_id = s.id AND cc.deleted_at IS NULL
           AND ($1::text IS NULL OR cc.reporting_period = $1::text)
           AND ($2::uuid IS NULL OR cc.area_id = $2::uuid)
           AND ($3::uuid IS NULL OR cc.branch_id = $3::uuid)
         WHERE s.is_active = TRUE
         GROUP BY s.id, s.short_label, s.display_order
         ORDER BY s.display_order`,
        [periodParam, scope.areaId, scope.branchId]
      ),
      query<{ period: string; label: string; tx_volume: string; tx_amount: string }>(
        `SELECT rp.period_code AS period, rp.label,
                COUNT(t.id)::text AS tx_volume,
                COALESCE(SUM(t.tx_amount), 0)::text AS tx_amount
         FROM reporting_periods rp
         LEFT JOIN transactions t ON t.reporting_period = rp.period_code
           AND ($1::uuid IS NULL OR t.area_id = $1::uuid)
           AND ($2::uuid IS NULL OR t.branch_id = $2::uuid)
         GROUP BY rp.period_code, rp.label
         ORDER BY rp.period_code ASC`,
        [scope.areaId, scope.branchId]
      ),
    ]);

  const c = cardKpiRes.rows[0];
  const tx = txKpiRes.rows[0];
  const tgt = targetRes.rows[0];

  const totalApproved = Number(c?.total_approved ?? 0);
  const activatedTotal = Number(c?.activated_total ?? 0);
  const firstTxCards = Number(c?.first_tx_cards ?? 0);
  const txVolume = Number(tx?.tx_volume ?? 0);
  const txAmount = Number(tx?.tx_amount ?? 0);
  const activeTxCards = Number(tx?.active_tx_cards ?? 0);

  return {
    kpis: {
      totalApprovedCards: totalApproved,
      cardsInProduction: Number(c?.in_production ?? 0),
      cardsDispatched: Number(c?.dispatched ?? 0),
      cardsDelivered: Number(c?.delivered ?? 0),
      cardsReceived: Number(c?.received ?? 0),
      activatedCards: activatedTotal,
      notYetActivatedCards: Number(c?.not_activated ?? 0),
      cardsWithFirstTransaction: firstTxCards,
      cardsWithoutTransactions: Math.max(0, totalApproved - firstTxCards),
      activatedWithoutTransactions: Number(c?.activated_no_tx ?? 0),
      totalTransactionVolume: txVolume,
      totalTransactionAmount: txAmount,
      estimatedRevenue: Number(tx?.est_revenue ?? 0),
      averageSpendingPerActiveCard: activeTxCards > 0 ? Math.round(txAmount / activeTxCards) : 0,
      activationRate: safePct(activatedTotal, totalApproved),
      firstTransactionRate: safePct(firstTxCards, activatedTotal),
      cardUtilizationRate: safePct(firstTxCards, totalApproved),
      targetActivated: Number(tgt?.target_activated ?? 0),
      targetTransacting: Number(tgt?.target_transacting ?? 0),
      targetTxAmount: Number(tgt?.target_tx_amount ?? 0),
    },
    lifecycleFunnel: [
      { stage: 'Approved', count: totalApproved, status: 'APPROVED' },
      { stage: 'In Production', count: Number(c?.in_production ?? 0), status: 'IN_PRODUCTION' },
      { stage: 'Dispatched', count: Number(c?.dispatched ?? 0), status: 'DISPATCHED' },
      { stage: 'Delivered / Received', count: Number(c?.delivered ?? 0) + Number(c?.received ?? 0), status: 'DELIVERED' },
      { stage: 'Activated', count: activatedTotal, status: 'ACTIVATED' },
      { stage: 'First Tx / Active', count: firstTxCards, status: 'ACTIVE_TRANSACTING' },
    ],
    byArea: byAreaRes.rows.map((r) => ({
      areaId: r.area_id,
      name: r.name,
      approved: Number(r.approved),
      activated: Number(r.activated),
      transacting: Number(r.transacting),
      txVolume: Number(r.tx_volume),
      txAmount: Number(r.tx_amount),
      targetTxAmount: Number(r.target_tx_amount),
      activationRate: safePct(Number(r.activated), Number(r.approved)),
    })),
    byBranch: byBranchRes.rows.map((r) => ({
      branchId: r.branch_id,
      name: r.name,
      areaName: r.area_name,
      approved: Number(r.approved),
      activated: Number(r.activated),
      txAmount: Number(r.tx_amount),
    })),
    byStream: byStreamRes.rows.map((r) => ({
      streamId: r.stream_id,
      name: r.name,
      approved: Number(r.approved),
      activated: Number(r.activated),
      txAmount: Number(r.tx_amount),
    })),
    monthlyTrend: monthlyTrendRes.rows.map((r) => ({
      period: r.period,
      label: r.label,
      txVolume: Number(r.tx_volume),
      txAmount: Number(r.tx_amount),
    })),
  };
}

export async function listCreditCards(
  user: SessionUser,
  filters: {
    period?: string;
    areaId?: string | null;
    branchId?: string | null;
    status?: string | null;
    filterPreset?: string | null;
    search?: string | null;
    page?: number;
    pageSize?: number;
  }
) {
  const scope = resolveOrgScope(user, filters.areaId ?? null, filters.branchId ?? null);
  const periodParam = !filters.period || filters.period === 'ALL' ? null : filters.period;
  const statusParam = filters.status && filters.status !== 'ALL' ? filters.status : null;
  const presetParam = filters.filterPreset && filters.filterPreset !== 'ALL' ? filters.filterPreset : null;
  const searchParam = filters.search?.trim() ? `%${filters.search.trim().toLowerCase()}%` : null;

  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 20));
  const offset = (page - 1) * pageSize;

  const presetSql =
    presetParam === 'not_activated'
      ? `AND cc.activation_date IS NULL`
      : presetParam === 'activated_no_tx'
      ? `AND cc.activation_date IS NOT NULL AND cc.total_transaction_volume = 0`
      : presetParam === 'active_transacting'
      ? `AND cc.total_transaction_volume > 0`
      : '';

  const countRes = await queryOne<{ total: string }>(
    `SELECT COUNT(*)::text AS total
     FROM credit_cards cc
     JOIN customers c ON c.id = cc.customer_id
     WHERE cc.deleted_at IS NULL
       AND ($1::text IS NULL OR cc.reporting_period = $1::text)
       AND ($2::uuid IS NULL OR cc.area_id = $2::uuid)
       AND ($3::uuid IS NULL OR cc.branch_id = $3::uuid)
       AND ($4::text IS NULL OR cc.current_lifecycle_status = $4::text)
       AND ($5::text IS NULL OR LOWER(c.full_name) LIKE $5 OR LOWER(c.cif) LIKE $5 OR LOWER(cc.card_ref) LIKE $5)
       ${presetSql}`,
    [periodParam, scope.areaId, scope.branchId, statusParam, searchParam]
  );

  const { rows } = await query<{
    id: string;
    card_ref: string;
    masked_card_number: string;
    customer_id: string;
    cif: string;
    customer_name: string;
    area_id: string;
    area_name: string;
    branch_name: string | null;
    stream_name: string;
    card_type: string;
    credit_limit: string;
    current_lifecycle_status: CardLifecycleStatus;
    approval_date: string;
    delivery_date: string | null;
    activation_date: string | null;
    first_transaction_date: string | null;
    last_transaction_date: string | null;
    total_transaction_volume: number;
    total_transaction_amount: string;
    estimated_revenue: string;
    days_since_approval: number;
    days_since_activation_no_tx: number | null;
    next_action: string | null;
    remarks: string | null;
  }>(
    `SELECT
        cc.id, cc.card_ref, cc.masked_card_number,
        cc.customer_id, c.cif, c.full_name AS customer_name,
        cc.area_id, a.name AS area_name, b.name AS branch_name, s.short_label AS stream_name,
        cc.card_type, cc.credit_limit::text, cc.current_lifecycle_status,
        cc.approval_date::text, cc.delivery_date::text, cc.activation_date::text,
        cc.first_transaction_date::text, cc.last_transaction_date::text,
        cc.total_transaction_volume, cc.total_transaction_amount::text, cc.estimated_revenue::text,
        (DATE '2026-12-13' - cc.approval_date)::int AS days_since_approval,
        CASE
          WHEN cc.activation_date IS NOT NULL AND cc.total_transaction_volume = 0
          THEN (DATE '2026-12-13' - cc.activation_date)::int
          ELSE NULL
        END AS days_since_activation_no_tx,
        cc.next_action, cc.remarks
     FROM credit_cards cc
     JOIN customers c ON c.id = cc.customer_id
     JOIN areas a ON a.id = cc.area_id
     LEFT JOIN branches b ON b.id = cc.branch_id
     JOIN acquisition_streams s ON s.id = cc.stream_id
     WHERE cc.deleted_at IS NULL
       AND ($1::text IS NULL OR cc.reporting_period = $1::text)
       AND ($2::uuid IS NULL OR cc.area_id = $2::uuid)
       AND ($3::uuid IS NULL OR cc.branch_id = $3::uuid)
       AND ($4::text IS NULL OR cc.current_lifecycle_status = $4::text)
       AND ($5::text IS NULL OR LOWER(c.full_name) LIKE $5 OR LOWER(c.cif) LIKE $5 OR LOWER(cc.card_ref) LIKE $5)
       ${presetSql}
     ORDER BY cc.approval_date DESC, cc.created_at DESC
     LIMIT $6 OFFSET $7`,
    [periodParam, scope.areaId, scope.branchId, statusParam, searchParam, pageSize, offset]
  );

  return {
    total: Number(countRes?.total ?? 0),
    page,
    pageSize,
    items: rows.map((r) => ({
      ...r,
      credit_limit: Number(r.credit_limit),
      total_transaction_amount: Number(r.total_transaction_amount),
      estimated_revenue: Number(r.estimated_revenue),
    })),
  };
}

export async function advanceCardLifecycle(
  user: SessionUser,
  cardId: string,
  input: { toStatus: CardLifecycleStatus; remarks?: string | null; nextAction?: string | null; eventDate?: string }
) {
  return withTransaction(async (client) => {
    const existing = await client.query<{
      id: string;
      customer_id: string;
      area_id: string;
      branch_id: string | null;
      current_lifecycle_status: CardLifecycleStatus;
      status_updated_at: string;
    }>(
      `SELECT id, customer_id, area_id, branch_id, current_lifecycle_status, status_updated_at::text
       FROM credit_cards WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
      [cardId]
    );
    const card = existing.rows[0];
    if (!card) throw new AuthorizationError('Credit card record not found.', 404);

    assertRecordInScope(user, card.area_id, card.branch_id);

    const effectiveDate = input.eventDate ?? '2026-12-13';
    const agingDays = Math.max(
      0,
      Math.floor((new Date(effectiveDate).getTime() - new Date(card.status_updated_at).getTime()) / 86_400_000)
    );

    await client.query(
      `UPDATE credit_cards SET
          current_lifecycle_status = $2,
          status_updated_at = NOW(),
          production_date = CASE WHEN $2 = 'IN_PRODUCTION' THEN COALESCE(production_date, $3::date) ELSE production_date END,
          dispatch_date   = CASE WHEN $2 = 'DISPATCHED'    THEN COALESCE(dispatch_date, $3::date)   ELSE dispatch_date END,
          delivery_date   = CASE WHEN $2 = 'DELIVERED'     THEN COALESCE(delivery_date, $3::date)   ELSE delivery_date END,
          received_date   = CASE WHEN $2 = 'RECEIVED'      THEN COALESCE(received_date, $3::date)   ELSE received_date END,
          activation_date = CASE WHEN $2 = 'ACTIVATED'     THEN COALESCE(activation_date, $3::date) ELSE activation_date END,
          next_action = COALESCE($4, next_action),
          remarks = COALESCE($5, remarks)
       WHERE id = $1`,
      [cardId, input.toStatus, effectiveDate, input.nextAction ?? null, input.remarks ?? null]
    );

    await client.query(
      `INSERT INTO card_lifecycle_events (
          credit_card_id, customer_id, from_status, to_status,
          event_date, aging_days, responsible_pic_id, responsible_pic_name, remarks, next_action
       ) VALUES ($1,$2,$3,$4,NOW(),$5,$6,$7,$8,$9)`,
      [
        cardId,
        card.customer_id,
        card.current_lifecycle_status,
        input.toStatus,
        agingDays,
        user.id,
        user.fullName,
        input.remarks ?? null,
        input.nextAction ?? null,
      ]
    );

    if (input.toStatus === 'ACTIVATED') {
      await client.query(
        `UPDATE customers SET
            lifecycle_stage = CASE WHEN lifecycle_stage <> 'ACTIVE_TRANSACTING' THEN 'ACTIVATED' ELSE lifecycle_stage END,
            total_active_cards = (SELECT COUNT(*) FROM credit_cards WHERE customer_id = $1 AND activation_date IS NOT NULL AND deleted_at IS NULL)
         WHERE id = $1`,
        [card.customer_id]
      );
    }

    return { ok: true, cardId, fromStatus: card.current_lifecycle_status, toStatus: input.toStatus };
  });
}

export async function listRecentTransactions(
  user: SessionUser,
  filters: { period?: string; areaId?: string | null; cardId?: string | null; limit?: number }
) {
  const scope = resolveOrgScope(user, filters.areaId ?? null, null);
  const periodParam = !filters.period || filters.period === 'ALL' ? null : filters.period;
  const limit = Math.min(filters.limit ?? 50, 200);

  const { rows } = await query<{
    id: string;
    tx_ref: string;
    card_ref: string;
    masked_card_number: string;
    customer_id: string;
    customer_name: string;
    area_name: string;
    merchant_name: string;
    merchant_category: string;
    tx_channel: string;
    tx_amount: string;
    estimated_mdr_revenue: string;
    tx_date: string;
    is_first_transaction: boolean;
  }>(
    `SELECT
        t.id, t.tx_ref, cc.card_ref, cc.masked_card_number,
        t.customer_id, c.full_name AS customer_name, a.name AS area_name,
        t.merchant_name, t.merchant_category, t.tx_channel,
        t.tx_amount::text, t.estimated_mdr_revenue::text, t.tx_date::text, t.is_first_transaction
     FROM transactions t
     JOIN credit_cards cc ON cc.id = t.credit_card_id
     JOIN customers c ON c.id = t.customer_id
     JOIN areas a ON a.id = t.area_id
     WHERE ($1::text IS NULL OR t.reporting_period = $1::text)
       AND ($2::uuid IS NULL OR t.area_id = $2::uuid)
       AND ($3::uuid IS NULL OR t.branch_id = $3::uuid)
       AND ($4::uuid IS NULL OR t.credit_card_id = $4::uuid)
     ORDER BY t.tx_date DESC
     LIMIT $5`,
    [periodParam, scope.areaId, scope.branchId, filters.cardId ?? null, limit]
  );

  return rows.map((r) => ({
    ...r,
    tx_amount: Number(r.tx_amount),
    estimated_mdr_revenue: Number(r.estimated_mdr_revenue),
  }));
}
