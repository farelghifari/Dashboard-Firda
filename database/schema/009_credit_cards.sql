-- 009_credit_cards.sql
-- Issued Credit Cards linked to Approved Applications & Customers (supports multiple cards per customer)

CREATE TABLE IF NOT EXISTS credit_cards (
    id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    card_ref                 VARCHAR(48) NOT NULL UNIQUE,
    masked_card_number       VARCHAR(32) NOT NULL,
    application_id           UUID NOT NULL UNIQUE REFERENCES applications(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    customer_id              UUID NOT NULL REFERENCES customers(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    stream_id                UUID NOT NULL REFERENCES acquisition_streams(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    region_id                UUID NOT NULL REFERENCES regions(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    area_id                  UUID NOT NULL REFERENCES areas(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    branch_id                UUID REFERENCES branches(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    pic_user_id              UUID REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
    card_product_id          UUID REFERENCES credit_card_products(id) ON UPDATE CASCADE ON DELETE SET NULL,
    card_type                VARCHAR(100) NOT NULL,
    credit_limit             NUMERIC(18, 2) NOT NULL CHECK (credit_limit >= 0),
    current_lifecycle_status VARCHAR(32) NOT NULL DEFAULT 'APPROVED' CHECK (
        current_lifecycle_status IN (
            'APPROVED', 'IN_PRODUCTION', 'DISPATCHED', 'DELIVERED',
            'RECEIVED', 'ACTIVATED', 'FIRST_TRANSACTION', 'ACTIVE_TRANSACTING'
        )
    ),
    status_updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    approval_date            DATE NOT NULL,
    production_date          DATE,
    dispatch_date            DATE,
    delivery_date            DATE,
    received_date            DATE,
    activation_date          DATE,
    first_transaction_date   DATE,
    last_transaction_date    DATE,
    total_transaction_volume INT NOT NULL DEFAULT 0 CHECK (total_transaction_volume >= 0),
    total_transaction_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (total_transaction_amount >= 0),
    estimated_revenue        NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (estimated_revenue >= 0),
    next_action              VARCHAR(255),
    remarks                  TEXT,
    reporting_period         VARCHAR(7) NOT NULL CHECK (reporting_period ~ '^\d{4}-\d{2}$'),
    created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at               TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_credit_cards_customer_id ON credit_cards(customer_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_credit_cards_area_status ON credit_cards(area_id, current_lifecycle_status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_credit_cards_branch_id ON credit_cards(branch_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_credit_cards_stream_id ON credit_cards(stream_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_credit_cards_period ON credit_cards(reporting_period) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_credit_cards_activation ON credit_cards(activation_date) WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_credit_cards_updated_at ON credit_cards;
CREATE TRIGGER trg_credit_cards_updated_at
    BEFORE UPDATE ON credit_cards FOR EACH ROW EXECUTE FUNCTION set_updated_at();
