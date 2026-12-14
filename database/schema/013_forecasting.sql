-- 013_forecasting.sql
-- Configurable Forecasting Assumptions & Historical Forecast Snapshots

CREATE TABLE IF NOT EXISTS forecast_assumptions (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scope_type            VARCHAR(16) NOT NULL CHECK (scope_type IN ('REGION', 'AREA', 'STREAM')),
    area_id               UUID REFERENCES areas(id) ON DELETE CASCADE,
    stream_id             UUID REFERENCES acquisition_streams(id) ON DELETE CASCADE,
    lead_growth_rate      NUMERIC(6, 4) NOT NULL DEFAULT 0.0500,
    conversion_rate_delta NUMERIC(6, 4) NOT NULL DEFAULT 0.0000,
    activation_rate_delta NUMERIC(6, 4) NOT NULL DEFAULT 0.0000,
    first_tx_rate_delta   NUMERIC(6, 4) NOT NULL DEFAULT 0.0000,
    avg_spend_multiplier  NUMERIC(6, 4) NOT NULL DEFAULT 1.0000 CHECK (avg_spend_multiplier > 0),
    conservative_factor   NUMERIC(6, 4) NOT NULL DEFAULT 0.8500 CHECK (conservative_factor > 0 AND conservative_factor <= 1.0),
    optimistic_factor     NUMERIC(6, 4) NOT NULL DEFAULT 1.1800 CHECK (optimistic_factor >= 1.0),
    lookback_months       INT NOT NULL DEFAULT 3 CHECK (lookback_months BETWEEN 1 AND 12),
    methodology_notes     TEXT,
    updated_by            UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_forecast_assumption_scope UNIQUE NULLS NOT DISTINCT (scope_type, area_id, stream_id)
);

CREATE TABLE IF NOT EXISTS forecast_snapshots (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    target_period         VARCHAR(7) NOT NULL CHECK (target_period ~ '^\d{4}-\d{2}$'),
    scenario              VARCHAR(24) NOT NULL CHECK (scenario IN ('CONSERVATIVE', 'BASE_CASE', 'OPTIMISTIC')),
    scope_level           VARCHAR(16) NOT NULL CHECK (scope_level IN ('REGION', 'AREA', 'BRANCH', 'STREAM')),
    area_id               UUID REFERENCES areas(id) ON DELETE CASCADE,
    branch_id             UUID REFERENCES branches(id) ON DELETE CASCADE,
    stream_id             UUID REFERENCES acquisition_streams(id) ON DELETE CASCADE,
    projected_leads       NUMERIC(12, 2) NOT NULL DEFAULT 0,
    projected_applications NUMERIC(12, 2) NOT NULL DEFAULT 0,
    projected_approved    NUMERIC(12, 2) NOT NULL DEFAULT 0,
    projected_activated   NUMERIC(12, 2) NOT NULL DEFAULT 0,
    projected_transacting NUMERIC(12, 2) NOT NULL DEFAULT 0,
    projected_tx_volume   NUMERIC(12, 2) NOT NULL DEFAULT 0,
    projected_tx_amount   NUMERIC(18, 2) NOT NULL DEFAULT 0,
    confidence_score      NUMERIC(5, 2) NOT NULL DEFAULT 0,
    assumptions_snapshot  JSONB,
    generated_by          UUID REFERENCES users(id) ON DELETE SET NULL,
    generated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_forecast_snapshots_period ON forecast_snapshots(target_period, scope_level, scenario);

DROP TRIGGER IF EXISTS trg_forecast_assumptions_updated_at ON forecast_assumptions;
CREATE TRIGGER trg_forecast_assumptions_updated_at
    BEFORE UPDATE ON forecast_assumptions FOR EACH ROW EXECUTE FUNCTION set_updated_at();
