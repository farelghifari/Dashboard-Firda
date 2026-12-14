import { query, queryOne } from '@/lib/db/pool';
import { AuthorizationError, assertRecordInScope, resolveOrgScope } from '@/lib/permissions/rbac';
import { maskEmail, maskPhone } from '@/lib/utils/masking';
import type { SessionUser } from '@/types/domain';

export async function listCustomers(
  user: SessionUser,
  filters: {
    areaId?: string | null;
    branchId?: string | null;
    lifecycleStage?: string | null;
    search?: string | null;
    page?: number;
    pageSize?: number;
  }
) {
  const scope = resolveOrgScope(user, filters.areaId ?? null, filters.branchId ?? null);
  const stageParam = filters.lifecycleStage && filters.lifecycleStage !== 'ALL' ? filters.lifecycleStage : null;
  const searchParam = filters.search?.trim() ? `%${filters.search.trim().toLowerCase()}%` : null;
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 20));
  const offset = (page - 1) * pageSize;

  const countRes = await queryOne<{ total: string }>(
    `SELECT COUNT(*)::text AS total
     FROM customers c
     WHERE c.deleted_at IS NULL
       AND ($1::uuid IS NULL OR c.area_id = $1::uuid)
       AND ($2::uuid IS NULL OR c.branch_id = $2::uuid)
       AND ($3::text IS NULL OR c.lifecycle_stage = $3::text)
       AND ($4::text IS NULL OR LOWER(c.full_name) LIKE $4 OR LOWER(c.cif) LIKE $4)`,
    [scope.areaId, scope.branchId, stageParam, searchParam]
  );

  const { rows } = await query<{
    id: string;
    cif: string;
    full_name: string;
    phone: string | null;
    email: string | null;
    segment: string | null;
    area_id: string;
    area_name: string;
    branch_name: string | null;
    lifecycle_stage: string;
    leads_count: string;
    apps_count: string;
    cards_count: string;
    total_spending: string;
    tx_volume: string;
    last_tx_date: string | null;
  }>(
    `SELECT
        c.id, c.cif, c.full_name, c.phone, c.email, c.segment,
        c.area_id, a.name AS area_name, b.name AS branch_name,
        c.lifecycle_stage,
        (SELECT COUNT(*) FROM leads l WHERE l.customer_id = c.id AND l.deleted_at IS NULL)::text AS leads_count,
        (SELECT COUNT(*) FROM applications ap WHERE ap.customer_id = c.id AND ap.deleted_at IS NULL)::text AS apps_count,
        (SELECT COUNT(*) FROM credit_cards cc WHERE cc.customer_id = c.id AND cc.deleted_at IS NULL)::text AS cards_count,
        COALESCE((SELECT SUM(tx_amount) FROM transactions t WHERE t.customer_id = c.id), 0)::text AS total_spending,
        (SELECT COUNT(*) FROM transactions t WHERE t.customer_id = c.id)::text AS tx_volume,
        (SELECT MAX(tx_date)::text FROM transactions t WHERE t.customer_id = c.id) AS last_tx_date
     FROM customers c
     JOIN areas a ON a.id = c.area_id
     LEFT JOIN branches b ON b.id = c.branch_id
     WHERE c.deleted_at IS NULL
       AND ($1::uuid IS NULL OR c.area_id = $1::uuid)
       AND ($2::uuid IS NULL OR c.branch_id = $2::uuid)
       AND ($3::text IS NULL OR c.lifecycle_stage = $3::text)
       AND ($4::text IS NULL OR LOWER(c.full_name) LIKE $4 OR LOWER(c.cif) LIKE $4)
     ORDER BY c.updated_at DESC
     LIMIT $5 OFFSET $6`,
    [scope.areaId, scope.branchId, stageParam, searchParam, pageSize, offset]
  );

  return {
    total: Number(countRes?.total ?? 0),
    page,
    pageSize,
    items: rows.map((r) => ({
      id: r.id,
      cif: r.cif,
      full_name: r.full_name,
      phoneMasked: maskPhone(r.phone),
      emailMasked: maskEmail(r.email),
      segment: r.segment,
      area_id: r.area_id,
      area_name: r.area_name,
      branch_name: r.branch_name,
      lifecycle_stage: r.lifecycle_stage,
      leads_count: Number(r.leads_count),
      apps_count: Number(r.apps_count),
      cards_count: Number(r.cards_count),
      total_spending: Number(r.total_spending),
      tx_volume: Number(r.tx_volume),
      last_tx_date: r.last_tx_date,
    })),
  };
}

export async function getCustomerProfile360(user: SessionUser, customerId: string, revealContact = false) {
  const cust = await queryOne<{
    id: string;
    cif: string;
    full_name: string;
    phone: string | null;
    email: string | null;
    segment: string | null;
    occupation: string | null;
    company_name: string | null;
    monthly_income: string | null;
    fund_balance: string | null;
    is_merchant: boolean;
    debtor_type: string | null;
    area_id: string;
    area_name: string;
    branch_id: string | null;
    branch_name: string | null;
    lifecycle_stage: string;
    notes: string | null;
    created_at: string;
  }>(
    `SELECT c.*, a.name AS area_name, b.name AS branch_name
     FROM customers c
     JOIN areas a ON a.id = c.area_id
     LEFT JOIN branches b ON b.id = c.branch_id
     WHERE c.id = $1 AND c.deleted_at IS NULL`,
    [customerId]
  );

  if (!cust) {
    throw new AuthorizationError('Customer not found.', 404);
  }
  assertRecordInScope(user, cust.area_id, cust.branch_id);

  const canUnmask =
    revealContact &&
    (user.roleCode === 'SUPER_ADMIN' || user.permissions.includes('customers.unmask_contact'));

  const [leadsRes, followUpsRes, appsRes, cardsRes, eventsRes, txRes] = await Promise.all([
    query(
      `SELECT l.id, l.lead_code, s.name AS stream_name, l.pipeline_status, ps.label AS pipeline_label,
              l.follow_up_status, l.lead_received_date::text, l.pic_name, l.credit_card_type,
              l.proposed_limit::text, l.next_action, l.reporting_period
       FROM leads l
       JOIN acquisition_streams s ON s.id = l.stream_id
       JOIN pipeline_statuses ps ON ps.code = l.pipeline_status
       WHERE l.customer_id = $1 AND l.deleted_at IS NULL
       ORDER BY l.lead_received_date DESC`,
      [customerId]
    ),
    query(
      `SELECT fa.id, fa.channel, fa.outcome, fa.previous_status, fa.new_status,
              fa.pic_name, fa.notes, fa.next_action, fa.followed_up_at::text
       FROM follow_up_activities fa
       WHERE fa.customer_id = $1
       ORDER BY fa.followed_up_at DESC`,
      [customerId]
    ),
    query(
      `SELECT ap.id, ap.application_ref, s.short_label AS stream_name, ap.credit_card_type,
              ap.proposed_limit::text, ap.approved_limit::text, ap.status, ap.rejection_reason,
              ap.submission_date::text, ap.approval_date::text, ap.reporting_period
       FROM applications ap
       JOIN acquisition_streams s ON s.id = ap.stream_id
       WHERE ap.customer_id = $1 AND ap.deleted_at IS NULL
       ORDER BY ap.created_at DESC`,
      [customerId]
    ),
    query(
      `SELECT cc.id, cc.card_ref, cc.masked_card_number, cc.card_type, cc.credit_limit::text,
              cc.current_lifecycle_status, cc.approval_date::text, cc.delivery_date::text,
              cc.activation_date::text, cc.first_transaction_date::text, cc.last_transaction_date::text,
              cc.total_transaction_volume, cc.total_transaction_amount::text, cc.estimated_revenue::text
       FROM credit_cards cc
       WHERE cc.customer_id = $1 AND cc.deleted_at IS NULL
       ORDER BY cc.approval_date DESC`,
      [customerId]
    ),
    query(
      `SELECT ev.id, ev.credit_card_id, cc.card_ref, ev.from_status, ev.to_status,
              ev.event_date::text, ev.aging_days, ev.responsible_pic_name, ev.remarks
       FROM card_lifecycle_events ev
       JOIN credit_cards cc ON cc.id = ev.credit_card_id
       WHERE ev.customer_id = $1
       ORDER BY ev.event_date DESC`,
      [customerId]
    ),
    query(
      `SELECT t.id, t.tx_ref, cc.card_ref, t.merchant_name, t.merchant_category,
              t.tx_channel, t.tx_amount::text, t.estimated_mdr_revenue::text, t.tx_date::text, t.is_first_transaction
       FROM transactions t
       JOIN credit_cards cc ON cc.id = t.credit_card_id
       WHERE t.customer_id = $1
       ORDER BY t.tx_date DESC`,
      [customerId]
    ),
  ]);

  const totalSpending = txRes.rows.reduce((sum, t) => sum + Number(t.tx_amount), 0);
  const totalRevenue = txRes.rows.reduce((sum, t) => sum + Number(t.estimated_mdr_revenue), 0);

  return {
    customer: {
      id: cust.id,
      cif: cust.cif,
      fullName: cust.full_name,
      phone: canUnmask ? cust.phone : maskPhone(cust.phone),
      email: canUnmask ? cust.email : maskEmail(cust.email),
      isContactUnmasked: canUnmask,
      segment: cust.segment,
      occupation: cust.occupation,
      companyName: cust.company_name,
      monthlyIncome: cust.monthly_income ? Number(cust.monthly_income) : null,
      fundBalance: cust.fund_balance ? Number(cust.fund_balance) : null,
      isMerchant: cust.is_merchant,
      debtorType: cust.debtor_type,
      areaId: cust.area_id,
      areaName: cust.area_name,
      branchName: cust.branch_name,
      lifecycleStage: cust.lifecycle_stage,
      notes: cust.notes,
      totalSpending,
      totalTxVolume: txRes.rows.length,
      estimatedRevenue: totalRevenue,
      lastTransactionDate: txRes.rows[0]?.tx_date ?? null,
    },
    leads: leadsRes.rows.map((l) => ({ ...l, proposed_limit: l.proposed_limit ? Number(l.proposed_limit) : null })),
    followUps: followUpsRes.rows,
    applications: appsRes.rows.map((a) => ({
      ...a,
      proposed_limit: a.proposed_limit ? Number(a.proposed_limit) : null,
      approved_limit: a.approved_limit ? Number(a.approved_limit) : null,
    })),
    creditCards: cardsRes.rows.map((c) => ({
      ...c,
      credit_limit: Number(c.credit_limit),
      total_transaction_amount: Number(c.total_transaction_amount),
      estimated_revenue: Number(c.estimated_revenue),
    })),
    lifecycleEvents: eventsRes.rows,
    transactions: txRes.rows.map((t) => ({
      ...t,
      tx_amount: Number(t.tx_amount),
      estimated_mdr_revenue: Number(t.estimated_mdr_revenue),
    })),
  };
}
