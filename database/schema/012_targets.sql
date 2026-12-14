-- 012_targets.sql
-- Configurable Reporting Periods and Multi-Level Monthly Business Targets

CREATE TABLE IF NOT EXISTS reporting_periods (
    period_code VARCHAR(7) PRIMARY KEY CHECK (period_code ~ '^\d{4}-\d{2}$'),
    label       VARCHAR(40) NOT NULL,
    start_date  DATE NOT NULL,
    end_date    DATE NOT NULL CHECK (end_date >= start_date),
    is_current  BOOLEAN NOT NULL DEFAULT FALSE,
    is_closed   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS monthly_targets (
    id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporting_period         VARCHAR(7) NOT NULL REFERENCES reporting_periods(period_code) ON DELETE CASCADE,
    region_id                UUID NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
    area_id                  UUID REFERENCES areas(id) ON DELETE CASCADE,
    branch_id                UUID REFERENCES branches(id) ON DELETE CASCADE,
    stream_id                UUID REFERENCES acquisition_streams(id) ON DELETE CASCADE,
    target_leads             INT NOT NULL DEFAULT 0 CHECK (target_leads >= 0),
    target_applications      INT NOT NULL DEFAULT 0 CHECK (target_applications >= 0),
    target_approved_cards    INT NOT NULL DEFAULT 0 CHECK (target_approved_cards >= 0),
    target_activated_cards   INT NOT NULL DEFAULT 0 CHECK (target_activated_cards >= 0),
    target_transacting_cards INT NOT NULL DEFAULT 0 CHECK (target_transacting_cards >= 0),
    target_tx_volume         INT NOT NULL DEFAULT 0 CHECK (target_tx_volume >= 0),
    target_tx_amount         NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (target_tx_amount >= 0),
    created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_monthly_target_scope UNIQUE NULLS NOT DISTINCT (reporting_period, region_id, area_id, branch_id, stream_id)
);

CREATE INDEX IF NOT EXISTS idx_monthly_targets_period_area ON monthly_targets(reporting_period, area_id);

DROP TRIGGER IF EXISTS trg_monthly_targets_updated_at ON monthly_targets;
CREATE TRIGGER trg_monthly_targets_updated_at
    BEFORE UPDATE ON monthly_targets FOR EACH ROW EXECUTE FUNCTION set_updated_at();
