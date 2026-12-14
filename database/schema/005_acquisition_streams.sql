-- 005_acquisition_streams.sql
-- Configurable Acquisition Streams (with thresholds) and Credit Card Products

CREATE TABLE IF NOT EXISTS acquisition_streams (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code                 VARCHAR(40) NOT NULL UNIQUE,
    name                 VARCHAR(120) NOT NULL,
    short_label          VARCHAR(40) NOT NULL,
    description          TEXT,
    threshold_metric     VARCHAR(64) NOT NULL,
    threshold_amount     NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (threshold_amount >= 0),
    reference_card_type  VARCHAR(100),
    reference_limit      NUMERIC(18, 2) CHECK (reference_limit IS NULL OR reference_limit >= 0),
    display_order        INT NOT NULL DEFAULT 1,
    is_active            BOOLEAN NOT NULL DEFAULT TRUE,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS credit_card_products (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code          VARCHAR(40) NOT NULL UNIQUE,
    name          VARCHAR(100) NOT NULL,
    tier          VARCHAR(32) NOT NULL CHECK (tier IN ('PRIORITY', 'SIGNATURE', 'PLATINUM', 'GOLD', 'COBRAND')),
    min_limit     NUMERIC(18, 2) NOT NULL CHECK (min_limit >= 0),
    max_limit     NUMERIC(18, 2) NOT NULL CHECK (max_limit >= min_limit),
    default_limit NUMERIC(18, 2) NOT NULL CHECK (default_limit BETWEEN min_limit AND max_limit),
    annual_fee    NUMERIC(18, 2) NOT NULL DEFAULT 0,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_acquisition_streams_updated_at ON acquisition_streams;
CREATE TRIGGER trg_acquisition_streams_updated_at
    BEFORE UPDATE ON acquisition_streams FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_credit_card_products_updated_at ON credit_card_products;
CREATE TRIGGER trg_credit_card_products_updated_at
    BEFORE UPDATE ON credit_card_products FOR EACH ROW EXECUTE FUNCTION set_updated_at();
