import { query } from '@/lib/db/pool';
import { resolveOrgScope } from '@/lib/permissions/rbac';
import type { SessionUser } from '@/types/domain';

export async function getScopedReferenceData(user: SessionUser) {
  const scope = resolveOrgScope(user);

  const [areasRes, branchesRes, streamsRes, productsRes, statusesRes, transitionsRes, periodsRes, picsRes] =
    await Promise.all([
      query<{ id: string; code: string; name: string; city: string; head_name: string | null }>(
        `SELECT id, code, name, city, head_name
         FROM areas
         WHERE deleted_at IS NULL AND is_active = TRUE
           AND ($1::uuid IS NULL OR id = $1::uuid)
         ORDER BY name`,
        [scope.areaId]
      ),
      query<{ id: string; area_id: string; code: string; name: string; branch_type: string; city: string | null }>(
        `SELECT b.id, b.area_id, b.code, b.name, b.branch_type, b.city
         FROM branches b
         WHERE b.deleted_at IS NULL AND b.is_active = TRUE
           AND ($1::uuid IS NULL OR b.area_id = $1::uuid)
           AND ($2::uuid IS NULL OR b.id = $2::uuid)
         ORDER BY b.name`,
        [scope.areaId, scope.branchId]
      ),
      query<{
        id: string;
        code: string;
        name: string;
        short_label: string;
        threshold_metric: string;
        threshold_amount: string;
        reference_card_type: string | null;
        reference_limit: string | null;
      }>(
        `SELECT id, code, name, short_label, threshold_metric, threshold_amount::text,
                reference_card_type, reference_limit::text
         FROM acquisition_streams
         WHERE is_active = TRUE
         ORDER BY display_order`
      ),
      query<{ id: string; code: string; name: string; tier: string; default_limit: string }>(
        `SELECT id, code, name, tier, default_limit::text
         FROM credit_card_products
         WHERE is_active = TRUE
         ORDER BY default_limit DESC`
      ),
      query<{ code: string; label: string; step_order: number; category: string; is_terminal: boolean; color_token: string }>(
        `SELECT code, label, step_order, category, is_terminal, color_token
         FROM pipeline_statuses
         WHERE is_active = TRUE
         ORDER BY step_order`
      ),
      query<{ from_status: string; to_status: string; requires_note: boolean }>(
        `SELECT from_status, to_status, requires_note
         FROM pipeline_transitions
         WHERE is_active = TRUE`
      ),
      query<{ period_code: string; label: string; start_date: string; end_date: string; is_current: boolean }>(
        `SELECT period_code, label, start_date::text, end_date::text, is_current
         FROM reporting_periods
         ORDER BY period_code DESC`
      ),
      query<{ id: string; full_name: string; area_id: string | null; branch_id: string | null; role_code: string }>(
        `SELECT u.id, u.full_name, u.area_id, u.branch_id, r.code AS role_code
         FROM users u
         JOIN roles r ON r.id = u.role_id
         WHERE u.deleted_at IS NULL AND u.is_active = TRUE
           AND ($1::uuid IS NULL OR u.area_id = $1::uuid OR u.area_id IS NULL)
         ORDER BY u.full_name`,
        [scope.areaId]
      ),
    ]);

  return {
    areas: areasRes.rows,
    branches: branchesRes.rows,
    streams: streamsRes.rows.map((s) => ({
      ...s,
      threshold_amount: Number(s.threshold_amount),
      reference_limit: s.reference_limit ? Number(s.reference_limit) : null,
    })),
    products: productsRes.rows.map((p) => ({
      ...p,
      default_limit: Number(p.default_limit),
    })),
    pipelineStatuses: statusesRes.rows,
    pipelineTransitions: transitionsRes.rows,
    reportingPeriods: periodsRes.rows,
    pics: picsRes.rows,
  };
}
