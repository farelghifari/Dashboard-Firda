import { query } from '@/lib/db/pool';
import { resolveOrgScope } from '@/lib/permissions/rbac';
import { safePct } from '@/lib/utils';
import type { SessionUser } from '@/types/domain';

export async function getOverviewDashboardData(
  user: SessionUser,
  period: string,
  requestedAreaId?: string | null
) {
  const scope = resolveOrgScope(user, requestedAreaId ?? null, null);
  const periodParam = period === 'ALL' ? null : period;

  const [kpiRes, txRes, targetRes, areaPerfRes, streamPerfRes, trendRes, cardFunnelRes] =
    await Promise.all([
      query<{
        unique_customers: string;
        total_leads: string;
        contacted_leads: string;
        interested_leads: string;
        submitted_apps: string;
        approved_cards: string;
        rejected_apps: string;
      }>(
        `SELECT
            COUNT(DISTINCT l.customer_id)::text AS unique_customers,
            COUNT(*)::text AS total_leads,
            COUNT(*) FILTER (WHERE l.follow_up_status <> 'NOT_STARTED')::text AS contacted_leads,
            COUNT(*) FILTER (WHERE l.pipeline_status IN ('INTERESTED','APPLICATION_IN_PROGRESS','APPLICATION_SUBMITTED','UNDER_REVIEW','APPROVED'))::text AS interested_leads,
            COUNT(*) FILTER (WHERE l.pipeline_status IN ('APPLICATION_SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED'))::text AS submitted_apps,
            COUNT(*) FILTER (WHERE l.pipeline_status = 'APPROVED')::text AS approved_cards,
            COUNT(*) FILTER (WHERE l.pipeline_status = 'REJECTED')::text AS rejected_apps
         FROM leads l
         WHERE l.deleted_at IS NULL
           AND ($1::text IS NULL OR l.reporting_period = $1::text)
           AND ($2::uuid IS NULL OR l.area_id = $2::uuid)
           AND ($3::uuid IS NULL OR l.branch_id = $3::uuid)`,
        [periodParam, scope.areaId, scope.branchId]
      ),
      query<{
        total_cards: string;
        activated_cards: string;
        transacting_cards: string;
        tx_volume: string;
        tx_amount: string;
        est_revenue: string;
      }>(
        `WITH scoped_cards AS (
           SELECT id, current_lifecycle_status, activation_date
           FROM credit_cards
           WHERE deleted_at IS NULL
             AND ($1::text IS NULL OR reporting_period = $1::text)
             AND ($2::uuid IS NULL OR area_id = $2::uuid)
             AND ($3::uuid IS NULL OR branch_id = $3::uuid)
         ),
         scoped_tx AS (
           SELECT
             COUNT(*)::bigint AS tx_volume,
             COALESCE(SUM(tx_amount), 0)::numeric AS tx_amount,
             COALESCE(SUM(estimated_mdr_revenue), 0)::numeric AS est_revenue,
             COUNT(DISTINCT credit_card_id)::bigint AS active_tx_cards
           FROM transactions
           WHERE ($1::text IS NULL OR reporting_period = $1::text)
             AND ($2::uuid IS NULL OR area_id = $2::uuid)
             AND ($3::uuid IS NULL OR branch_id = $3::uuid)
         )
         SELECT
           (SELECT COUNT(*) FROM scoped_cards)::text AS total_cards,
           (SELECT COUNT(*) FROM scoped_cards WHERE activation_date IS NOT NULL)::text AS activated_cards,
           (SELECT COUNT(*) FROM scoped_cards WHERE current_lifecycle_status IN ('FIRST_TRANSACTION','ACTIVE_TRANSACTING'))::text AS transacting_cards,
           (SELECT tx_volume FROM scoped_tx)::text AS tx_volume,
           (SELECT tx_amount FROM scoped_tx)::text AS tx_amount,
           (SELECT est_revenue FROM scoped_tx)::text AS est_revenue`,
        [periodParam, scope.areaId, scope.branchId]
      ),
      query<{
        target_leads: string;
        target_approved: string;
        target_activated: string;
        target_tx_amount: string;
      }>(
        `SELECT
            COALESCE(SUM(target_leads), 0)::text AS target_leads,
            COALESCE(SUM(target_approved_cards), 0)::text AS target_approved,
            COALESCE(SUM(target_activated_cards), 0)::text AS target_activated,
            COALESCE(SUM(target_tx_amount), 0)::text AS target_tx_amount
         FROM monthly_targets
         WHERE ($1::text IS NULL OR reporting_period = $1::text)
           AND ($2::uuid IS NULL OR area_id = $2::uuid)`,
        [periodParam, scope.areaId]
      ),
      query<{
        area_id: string;
        area_code: string;
        area_name: string;
        leads: string;
        approved: string;
        activated: string;
        transacting: string;
        tx_amount: string;
        target_approved: string;
      }>(
        `SELECT
            a.id AS area_id,
            a.code AS area_code,
            a.name AS area_name,
            COALESCE(ld.leads, 0)::text AS leads,
            COALESCE(ld.approved, 0)::text AS approved,
            COALESCE(cc.activated, 0)::text AS activated,
            COALESCE(cc.transacting, 0)::text AS transacting,
            COALESCE(tx.tx_amount, 0)::text AS tx_amount,
            COALESCE(mt.target_approved, 0)::text AS target_approved
         FROM areas a
         LEFT JOIN (
           SELECT area_id, COUNT(*) AS leads, COUNT(*) FILTER (WHERE pipeline_status = 'APPROVED') AS approved
           FROM leads
           WHERE deleted_at IS NULL AND ($1::text IS NULL OR reporting_period = $1::text)
           GROUP BY area_id
         ) ld ON ld.area_id = a.id
         LEFT JOIN (
           SELECT area_id,
                  COUNT(*) FILTER (WHERE activation_date IS NOT NULL) AS activated,
                  COUNT(*) FILTER (WHERE current_lifecycle_status IN ('FIRST_TRANSACTION','ACTIVE_TRANSACTING')) AS transacting
           FROM credit_cards
           WHERE deleted_at IS NULL AND ($1::text IS NULL OR reporting_period = $1::text)
           GROUP BY area_id
         ) cc ON cc.area_id = a.id
         LEFT JOIN (
           SELECT area_id, SUM(tx_amount) AS tx_amount
           FROM transactions
           WHERE ($1::text IS NULL OR reporting_period = $1::text)
           GROUP BY area_id
         ) tx ON tx.area_id = a.id
         LEFT JOIN (
           SELECT area_id, SUM(target_approved_cards) AS target_approved
           FROM monthly_targets
           WHERE ($1::text IS NULL OR reporting_period = $1::text)
           GROUP BY area_id
         ) mt ON mt.area_id = a.id
         WHERE a.deleted_at IS NULL AND a.is_active = TRUE
           AND ($2::uuid IS NULL OR a.id = $2::uuid)
         ORDER BY COALESCE(ld.approved, 0) DESC, a.name`,
        [periodParam, scope.areaId]
      ),
      query<{
        stream_id: string;
        stream_code: string;
        stream_name: string;
        leads: string;
        approved: string;
        tx_amount: string;
      }>(
        `SELECT
            s.id AS stream_id,
            s.code AS stream_code,
            s.short_label AS stream_name,
            COALESCE(ld.leads, 0)::text AS leads,
            COALESCE(ld.approved, 0)::text AS approved,
            COALESCE(cc.tx_amount, 0)::text AS tx_amount
         FROM acquisition_streams s
         LEFT JOIN (
           SELECT stream_id, COUNT(*) AS leads, COUNT(*) FILTER (WHERE pipeline_status = 'APPROVED') AS approved
           FROM leads
           WHERE deleted_at IS NULL
             AND ($1::text IS NULL OR reporting_period = $1::text)
             AND ($2::uuid IS NULL OR area_id = $2::uuid)
             AND ($3::uuid IS NULL OR branch_id = $3::uuid)
           GROUP BY stream_id
         ) ld ON ld.stream_id = s.id
         LEFT JOIN (
           SELECT stream_id, SUM(total_transaction_amount) AS tx_amount
           FROM credit_cards
           WHERE deleted_at IS NULL
             AND ($1::text IS NULL OR reporting_period = $1::text)
             AND ($2::uuid IS NULL OR area_id = $2::uuid)
             AND ($3::uuid IS NULL OR branch_id = $3::uuid)
           GROUP BY stream_id
         ) cc ON cc.stream_id = s.id
         WHERE s.is_active = TRUE
         ORDER BY s.display_order`,
        [periodParam, scope.areaId, scope.branchId]
      ),
      query<{
        period: string;
        label: string;
        leads: string;
        approved: string;
        activated: string;
        tx_amount: string;
      }>(
        `SELECT
            rp.period_code AS period,
            rp.label,
            COALESCE(ld.leads, 0)::text AS leads,
            COALESCE(ld.approved, 0)::text AS approved,
            COALESCE(cc.activated, 0)::text AS activated,
            COALESCE(tx.tx_amount, 0)::text AS tx_amount
         FROM reporting_periods rp
         LEFT JOIN (
           SELECT reporting_period, COUNT(*) AS leads, COUNT(*) FILTER (WHERE pipeline_status = 'APPROVED') AS approved
           FROM leads
           WHERE deleted_at IS NULL
             AND ($1::uuid IS NULL OR area_id = $1::uuid)
             AND ($2::uuid IS NULL OR branch_id = $2::uuid)
           GROUP BY reporting_period
         ) ld ON ld.reporting_period = rp.period_code
         LEFT JOIN (
           SELECT reporting_period, COUNT(*) FILTER (WHERE activation_date IS NOT NULL) AS activated
           FROM credit_cards
           WHERE deleted_at IS NULL
             AND ($1::uuid IS NULL OR area_id = $1::uuid)
             AND ($2::uuid IS NULL OR branch_id = $2::uuid)
           GROUP BY reporting_period
         ) cc ON cc.reporting_period = rp.period_code
         LEFT JOIN (
           SELECT reporting_period, SUM(tx_amount) AS tx_amount
           FROM transactions
           WHERE ($1::uuid IS NULL OR area_id = $1::uuid)
             AND ($2::uuid IS NULL OR branch_id = $2::uuid)
           GROUP BY reporting_period
         ) tx ON tx.reporting_period = rp.period_code
         ORDER BY rp.period_code ASC`,
        [scope.areaId, scope.branchId]
      ),
      query<{ status: string; count: string }>(
        `SELECT current_lifecycle_status AS status, COUNT(*)::text AS count
         FROM credit_cards
         WHERE deleted_at IS NULL
           AND ($1::text IS NULL OR reporting_period = $1::text)
           AND ($2::uuid IS NULL OR area_id = $2::uuid)
           AND ($3::uuid IS NULL OR branch_id = $3::uuid)
         GROUP BY current_lifecycle_status`,
        [periodParam, scope.areaId, scope.branchId]
      ),
    ]);

  const k = kpiRes.rows[0];
  const t = txRes.rows[0];
  const tgt = targetRes.rows[0];

  const totalLeads = Number(k?.total_leads ?? 0);
  const contactedLeads = Number(k?.contacted_leads ?? 0);
  const interestedLeads = Number(k?.interested_leads ?? 0);
  const submittedApps = Number(k?.submitted_apps ?? 0);
  const approvedCards = Number(k?.approved_cards ?? 0);
  const totalIssuedCards = Number(t?.total_cards ?? 0);
  const activatedCards = Number(t?.activated_cards ?? 0);
  const transactingCards = Number(t?.transacting_cards ?? 0);
  const txVolume = Number(t?.tx_volume ?? 0);
  const txAmount = Number(t?.tx_amount ?? 0);
  const estRevenue = Number(t?.est_revenue ?? 0);

  const stageCounts = new Map(cardFunnelRes.rows.map((r) => [r.status, Number(r.count)]));

  return {
    kpis: {
      uniqueCustomers: Number(k?.unique_customers ?? 0),
      totalLeads,
      contactedLeads,
      interestedLeads,
      submittedApps,
      approvedCards,
      rejectedApps: Number(k?.rejected_apps ?? 0),
      totalIssuedCards,
      activatedCards,
      transactingCards,
      txVolume,
      txAmount,
      estRevenue,
      conversionRate: safePct(approvedCards, totalLeads),
      activationRate: safePct(activatedCards, totalIssuedCards),
      utilizationRate: safePct(transactingCards, activatedCards),
      targetLeads: Number(tgt?.target_leads ?? 0),
      targetApproved: Number(tgt?.target_approved ?? 0),
      targetActivated: Number(tgt?.target_activated ?? 0),
      targetTxAmount: Number(tgt?.target_tx_amount ?? 0),
    },
    acquisitionFunnel: [
      { stage: 'Total Leads', count: totalLeads, key: 'ALL' },
      { stage: 'Contacted', count: contactedLeads, key: 'CONTACTED' },
      { stage: 'Interested', count: interestedLeads, key: 'INTERESTED' },
      { stage: 'Submitted', count: submittedApps, key: 'APPLICATION_SUBMITTED' },
      { stage: 'Approved', count: approvedCards, key: 'APPROVED' },
    ],
    cardLifecycleFunnel: [
      { stage: 'Approved', count: totalIssuedCards, status: 'APPROVED' },
      {
        stage: 'Production & Dispatch',
        count:
          (stageCounts.get('IN_PRODUCTION') ?? 0) +
          (stageCounts.get('DISPATCHED') ?? 0),
        status: 'IN_PRODUCTION',
      },
      {
        stage: 'Delivered / Received',
        count: (stageCounts.get('DELIVERED') ?? 0) + (stageCounts.get('RECEIVED') ?? 0),
        status: 'DELIVERED',
      },
      { stage: 'Activated', count: activatedCards, status: 'ACTIVATED' },
      { stage: 'Transacting', count: transactingCards, status: 'ACTIVE_TRANSACTING' },
    ],
    areaComparison: areaPerfRes.rows.map((r) => ({
      areaId: r.area_id,
      areaCode: r.area_code,
      areaName: r.area_name,
      leads: Number(r.leads),
      approved: Number(r.approved),
      activated: Number(r.activated),
      transacting: Number(r.transacting),
      txAmount: Number(r.tx_amount),
      targetApproved: Number(r.target_approved),
      conversionRate: safePct(Number(r.approved), Number(r.leads)),
    })),
    streamPerformance: streamPerfRes.rows.map((r) => ({
      streamId: r.stream_id,
      streamCode: r.stream_code,
      streamName: r.stream_name,
      leads: Number(r.leads),
      approved: Number(r.approved),
      txAmount: Number(r.tx_amount),
      conversionRate: safePct(Number(r.approved), Number(r.leads)),
    })),
    monthlyTrend: trendRes.rows.map((r) => ({
      period: r.period,
      label: r.label,
      leads: Number(r.leads),
      approved: Number(r.approved),
      activated: Number(r.activated),
      txAmount: Number(r.tx_amount),
    })),
  };
}
