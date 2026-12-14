-- 004_customers.sql
-- Unified Customer Master Table (keyed by unique CIF across Acquisition & Transaction modules)

CREATE TABLE IF NOT EXISTS customers (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cif             VARCHAR(32) NOT NULL UNIQUE,
    full_name       VARCHAR(180) NOT NULL,
    phone           VARCHAR(32),
    email           VARCHAR(160),
    segment         VARCHAR(64),
    occupation      VARCHAR(100),
    company_name    VARCHAR(160),
    monthly_income  NUMERIC(18, 2) CHECK (monthly_income IS NULL OR monthly_income >= 0),
    fund_balance    NUMERIC(18, 2) CHECK (fund_balance IS NULL OR fund_balance >= 0),
    is_merchant     BOOLEAN NOT NULL DEFAULT FALSE,
    debtor_type     VARCHAR(32) CHECK (debtor_type IS NULL OR debtor_type IN ('NONE', 'SME', 'COMMERCIAL')),
    region_id       UUID NOT NULL REFERENCES regions(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    area_id         UUID NOT NULL REFERENCES areas(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    branch_id       UUID REFERENCES branches(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    pic_user_id     UUID REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
    lifecycle_stage VARCHAR(40) NOT NULL DEFAULT 'LEAD' CHECK (
        lifecycle_stage IN (
            'LEAD', 'FOLLOW_UP', 'APPLICATION', 'APPROVED',
            'CARD_ISSUANCE', 'ACTIVATED', 'ACTIVE_TRANSACTING', 'CHURNED_INACTIVE'
        )
    ),
    total_active_cards INT NOT NULL DEFAULT 0 CHECK (total_active_cards >= 0),
    notes           TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_customers_area_branch ON customers(area_id, branch_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_customers_lifecycle ON customers(lifecycle_stage) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_customers_name_search ON customers(LOWER(full_name)) WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_customers_updated_at ON customers;
CREATE TRIGGER trg_customers_updated_at
    BEFORE UPDATE ON customers FOR EACH ROW EXECUTE FUNCTION set_updated_at();
