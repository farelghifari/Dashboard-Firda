-- 008_applications.sql
-- Credit Card Applications (supports multiple applications per customer)

CREATE TABLE IF NOT EXISTS applications (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    application_ref  VARCHAR(48) NOT NULL UNIQUE,
    loan_id          VARCHAR(48),
    lead_id          UUID REFERENCES leads(id) ON UPDATE CASCADE ON DELETE SET NULL,
    customer_id      UUID NOT NULL REFERENCES customers(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    stream_id        UUID NOT NULL REFERENCES acquisition_streams(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    region_id        UUID NOT NULL REFERENCES regions(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    area_id          UUID NOT NULL REFERENCES areas(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    branch_id        UUID REFERENCES branches(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    pic_user_id      UUID REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
    card_product_id  UUID REFERENCES credit_card_products(id) ON UPDATE CASCADE ON DELETE SET NULL,
    credit_card_type VARCHAR(100) NOT NULL,
    proposed_limit   NUMERIC(18, 2) CHECK (proposed_limit IS NULL OR proposed_limit >= 0),
    approved_limit   NUMERIC(18, 2) CHECK (approved_limit IS NULL OR approved_limit >= 0),
    status           VARCHAR(32) NOT NULL CHECK (
        status IN ('IN_PROGRESS', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CANCELLED')
    ),
    rejection_reason VARCHAR(255),
    submission_date  DATE,
    review_date      DATE,
    approval_date    DATE,
    reporting_period VARCHAR(7) NOT NULL CHECK (reporting_period ~ '^\d{4}-\d{2}$'),
    notes            TEXT,
    import_batch_id  UUID,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at       TIMESTAMPTZ,
    CONSTRAINT chk_approval_requires_date CHECK (status <> 'APPROVED' OR approval_date IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_applications_customer_id ON applications(customer_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_applications_area_period ON applications(area_id, reporting_period) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_applications_lead_id ON applications(lead_id) WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_applications_updated_at ON applications;
CREATE TRIGGER trg_applications_updated_at
    BEFORE UPDATE ON applications FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Real-time Daily Incoming Applications (replaces manual Area-to-Region WhatsApp reporting)
-- Head Office (Kantor Pusat) approval report is reconciled H+1 via ho_report_date & incoming_status.
CREATE TABLE IF NOT EXISTS daily_incomings (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    incoming_code    VARCHAR(48) NOT NULL UNIQUE,
    incoming_date    DATE NOT NULL DEFAULT CURRENT_DATE,
    reporting_period VARCHAR(7) NOT NULL CHECK (reporting_period ~ '^\d{4}-\d{2}$'),
    region_id        UUID NOT NULL REFERENCES regions(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    area_id          UUID NOT NULL REFERENCES areas(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    branch_id        UUID REFERENCES branches(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    stream_id        UUID NOT NULL REFERENCES acquisition_streams(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    lead_id          UUID REFERENCES leads(id) ON UPDATE CASCADE ON DELETE SET NULL,
    customer_id      UUID REFERENCES customers(id) ON UPDATE CASCADE ON DELETE SET NULL,
    cif              VARCHAR(32),
    customer_name    VARCHAR(180) NOT NULL,
    loan_id          VARCHAR(48),
    channel          VARCHAR(32) NOT NULL CHECK (channel IN ('VIP', 'CAKRA', 'WL_LIVIN', 'MKK', 'SIAGA')),
    card_product_id  UUID REFERENCES credit_card_products(id) ON UPDATE CASCADE ON DELETE SET NULL,
    credit_card_type VARCHAR(100) NOT NULL,
    proposed_limit   NUMERIC(18, 2) NOT NULL DEFAULT 15000000 CHECK (proposed_limit >= 0),
    approved_limit   NUMERIC(18, 2) CHECK (approved_limit IS NULL OR approved_limit >= 0),
    incoming_status  VARCHAR(32) NOT NULL DEFAULT 'ON_PROCESS' CHECK (
        incoming_status IN ('SUBMITTED_TO_PEGA', 'ON_PROCESS', 'APPROVED_HO', 'REJECTED_HO', 'CANCELLED')
    ),
    ho_report_date   DATE,
    approval_date    DATE,
    submitted_by     UUID REFERENCES users(id) ON DELETE SET NULL,
    pic_name         VARCHAR(120),
    notes            TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at       TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_daily_incomings_area_date ON daily_incomings(area_id, incoming_date DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_daily_incomings_period ON daily_incomings(reporting_period, incoming_status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_daily_incomings_loan_id ON daily_incomings(loan_id) WHERE deleted_at IS NULL AND loan_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_daily_incomings_updated_at ON daily_incomings;
CREATE TRIGGER trg_daily_incomings_updated_at
    BEFORE UPDATE ON daily_incomings FOR EACH ROW EXECUTE FUNCTION set_updated_at();
