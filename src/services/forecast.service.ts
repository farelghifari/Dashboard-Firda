import { query, queryOne } from '@/lib/db/pool';
import { resolveOrgScope } from '@/lib/permissions/rbac';
import type { SessionUser } from '@/types/domain';

export interface ForecastAssumptionDto {
  id: string;
  leadGrowthRate: number;
  conversionRateDelta: number;
  activationRateDelta: number;
  firstTxRateDelta: number;
  avgSpendMultiplier: number;
  conservativeFactor: number;
  optimisticFactor: number;
  lookbackMonths: number;
  methodologyNotes: string;
}

export interface ForecastMetricBlock {
  leads: number;
  applications: number;
  approvedCards: number;
  activatedCards: number;
  transactingCards: number;
  txVolume: number;
  txAmount: number;
}

export async function getForecastAssumptions(): Promise<ForecastAssumptionDto> {
  const row = await queryOne<{
    id: string;
    lead_growth_rate: string;
    conversion_rate_delta: string;
    activation_rate_delta: string;
    first_tx_rate_delta: string;
    avg_spend_multiplier: string;
    conservative_factor: string;
    optimistic_factor: string;
    lookback_months: number;
    methodology_notes: string | null;
  }>(
    `SELECT id, lead_growth_rate::text, conversion_rate_delta::text,
            activation_rate_delta::text, first_tx_rate_delta::text,
            avg_spend_multiplier::text, conservative_factor::text,
            optimistic_factor::text, lookback_months, methodology_notes
     FROM forecast_assumptions
     WHERE scope_type = 'REGION'
     LIMIT 1`
  );

  return {
    id: row?.id ?? '',
    leadGrowthRate: Number(row?.lead_growth_rate ?? 0.06),
    conversionRateDelta: Number(row?.conversion_rate_delta ?? 0.015),
    activationRateDelta: Number(row?.activation_rate_delta ?? 0.02),
    firstTxRateDelta: Number(row?.first_tx_rate_delta ?? 0.025),
    avgSpendMultiplier: Number(row?.avg_spend_multiplier ?? 1.04),
    conservativeFactor: Number(row?.conservative_factor ?? 0.85),
    optimisticFactor: Number(row?.optimistic_factor ?? 1.18),
    lookbackMonths: Number(row?.lookback_months ?? 3),
    methodologyNotes:
      row?.methodology_notes ??
      'Weighted trailing historical averages + prorated current-month run-rate (13/31 days elapsed) multiplied by funnel conversion ratios.',
  };
}

export async function updateForecastAssumptions(
  user: SessionUser,
  input: Omit<ForecastAssumptionDto, 'id'>
): Promise<ForecastAssumptionDto> {
  const row = await queryOne<{ id: string }>(
    `UPDATE forecast_assumptions SET
        lead_growth_rate = $1,
        conversion_rate_delta = $2,
        activation_rate_delta = $3,
        first_tx_rate_delta = $4,
        avg_spend_multiplier = $5,
        conservative_factor = $6,
        optimistic_factor = $7,
        lookback_months = $8,
        methodology_notes = COALESCE($9, methodology_notes),
        updated_by = $10
     WHERE scope_type = 'REGION'
     RETURNING id`,
    [
      input.leadGrowthRate,
      input.conversionRateDelta,
      input.activationRateDelta,
      input.firstTxRateDelta,
      input.avgSpendMultiplier,
      input.conservativeFactor,
      input.optimisticFactor,
      input.lookbackMonths,
      input.methodologyNotes ?? null,
      user.id,
    ]
  );

  return { id: row?.id ?? '', ...input };
}

function clampRate(val: number, min = 0.02, max = 0.98): number {
  return Math.min(max, Math.max(min, val));
}

function scaleForecast(base: ForecastMetricBlock, factor: number): ForecastMetricBlock {
  return {
    leads: Math.round(base.leads * factor),
    applications: Math.round(base.applications * factor),
    approvedCards: Math.round(base.approvedCards * factor),
    activatedCards: Math.round(base.activatedCards * factor),
    transactingCards: Math.round(base.transactingCards * factor),
    txVolume: Math.round(base.txVolume * factor),
    txAmount: Math.round(base.txAmount * factor),
  };
}

function computeEntityProjection(
  history: Array<{
    period: string;
    isCurrent: boolean;
    leads: number;
    submitted: number;
    approved: number;
    activated: number;
    transacting: number;
    txVolume: number;
    txAmount: number;
  }>,
  assumptions: ForecastAssumptionDto
) {
  // Partial-month proration factor for 2026-12 (Dec 1-13 out of 31 days)
  const currentElapsedRatio = 13 / 31;

  const fullMonths = history.filter((m) => !m.isCurrent);
  const currentMtd = history.find((m) => m.isCurrent);
  const priorMonth = fullMonths[fullMonths.length - 1] ?? {
    period: '2026-11',
    leads: 0,
    submitted: 0,
    approved: 0,
    activated: 0,
    transacting: 0,
    txVolume: 0,
    txAmount: 0,
  };

  const recentFull = fullMonths.slice(-assumptions.lookbackMonths);
  const n = recentFull.length;

  // Weighted moving average on completed months (most recent gets higher weight)
  let weightSum = 0;
  let weightedLeads = 0;
  let sumLeads = 0;
  let sumSubmitted = 0;
  let sumApproved = 0;
  let sumActivated = 0;
  let sumTransacting = 0;
  let sumTxVolume = 0;
  let sumTxAmount = 0;

  recentFull.forEach((m, idx) => {
    const w = idx + 1;
    weightSum += w;
    weightedLeads += m.leads * w;
    sumLeads += m.leads;
    sumSubmitted += m.submitted;
    sumApproved += m.approved;
    sumActivated += m.activated;
    sumTransacting += m.transacting;
    sumTxVolume += m.txVolume;
    sumTxAmount += m.txAmount;
  });

  const histAvgLeads = weightSum > 0 ? weightedLeads / weightSum : 0;
  const proratedCurrentLeads = currentMtd ? currentMtd.leads / currentElapsedRatio : histAvgLeads;
  // Blend 70% historical WMA + 30% prorated current-month run-rate so partial month never distorts projection
  const blendedLeads = histAvgLeads > 0 ? histAvgLeads * 0.7 + proratedCurrentLeads * 0.3 : proratedCurrentLeads;

  const baseAppRate = clampRate(sumLeads > 0 ? sumSubmitted / sumLeads : 0.45);
  const baseApprovalRate = clampRate(sumSubmitted > 0 ? sumApproved / sumSubmitted : 0.65);
  const baseActivationRate = clampRate(sumApproved > 0 ? sumActivated / sumApproved : 0.78);
  const baseFirstTxRate = clampRate(sumActivated > 0 ? sumTransacting / sumActivated : 0.72);

  const avgTxPerActiveCard = sumTransacting > 0 ? sumTxVolume / sumTransacting : 3.2;
  const avgSpendPerActiveCard = sumTransacting > 0 ? sumTxAmount / sumTransacting : 6_500_000;

  const projLeads = Math.max(0, blendedLeads * (1 + assumptions.leadGrowthRate));
  const projApps = projLeads * clampRate(baseAppRate + assumptions.conversionRateDelta * 0.5);
  const projApproved = projApps * clampRate(baseApprovalRate + assumptions.conversionRateDelta);
  const projActivated = projApproved * clampRate(baseActivationRate + assumptions.activationRateDelta);
  const projTransacting = projActivated * clampRate(baseFirstTxRate + assumptions.firstTxRateDelta);
  const projTxVolume = projTransacting * avgTxPerActiveCard;
  const projTxAmount = projTransacting * avgSpendPerActiveCard * assumptions.avgSpendMultiplier;

  const baseCase: ForecastMetricBlock = {
    leads: Math.round(projLeads),
    applications: Math.round(projApps),
    approvedCards: Math.round(projApproved),
    activatedCards: Math.round(projActivated),
    transactingCards: Math.round(projTransacting),
    txVolume: Math.round(projTxVolume),
    txAmount: Math.round(projTxAmount),
  };

  // Confidence score: depends on historical months available & sample volume
  const dataCoverage = Math.min(1, n / 3) * 65 + (sumLeads >= 20 ? 25 : (sumLeads / 20) * 25) + 10 * currentElapsedRatio;
  const confidenceScore = Number(Math.min(96, Math.max(35, dataCoverage)).toFixed(1));

  return {
    priorMonthFull: {
      leads: priorMonth.leads,
      applications: priorMonth.submitted,
      approvedCards: priorMonth.approved,
      activatedCards: priorMonth.activated,
      transactingCards: priorMonth.transacting,
      txVolume: priorMonth.txVolume,
      txAmount: priorMonth.txAmount,
    },
    currentMtdActual: {
      leads: currentMtd?.leads ?? 0,
      applications: currentMtd?.submitted ?? 0,
      approvedCards: currentMtd?.approved ?? 0,
      activatedCards: currentMtd?.activated ?? 0,
      transactingCards: currentMtd?.transacting ?? 0,
      txVolume: currentMtd?.txVolume ?? 0,
      txAmount: currentMtd?.txAmount ?? 0,
    },
    proratedCurrentRunRate: {
      leads: Math.round(proratedCurrentLeads),
      elapsedDays: 13,
      totalDays: 31,
      elapsedPct: Number((currentElapsedRatio * 100).toFixed(1)),
    },
    rates: {
      submissionRatePct: Number((baseAppRate * 100).toFixed(1)),
      approvalRatePct: Number((baseApprovalRate * 100).toFixed(1)),
      activationRatePct: Number((baseActivationRate * 100).toFixed(1)),
      firstTxRatePct: Number((baseFirstTxRate * 100).toFixed(1)),
      avgSpendPerActiveCard: Math.round(avgSpendPerActiveCard),
    },
    scenarios: {
      conservative: scaleForecast(baseCase, assumptions.conservativeFactor),
      baseCase,
      optimistic: scaleForecast(baseCase, assumptions.optimisticFactor),
    },
    confidenceScore,
  };
}

export async function generateForecastReport(user: SessionUser, requestedAreaId?: string | null) {
  const scope = resolveOrgScope(user, requestedAreaId ?? null, null);
  const assumptions = await getForecastAssumptions();

  const [histRes, targetRes, areaHistRes, branchHistRes, streamHistRes] = await Promise.all([
    query<{
      period: string;
      is_current: boolean;
      leads: string;
      submitted: string;
      approved: string;
      activated: string;
      transacting: string;
      tx_volume: string;
      tx_amount: string;
    }>(
      `SELECT
          rp.period_code AS period,
          rp.is_current,
          COALESCE(ld.leads, 0)::text AS leads,
          COALESCE(ld.submitted, 0)::text AS submitted,
          COALESCE(ld.approved, 0)::text AS approved,
          COALESCE(cc.activated, 0)::text AS activated,
          COALESCE(cc.transacting, 0)::text AS transacting,
          COALESCE(tx.tx_volume, 0)::text AS tx_volume,
          COALESCE(tx.tx_amount, 0)::text AS tx_amount
       FROM reporting_periods rp
       LEFT JOIN (
         SELECT reporting_period,
                COUNT(*) AS leads,
                COUNT(*) FILTER (WHERE pipeline_status IN ('APPLICATION_SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED')) AS submitted,
                COUNT(*) FILTER (WHERE pipeline_status = 'APPROVED') AS approved
         FROM leads
         WHERE deleted_at IS NULL AND ($1::uuid IS NULL OR area_id = $1::uuid) AND ($2::uuid IS NULL OR branch_id = $2::uuid)
         GROUP BY reporting_period
       ) ld ON ld.reporting_period = rp.period_code
       LEFT JOIN (
         SELECT reporting_period,
                COUNT(*) FILTER (WHERE activation_date IS NOT NULL) AS activated,
                COUNT(*) FILTER (WHERE first_transaction_date IS NOT NULL) AS transacting
         FROM credit_cards
         WHERE deleted_at IS NULL AND ($1::uuid IS NULL OR area_id = $1::uuid) AND ($2::uuid IS NULL OR branch_id = $2::uuid)
         GROUP BY reporting_period
       ) cc ON cc.reporting_period = rp.period_code
       LEFT JOIN (
         SELECT reporting_period, COUNT(*) AS tx_volume, SUM(tx_amount) AS tx_amount
         FROM transactions
         WHERE ($1::uuid IS NULL OR area_id = $1::uuid) AND ($2::uuid IS NULL OR branch_id = $2::uuid)
         GROUP BY reporting_period
       ) tx ON tx.reporting_period = rp.period_code
       ORDER BY rp.period_code ASC`,
      [scope.areaId, scope.branchId]
    ),
    query<{
      target_leads: string;
      target_applications: string;
      target_approved: string;
      target_activated: string;
      target_transacting: string;
      target_tx_volume: string;
      target_tx_amount: string;
    }>(
      `SELECT
          COALESCE(SUM(target_leads), 0)::text AS target_leads,
          COALESCE(SUM(target_applications), 0)::text AS target_applications,
          COALESCE(SUM(target_approved_cards), 0)::text AS target_approved,
          COALESCE(SUM(target_activated_cards), 0)::text AS target_activated,
          COALESCE(SUM(target_transacting_cards), 0)::text AS target_transacting,
          COALESCE(SUM(target_tx_volume), 0)::text AS target_tx_volume,
          COALESCE(SUM(target_tx_amount), 0)::text AS target_tx_amount
       FROM monthly_targets
       WHERE reporting_period = '2026-12'
         AND ($1::uuid IS NULL OR area_id = $1::uuid)`,
      [scope.areaId]
    ),
    query<{
      area_id: string;
      area_name: string;
      period: string;
      is_current: boolean;
      leads: string;
      submitted: string;
      approved: string;
      activated: string;
      transacting: string;
      tx_volume: string;
      tx_amount: string;
    }>(
      `SELECT a.id AS area_id, a.name AS area_name, rp.period_code AS period, rp.is_current,
              COALESCE(ld.leads, 0)::text AS leads,
              COALESCE(ld.submitted, 0)::text AS submitted,
              COALESCE(ld.approved, 0)::text AS approved,
              COALESCE(cc.activated, 0)::text AS activated,
              COALESCE(cc.transacting, 0)::text AS transacting,
              COALESCE(tx.tx_volume, 0)::text AS tx_volume,
              COALESCE(tx.tx_amount, 0)::text AS tx_amount
       FROM areas a
       CROSS JOIN reporting_periods rp
       LEFT JOIN (
         SELECT area_id, reporting_period, COUNT(*) AS leads,
                COUNT(*) FILTER (WHERE pipeline_status IN ('APPLICATION_SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED')) AS submitted,
                COUNT(*) FILTER (WHERE pipeline_status = 'APPROVED') AS approved
         FROM leads WHERE deleted_at IS NULL GROUP BY area_id, reporting_period
       ) ld ON ld.area_id = a.id AND ld.reporting_period = rp.period_code
       LEFT JOIN (
         SELECT area_id, reporting_period,
                COUNT(*) FILTER (WHERE activation_date IS NOT NULL) AS activated,
                COUNT(*) FILTER (WHERE first_transaction_date IS NOT NULL) AS transacting
         FROM credit_cards WHERE deleted_at IS NULL GROUP BY area_id, reporting_period
       ) cc ON cc.area_id = a.id AND cc.reporting_period = rp.period_code
       LEFT JOIN (
         SELECT area_id, reporting_period, COUNT(*) AS tx_volume, SUM(tx_amount) AS tx_amount
         FROM transactions GROUP BY area_id, reporting_period
       ) tx ON tx.area_id = a.id AND tx.reporting_period = rp.period_code
       WHERE a.deleted_at IS NULL AND ($1::uuid IS NULL OR a.id = $1::uuid)
       ORDER BY a.name, rp.period_code`,
      [scope.areaId]
    ),
    query<{
      branch_id: string;
      branch_name: string;
      area_name: string;
      period: string;
      is_current: boolean;
      leads: string;
      submitted: string;
      approved: string;
      activated: string;
      transacting: string;
      tx_volume: string;
      tx_amount: string;
    }>(
      `SELECT b.id AS branch_id, b.name AS branch_name, a.name AS area_name, rp.period_code AS period, rp.is_current,
              COALESCE(ld.leads, 0)::text AS leads,
              COALESCE(ld.submitted, 0)::text AS submitted,
              COALESCE(ld.approved, 0)::text AS approved,
              COALESCE(cc.activated, 0)::text AS activated,
              COALESCE(cc.transacting, 0)::text AS transacting,
              COALESCE(tx.tx_volume, 0)::text AS tx_volume,
              COALESCE(tx.tx_amount, 0)::text AS tx_amount
       FROM branches b
       JOIN areas a ON a.id = b.area_id
       CROSS JOIN reporting_periods rp
       LEFT JOIN (
         SELECT branch_id, reporting_period, COUNT(*) AS leads,
                COUNT(*) FILTER (WHERE pipeline_status IN ('APPLICATION_SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED')) AS submitted,
                COUNT(*) FILTER (WHERE pipeline_status = 'APPROVED') AS approved
         FROM leads WHERE deleted_at IS NULL GROUP BY branch_id, reporting_period
       ) ld ON ld.branch_id = b.id AND ld.reporting_period = rp.period_code
       LEFT JOIN (
         SELECT branch_id, reporting_period,
                COUNT(*) FILTER (WHERE activation_date IS NOT NULL) AS activated,
                COUNT(*) FILTER (WHERE first_transaction_date IS NOT NULL) AS transacting
         FROM credit_cards WHERE deleted_at IS NULL GROUP BY branch_id, reporting_period
       ) cc ON cc.branch_id = b.id AND cc.reporting_period = rp.period_code
       LEFT JOIN (
         SELECT branch_id, reporting_period, COUNT(*) AS tx_volume, SUM(tx_amount) AS tx_amount
         FROM transactions GROUP BY branch_id, reporting_period
       ) tx ON tx.branch_id = b.id AND tx.reporting_period = rp.period_code
       WHERE b.deleted_at IS NULL AND ($1::uuid IS NULL OR b.area_id = $1::uuid) AND ($2::uuid IS NULL OR b.id = $2::uuid)
       ORDER BY b.name, rp.period_code`,
      [scope.areaId, scope.branchId]
    ),
    query<{
      stream_id: string;
      stream_name: string;
      period: string;
      is_current: boolean;
      leads: string;
      submitted: string;
      approved: string;
      activated: string;
      transacting: string;
      tx_volume: string;
      tx_amount: string;
    }>(
      `SELECT s.id AS stream_id, s.short_label AS stream_name, rp.period_code AS period, rp.is_current,
              COALESCE(ld.leads, 0)::text AS leads,
              COALESCE(ld.submitted, 0)::text AS submitted,
              COALESCE(ld.approved, 0)::text AS approved,
              COALESCE(cc.activated, 0)::text AS activated,
              COALESCE(cc.transacting, 0)::text AS transacting,
              COALESCE(tx.tx_volume, 0)::text AS tx_volume,
              COALESCE(tx.tx_amount, 0)::text AS tx_amount
       FROM acquisition_streams s
       CROSS JOIN reporting_periods rp
       LEFT JOIN (
         SELECT stream_id, reporting_period, COUNT(*) AS leads,
                COUNT(*) FILTER (WHERE pipeline_status IN ('APPLICATION_SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED')) AS submitted,
                COUNT(*) FILTER (WHERE pipeline_status = 'APPROVED') AS approved
         FROM leads WHERE deleted_at IS NULL AND ($1::uuid IS NULL OR area_id = $1::uuid)
         GROUP BY stream_id, reporting_period
       ) ld ON ld.stream_id = s.id AND ld.reporting_period = rp.period_code
       LEFT JOIN (
         SELECT stream_id, reporting_period,
                COUNT(*) FILTER (WHERE activation_date IS NOT NULL) AS activated,
                COUNT(*) FILTER (WHERE first_transaction_date IS NOT NULL) AS transacting
         FROM credit_cards WHERE deleted_at IS NULL AND ($1::uuid IS NULL OR area_id = $1::uuid)
         GROUP BY stream_id, reporting_period
       ) cc ON cc.stream_id = s.id AND cc.reporting_period = rp.period_code
       LEFT JOIN (
         SELECT cc2.stream_id, t.reporting_period, COUNT(*) AS tx_volume, SUM(t.tx_amount) AS tx_amount
         FROM transactions t
         JOIN credit_cards cc2 ON cc2.id = t.credit_card_id
         WHERE ($1::uuid IS NULL OR t.area_id = $1::uuid)
         GROUP BY cc2.stream_id, t.reporting_period
       ) tx ON tx.stream_id = s.id AND tx.reporting_period = rp.period_code
       WHERE s.is_active = TRUE
       ORDER BY s.display_order, rp.period_code`,
      [scope.areaId]
    ),
  ]);

  const toSeries = (rows: typeof histRes.rows) =>
    rows.map((r) => ({
      period: r.period,
      isCurrent: r.is_current,
      leads: Number(r.leads),
      submitted: Number(r.submitted),
      approved: Number(r.approved),
      activated: Number(r.activated),
      transacting: Number(r.transacting),
      txVolume: Number(r.tx_volume),
      txAmount: Number(r.tx_amount),
    }));

  const regionalProjection = computeEntityProjection(toSeries(histRes.rows), assumptions);
  const tgt = targetRes.rows[0];
  const monthlyTarget: ForecastMetricBlock = {
    leads: Number(tgt?.target_leads ?? 0),
    applications: Number(tgt?.target_applications ?? 0),
    approvedCards: Number(tgt?.target_approved ?? 0),
    activatedCards: Number(tgt?.target_activated ?? 0),
    transactingCards: Number(tgt?.target_transacting ?? 0),
    txVolume: Number(tgt?.target_tx_volume ?? 0),
    txAmount: Number(tgt?.target_tx_amount ?? 0),
  };

  // Group by Area
  const areaMap = new Map<string, { name: string; rows: typeof histRes.rows }>();
  for (const r of areaHistRes.rows) {
    if (!areaMap.has(r.area_id)) areaMap.set(r.area_id, { name: r.area_name, rows: [] });
    areaMap.get(r.area_id)!.rows.push(r);
  }
  const byArea = Array.from(areaMap.entries()).map(([id, g]) => ({
    id,
    name: g.name,
    ...computeEntityProjection(toSeries(g.rows), assumptions),
  }));

  // Group by Branch (top 10)
  const branchMap = new Map<string, { name: string; areaName: string; rows: typeof histRes.rows }>();
  for (const r of branchHistRes.rows) {
    if (!branchMap.has(r.branch_id)) {
      branchMap.set(r.branch_id, { name: r.branch_name, areaName: r.area_name, rows: [] });
    }
    branchMap.get(r.branch_id)!.rows.push(r);
  }
  const byBranch = Array.from(branchMap.entries())
    .map(([id, g]) => ({
      id,
      name: g.name,
      areaName: g.areaName,
      ...computeEntityProjection(toSeries(g.rows), assumptions),
    }))
    .sort((a, b) => b.scenarios.baseCase.approvedCards - a.scenarios.baseCase.approvedCards)
    .slice(0, 10);

  // Group by Stream
  const streamMap = new Map<string, { name: string; rows: typeof histRes.rows }>();
  for (const r of streamHistRes.rows) {
    if (!streamMap.has(r.stream_id)) streamMap.set(r.stream_id, { name: r.stream_name, rows: [] });
    streamMap.get(r.stream_id)!.rows.push(r);
  }
  const byStream = Array.from(streamMap.entries()).map(([id, g]) => ({
    id,
    name: g.name,
    ...computeEntityProjection(toSeries(g.rows), assumptions),
  }));

  return {
    targetPeriod: '2027-01',
    targetPeriodLabel: 'Jan 2027 (Projection)',
    assumptions,
    monthlyTarget,
    summary: regionalProjection,
    byArea,
    byBranch,
    byStream,
    historicalTrend: histRes.rows.map((r) => ({
      period: r.period,
      isCurrent: r.is_current,
      leads: Number(r.leads),
      approved: Number(r.approved),
      activated: Number(r.activated),
      txAmount: Number(r.tx_amount),
    })),
  };
}
