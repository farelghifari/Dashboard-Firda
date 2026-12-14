-- 010_card_lifecycle_events.sql
-- Immutable Event History for Credit Card Issuance, Delivery, Activation & First Transaction

CREATE TABLE IF NOT EXISTS card_lifecycle_events (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    credit_card_id       UUID NOT NULL REFERENCES credit_cards(id) ON DELETE CASCADE,
    customer_id          UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    from_status          VARCHAR(32),
    to_status            VARCHAR(32) NOT NULL CHECK (
        to_status IN (
            'APPROVED', 'IN_PRODUCTION', 'DISPATCHED', 'DELIVERED',
            'RECEIVED', 'ACTIVATED', 'FIRST_TRANSACTION', 'ACTIVE_TRANSACTING'
        )
    ),
    event_date           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    aging_days           INT NOT NULL DEFAULT 0 CHECK (aging_days >= 0),
    responsible_pic_id   UUID REFERENCES users(id) ON DELETE SET NULL,
    responsible_pic_name VARCHAR(120),
    remarks              TEXT,
    next_action          VARCHAR(255),
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_card_lifecycle_card_id ON card_lifecycle_events(credit_card_id, event_date DESC);
CREATE INDEX IF NOT EXISTS idx_card_lifecycle_customer ON card_lifecycle_events(customer_id, event_date DESC);
