import { query } from '@/lib/db/pool';
import { resolveOrgScope } from '@/lib/permissions/rbac';
import type { BusinessInsightItem, PriorityActionItem, SessionUser } from '@/types/domain';

interface ThresholdConfig {
  leadNoFollowupHighDays: number;
  cardNoActivationHighDays: number;
  cardDeliveredNoActMediumDays: number;
  cardActivatedNoTxMediumDays: number;
  lowConversionPct: number;
}

export async function getBiThresholds(): Promise<ThresholdConfig> {
  const { rows } = await query<{ key: string; value_json: { days?: number; pct?: number } }>(
    `SELECT key, value_json FROM system_settings WHERE category = 'BI_RULES'`
  );
  const map = new Map(rows.map((r) => [r.key, r.value_json]));
  return {
    leadNoFollowupHighDays: Number(map.get('bi.lead_no_followup_high_days')?.days ?? 7),
    cardNoActivationHighDays: Number(map.get('bi.card_no_activation_high_days')?.days ?? 14),
    cardDeliveredNoActMediumDays: Number(map.get('bi.card_delivered_no_activation_medium_days')?.days ?? 5),
    cardActivatedNoTxMediumDays: Number(map.get('bi.card_activated_no_tx_medium_days')?.days ?? 14),
    lowConversionPct: Number(map.get('bi.low_conversion_threshold_pct')?.pct ?? 18),
  };
}

export async function getPriorityActionList(
  user: SessionUser,
  filters?: { areaId?: string | null; priority?: string | null; limit?: number }
): Promise<PriorityActionItem[]> {
  const scope = resolveOrgScope(user, filters?.areaId ?? null, null);
  const thresholds = await getBiThresholds();
  const limit = Math.min(filters?.limit ?? 50, 200);

  // Dynamically evaluate actionable bottlenecks from actual database records
  const { rows } = await query<{
    rule_code: string;
    entity_type: 'LEAD' | 'CREDIT_CARD';
    entity_id: string;
    reference_code: string;
    customer_id: string;
    customer_name: string;
    customer_cif: string;
    area_id: string;
    area_name: string;
    branch_name: string | null;
    pic_name: string | null;
    issue: string;
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
    recommended_action: string;
    aging_days: number;
    due_date: string;
    rec_status: string | null;
    action_url: string;
  }>(
    `WITH ref_date AS (SELECT DATE '2026-12-13' AS today),
    lead_overdue AS (
      SELECT
        'LEAD_NO_FOLLOWUP_OVERDUE' AS rule_code,
        'LEAD'::text AS entity_type,
        l.id AS entity_id,
        l.lead_code AS reference_code,
        c.id AS customer_id,
        c.full_name AS customer_name,
        c.cif AS customer_cif,
        l.area_id,
        a.name AS area_name,
        b.name AS branch_name,
        COALESCE(l.pic_name, 'Unassigned') AS pic_name,
        'Lead untouched for ' || ((SELECT today FROM ref_date) - l.lead_received_date) || ' days (' || ps.label || ')' AS issue,
        'HIGH'::text AS priority,
        COALESCE(l.next_action, 'Assign PIC & execute initial RM outreach call immediately') AS recommended_action,
        ((SELECT today FROM ref_date) - l.lead_received_date)::int AS aging_days,
        COALESCE(l.next_follow_up_date, (SELECT today FROM ref_date) + 1)::text AS due_date,
        ar.status AS rec_status,
        '/follow-ups?leadId=' || l.id::text AS action_url
      FROM leads l
      JOIN customers c ON c.id = l.customer_id
      JOIN areas a ON a.id = l.area_id
      LEFT JOIN branches b ON b.id = l.branch_id
      JOIN pipeline_statuses ps ON ps.code = l.pipeline_status
      LEFT JOIN action_recommendations ar ON ar.rule_code = 'LEAD_NO_FOLLOWUP_OVERDUE' AND ar.entity_id = l.id
      WHERE l.deleted_at IS NULL
        AND l.follow_up_status = 'NOT_STARTED'
        AND l.pipeline_status IN ('NEW_LEAD', 'ASSIGNED', 'NOT_YET_CONTACTED')
        AND ((SELECT today FROM ref_date) - l.lead_received_date) > $3
        AND ($1::uuid IS NULL OR l.area_id = $1::uuid)
        AND ($2::uuid IS NULL OR l.branch_id = $2::uuid)
    ),
    card_unactivated_high AS (
      SELECT
        'CARD_APPROVED_NOT_ACTIVATED' AS rule_code,
        'CREDIT_CARD'::text AS entity_type,
        cc.id AS entity_id,
        cc.card_ref AS reference_code,
        c.id AS customer_id,
        c.full_name AS customer_name,
        c.cif AS customer_cif,
        cc.area_id,
        a.name AS area_name,
        b.name AS branch_name,
        COALESCE(u.full_name, 'Area Coordinator') AS pic_name,
        'Approved ' || ((SELECT today FROM ref_date) - cc.approval_date) || ' days ago — still ' || REPLACE(cc.current_lifecycle_status, '_', ' ') AS issue,
        'HIGH'::text AS priority,
        COALESCE(cc.next_action, 'Expedite delivery & guide cardholder activation via Livin') AS recommended_action,
        ((SELECT today FROM ref_date) - cc.approval_date)::int AS aging_days,
        ((SELECT today FROM ref_date) + 2)::text AS due_date,
        ar.status AS rec_status,
        '/transactions?cardId=' || cc.id::text AS action_url
      FROM credit_cards cc
      JOIN customers c ON c.id = cc.customer_id
      JOIN areas a ON a.id = cc.area_id
      LEFT JOIN branches b ON b.id = cc.branch_id
      LEFT JOIN users u ON u.id = cc.pic_user_id
      LEFT JOIN action_recommendations ar ON ar.rule_code = 'CARD_APPROVED_NOT_ACTIVATED' AND ar.entity_id = cc.id
      WHERE cc.deleted_at IS NULL
        AND cc.current_lifecycle_status IN ('APPROVED', 'IN_PRODUCTION', 'DISPATCHED', 'DELIVERED', 'RECEIVED')
        AND ((SELECT today FROM ref_date) - cc.approval_date) > $4
        AND ($1::uuid IS NULL OR cc.area_id = $1::uuid)
        AND ($2::uuid IS NULL OR cc.branch_id = $2::uuid)
    ),
    card_delivered_medium AS (
      SELECT
        'CARD_DELIVERED_NO_ACTIVATION' AS rule_code,
        'CREDIT_CARD'::text AS entity_type,
        cc.id AS entity_id,
        cc.card_ref AS reference_code,
        c.id AS customer_id,
        c.full_name AS customer_name,
        c.cif AS customer_cif,
        cc.area_id,
        a.name AS area_name,
        b.name AS branch_name,
        COALESCE(u.full_name, 'Area Coordinator') AS pic_name,
        'Card delivered ' || ((SELECT today FROM ref_date) - COALESCE(cc.delivery_date, cc.approval_date)) || ' days ago without activation' AS issue,
        'MEDIUM'::text AS priority,
        'Call cardholder to confirm physical receipt & assist Livin activation' AS recommended_action,
        ((SELECT today FROM ref_date) - COALESCE(cc.delivery_date, cc.approval_date))::int AS aging_days,
        ((SELECT today FROM ref_date) + 3)::text AS due_date,
        ar.status AS rec_status,
        '/transactions?cardId=' || cc.id::text AS action_url
      FROM credit_cards cc
      JOIN customers c ON c.id = cc.customer_id
      JOIN areas a ON a.id = cc.area_id
      LEFT JOIN branches b ON b.id = cc.branch_id
      LEFT JOIN users u ON u.id = cc.pic_user_id
      LEFT JOIN action_recommendations ar ON ar.rule_code = 'CARD_DELIVERED_NO_ACTIVATION' AND ar.entity_id = cc.id
      WHERE cc.deleted_at IS NULL
        AND cc.current_lifecycle_status IN ('DELIVERED', 'RECEIVED')
        AND ((SELECT today FROM ref_date) - cc.approval_date) <= $4
        AND ((SELECT today FROM ref_date) - COALESCE(cc.delivery_date, cc.approval_date)) > $5
        AND ($1::uuid IS NULL OR cc.area_id = $1::uuid)
        AND ($2::uuid IS NULL OR cc.branch_id = $2::uuid)
    ),
    card_activated_no_tx AS (
      SELECT
        'CARD_ACTIVATED_NO_TRANSACTION' AS rule_code,
        'CREDIT_CARD'::text AS entity_type,
        cc.id AS entity_id,
        cc.card_ref AS reference_code,
        c.id AS customer_id,
        c.full_name AS customer_name,
        c.cif AS customer_cif,
        cc.area_id,
        a.name AS area_name,
        b.name AS branch_name,
        COALESCE(u.full_name, 'Area Coordinator') AS pic_name,
        'Activated ' || ((SELECT today FROM ref_date) - cc.activation_date) || ' days ago with Rp 0 transaction' AS issue,
        'MEDIUM'::text AS priority,
        'Engage cardholder with welcome cashback / QRIS CC first-spend nudge' AS recommended_action,
        ((SELECT today FROM ref_date) - cc.activation_date)::int AS aging_days,
        ((SELECT today FROM ref_date) + 3)::text AS due_date,
        ar.status AS rec_status,
        '/transactions?cardId=' || cc.id::text AS action_url
      FROM credit_cards cc
      JOIN customers c ON c.id = cc.customer_id
      JOIN areas a ON a.id = cc.area_id
      LEFT JOIN branches b ON b.id = cc.branch_id
      LEFT JOIN users u ON u.id = cc.pic_user_id
      LEFT JOIN action_recommendations ar ON ar.rule_code = 'CARD_ACTIVATED_NO_TRANSACTION' AND ar.entity_id = cc.id
      WHERE cc.deleted_at IS NULL
        AND cc.current_lifecycle_status = 'ACTIVATED'
        AND cc.activation_date IS NOT NULL
        AND cc.total_transaction_volume = 0
        AND ((SELECT today FROM ref_date) - cc.activation_date) > $6
        AND ($1::uuid IS NULL OR cc.area_id = $1::uuid)
        AND ($2::uuid IS NULL OR cc.branch_id = $2::uuid)
    ),
    combined AS (
      SELECT * FROM lead_overdue
      UNION ALL
      SELECT * FROM card_unactivated_high
      UNION ALL
      SELECT * FROM card_delivered_medium
      UNION ALL
      SELECT * FROM card_activated_no_tx
    )
    SELECT * FROM combined
    WHERE COALESCE(rec_status, 'OPEN') NOT IN ('RESOLVED', 'DISMISSED')
      AND ($7::text IS NULL OR priority = $7::text)
    ORDER BY
      CASE priority WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END,
      aging_days DESC
    LIMIT $8`,
    [
      scope.areaId,
      scope.branchId,
      thresholds.leadNoFollowupHighDays,
      thresholds.cardNoActivationHighDays,
      thresholds.cardDeliveredNoActMediumDays,
      thresholds.cardActivatedNoTxMediumDays,
      filters?.priority ?? null,
      limit,
    ]
  );

  return rows.map((r) => ({
    id: `${r.rule_code}:${r.entity_id}`,
    ruleCode: r.rule_code,
    entityType: r.entity_type,
    entityId: r.entity_id,
    referenceCode: r.reference_code,
    customerId: r.customer_id,
    customerName: r.customer_name,
    customerCif: r.customer_cif,
    areaId: r.area_id,
    areaName: r.area_name,
    branchName: r.branch_name,
    picName: r.pic_name,
    issue: r.issue,
    priority: r.priority,
    recommendedAction: r.recommended_action,
    agingDays: Number(r.aging_days),
    dueDate: r.due_date,
    status: (r.rec_status as PriorityActionItem['status']) ?? 'OPEN',
    actionUrl: r.action_url,
  }));
}

export async function generateBusinessInsights(
  user: SessionUser,
  period: string,
  requestedAreaId?: string | null
): Promise<BusinessInsightItem[]> {
  const scope = resolveOrgScope(user, requestedAreaId ?? null, null);
  const periodParam = period === 'ALL' ? null : period;
  const thresholds = await getBiThresholds();
  const insights: BusinessInsightItem[] = [];

  // 1. Area with highest untouched leads
  const untouchedArea = await query<{ area_id: string; area_name: string; untouched_cnt: string }>(
    `SELECT a.id AS area_id, a.name AS area_name, COUNT(*)::text AS untouched_cnt
     FROM leads l
     JOIN areas a ON a.id = l.area_id
     WHERE l.deleted_at IS NULL
       AND l.follow_up_status = 'NOT_STARTED'
       AND ($1::text IS NULL OR l.reporting_period = $1::text)
       AND ($2::uuid IS NULL OR l.area_id = $2::uuid)
     GROUP BY a.id, a.name
     ORDER BY COUNT(*) DESC
     LIMIT 1`,
    [periodParam, scope.areaId]
  );
  if (untouchedArea.rows[0] && Number(untouchedArea.rows[0].untouched_cnt) > 0) {
    const row = untouchedArea.rows[0];
    insights.push({
      id: 'acq-untouched-area',
      domain: 'ACQUISITION',
      severity: Number(row.untouched_cnt) >= 8 ? 'HIGH' : 'MEDIUM',
      title: `Highest Untouched Lead Backlog: ${row.area_name}`,
      metricLabel: 'Untouched Leads',
      metricValue: `${row.untouched_cnt} leads`,
      description: `${row.area_name} currently holds the largest queue of leads not yet followed up in the selected scope.`,
      recommendedAction: 'Reassign idle leads to active RMs and trigger same-day outreach sprint.',
      drilldownUrl: `/acquisition?areaId=${row.area_id}&followUpStatus=NOT_STARTED`,
    });
  }

  // 2. Lowest conversion stream
  const lowStream = await query<{
    stream_id: string;
    stream_name: string;
    total_leads: string;
    approved_cnt: string;
    conv_pct: string;
  }>(
    `SELECT s.id AS stream_id, s.short_label AS stream_name,
            COUNT(*)::text AS total_leads,
            COUNT(*) FILTER (WHERE l.pipeline_status = 'APPROVED')::text AS approved_cnt,
            ROUND(
              (COUNT(*) FILTER (WHERE l.pipeline_status = 'APPROVED')::numeric / NULLIF(COUNT(*), 0)) * 100, 1
            )::text AS conv_pct
     FROM leads l
     JOIN acquisition_streams s ON s.id = l.stream_id
     WHERE l.deleted_at IS NULL
       AND ($1::text IS NULL OR l.reporting_period = $1::text)
       AND ($2::uuid IS NULL OR l.area_id = $2::uuid)
     GROUP BY s.id, s.short_label
     HAVING COUNT(*) >= 5
     ORDER BY (COUNT(*) FILTER (WHERE l.pipeline_status = 'APPROVED')::numeric / NULLIF(COUNT(*), 0)) ASC
     LIMIT 1`,
    [periodParam, scope.areaId]
  );
  if (lowStream.rows[0]) {
    const row = lowStream.rows[0];
    const conv = Number(row.conv_pct);
    insights.push({
      id: 'acq-low-stream',
      domain: 'ACQUISITION',
      severity: conv < thresholds.lowConversionPct ? 'HIGH' : 'MEDIUM',
      title: `Lowest Conversion Stream: ${row.stream_name}`,
      metricLabel: 'Lead-to-Approval',
      metricValue: `${conv}% (${row.approved_cnt}/${row.total_leads})`,
      description: `${row.stream_name} trails other streams in lead-to-approval conversion.`,
      recommendedAction: 'Review pre-screening income/fund thresholds and pitch matching card tier.',
      drilldownUrl: `/acquisition?streamId=${row.stream_id}`,
    });
  }

  // 3. Top performing branch in acquisition
  const topBranch = await query<{ branch_name: string; area_name: string; approved_cnt: string }>(
    `SELECT b.name AS branch_name, a.name AS area_name,
            COUNT(*) FILTER (WHERE l.pipeline_status = 'APPROVED')::text AS approved_cnt
     FROM leads l
     JOIN branches b ON b.id = l.branch_id
     JOIN areas a ON a.id = l.area_id
     WHERE l.deleted_at IS NULL
       AND ($1::text IS NULL OR l.reporting_period = $1::text)
       AND ($2::uuid IS NULL OR l.area_id = $2::uuid)
     GROUP BY b.id, b.name, a.name
     ORDER BY COUNT(*) FILTER (WHERE l.pipeline_status = 'APPROVED') DESC
     LIMIT 1`,
    [periodParam, scope.areaId]
  );
  if (topBranch.rows[0]) {
    const row = topBranch.rows[0];
    insights.push({
      id: 'acq-top-branch',
      domain: 'ACQUISITION',
      severity: 'LOW',
      title: `Top Acquisition Branch: ${row.branch_name}`,
      metricLabel: 'Approved Apps',
      metricValue: `${row.approved_cnt} cards`,
      description: `${row.branch_name} (${row.area_name}) leads acquisition approvals in the current scope.`,
      recommendedAction: 'Replicate RM follow-up cadence & doc-collection checklist across peer branches.',
      drilldownUrl: `/acquisition?pipelineStatus=APPROVED`,
    });
  }

  // 4. Transaction Intelligence: Activated cards without transactions
  const zeroTxStats = await query<{ cnt: string; top_area: string | null }>(
    `WITH counts AS (
       SELECT cc.area_id, a.name AS area_name, COUNT(*) AS cnt
       FROM credit_cards cc
       JOIN areas a ON a.id = cc.area_id
       WHERE cc.deleted_at IS NULL
         AND cc.current_lifecycle_status = 'ACTIVATED'
         AND cc.total_transaction_volume = 0
         AND ($1::uuid IS NULL OR cc.area_id = $1::uuid)
       GROUP BY cc.area_id, a.name
     )
     SELECT COALESCE((SELECT SUM(cnt) FROM counts), 0)::text AS cnt,
            (SELECT area_name FROM counts ORDER BY cnt DESC LIMIT 1) AS top_area`,
    [scope.areaId]
  );
  if (Number(zeroTxStats.rows[0]?.cnt ?? 0) > 0) {
    const r = zeroTxStats.rows[0];
    insights.push({
      id: 'tx-activated-no-tx',
      domain: 'TRANSACTION',
      severity: Number(r.cnt) >= 10 ? 'HIGH' : 'MEDIUM',
      title: `Activated Cards Without Transactions`,
      metricLabel: 'Zero-Spend Active Cards',
      metricValue: `${r.cnt} cards`,
      description: `Cards are already activated${r.top_area ? ` (highest in ${r.top_area})` : ''} but have generated zero spending.`,
      recommendedAction: 'Launch targeted first-transaction promo (QRIS / dining cashback) via RM WhatsApp outreach.',
      drilldownUrl: `/transactions?filter=activated_no_tx`,
    });
  }

  // 5. Delivered/In-transit cards not yet activated
  const unactivatedStats = await query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt
     FROM credit_cards cc
     WHERE cc.deleted_at IS NULL
       AND cc.current_lifecycle_status IN ('APPROVED','IN_PRODUCTION','DISPATCHED','DELIVERED','RECEIVED')
       AND ($1::uuid IS NULL OR cc.area_id = $1::uuid)`,
    [scope.areaId]
  );
  if (Number(unactivatedStats.rows[0]?.cnt ?? 0) > 0) {
    insights.push({
      id: 'tx-unactivated-cards',
      domain: 'TRANSACTION',
      severity: 'HIGH',
      title: `Issuance-to-Activation Pipeline Lag`,
      metricLabel: 'Unactivated Approved Cards',
      metricValue: `${unactivatedStats.rows[0].cnt} cards`,
      description: 'Approved cards remain in production, courier dispatch, or delivered-not-activated stages.',
      recommendedAction: 'Prioritize Livin activation assistance for delivered cards and escalate courier SLAs.',
      drilldownUrl: `/transactions?filter=not_activated`,
    });
  }

  // 6. Top transacting branch
  const topTxBranch = await query<{ branch_name: string; area_name: string; total_amt: string }>(
    `SELECT b.name AS branch_name, a.name AS area_name, COALESCE(SUM(t.tx_amount), 0)::text AS total_amt
     FROM transactions t
     JOIN branches b ON b.id = t.branch_id
     JOIN areas a ON a.id = t.area_id
     WHERE ($1::text IS NULL OR t.reporting_period = $1::text)
       AND ($2::uuid IS NULL OR t.area_id = $2::uuid)
     GROUP BY b.id, b.name, a.name
     ORDER BY SUM(t.tx_amount) DESC
     LIMIT 1`,
    [periodParam, scope.areaId]
  );
  if (topTxBranch.rows[0] && Number(topTxBranch.rows[0].total_amt) > 0) {
    const row = topTxBranch.rows[0];
    const m = (Number(row.total_amt) / 1_000_000).toFixed(1);
    insights.push({
      id: 'tx-top-branch',
      domain: 'TRANSACTION',
      severity: 'LOW',
      title: `Highest Sales Volume Branch: ${row.branch_name}`,
      metricLabel: 'Transaction Volume (IDR)',
      metricValue: `Rp ${m}M`,
      description: `${row.branch_name} (${row.area_name}) drives the highest credit card spending volume.`,
      recommendedAction: 'Cross-sell limit upgrades & Signature cards to top-tier active spenders.',
      drilldownUrl: `/transactions`,
    });
  }

  return insights;
}
