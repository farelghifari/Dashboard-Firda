-- 011_transactions.sql
-- Credit Card Transaction Ledger linked to Cards, Customers, and Org Hierarchy

CREATE TABLE IF NOT EXISTS transactions (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tx_ref                VARCHAR(64) NOT NULL UNIQUE,
    credit_card_id        UUID NOT NULL REFERENCES credit_cards(id) ON DELETE CASCADE,
    customer_id           UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    region_id             UUID NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
    area_id               UUID NOT NULL REFERENCES areas(id) ON DELETE RESTRICT,
    branch_id             UUID REFERENCES branches(id) ON DELETE RESTRICT,
    merchant_name         VARCHAR(160) NOT NULL,
    merchant_category     VARCHAR(80) NOT NULL,
    tx_channel            VARCHAR(32) NOT NULL CHECK (tx_channel IN ('POS', 'ECOMMERCE', 'QRIS_CC', 'RECURRING', 'CASH_ADVANCE')),
    tx_amount             NUMERIC(18, 2) NOT NULL CHECK (tx_amount > 0),
    estimated_mdr_revenue NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (estimated_mdr_revenue >= 0),
    tx_date               TIMESTAMPTZ NOT NULL,
    reporting_period      VARCHAR(7) NOT NULL CHECK (reporting_period ~ '^\d{4}-\d{2}$'),
    is_first_transaction  BOOLEAN NOT NULL DEFAULT FALSE,
    import_batch_id       UUID,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_card_id ON transactions(credit_card_id, tx_date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_customer_id ON transactions(customer_id, tx_date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_area_period ON transactions(area_id, reporting_period);
CREATE INDEX IF NOT EXISTS idx_transactions_period ON transactions(reporting_period, tx_date DESC);
