-- 006_leads.sql
-- Configurable Acquisition Pipeline, Leads, and Immutable Lead Status History

CREATE TABLE IF NOT EXISTS pipeline_statuses (
    code        VARCHAR(40) PRIMARY KEY,
    label       VARCHAR(80) NOT NULL,
    step_order  INT NOT NULL UNIQUE,
    category    VARCHAR(24) NOT NULL CHECK (category IN ('LEAD', 'FOLLOW_UP', 'APPLICATION', 'DECISION', 'CLOSED')),
    is_terminal BOOLEAN NOT NULL DEFAULT FALSE,
    color_token VARCHAR(24) NOT NULL DEFAULT 'slate',
    is_active   BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS pipeline_transitions (
    from_status   VARCHAR(40) NOT NULL REFERENCES pipeline_statuses(code) ON UPDATE CASCADE ON DELETE CASCADE,
    to_status     VARCHAR(40) NOT NULL REFERENCES pipeline_statuses(code) ON UPDATE CASCADE ON DELETE CASCADE,
    requires_note BOOLEAN NOT NULL DEFAULT FALSE,
    allowed_roles TEXT[] NOT NULL DEFAULT ARRAY['SUPER_ADMIN', 'AREA_ADMIN', 'BRANCH_USER'],
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (from_status, to_status)
);

CREATE TABLE IF NOT EXISTS leads (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_code                   VARCHAR(40) NOT NULL UNIQUE,
    customer_id                 UUID NOT NULL REFERENCES customers(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    stream_id                   UUID NOT NULL REFERENCES acquisition_streams(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    region_id                   UUID NOT NULL REFERENCES regions(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    area_id                     UUID NOT NULL REFERENCES areas(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    branch_id                   UUID REFERENCES branches(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    pic_user_id                 UUID REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
    pic_name                    VARCHAR(120),
    lead_received_date          DATE NOT NULL,
    assigned_at                 TIMESTAMPTZ,
    follow_up_date              DATE,
    last_follow_up_date         TIMESTAMPTZ,
    follow_up_status            VARCHAR(32) NOT NULL DEFAULT 'NOT_STARTED' CHECK (
        follow_up_status IN ('NOT_STARTED', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'UNREACHABLE')
    ),
    pipeline_status             VARCHAR(40) NOT NULL DEFAULT 'NEW_LEAD' REFERENCES pipeline_statuses(code),
    card_product_id             UUID REFERENCES credit_card_products(id) ON UPDATE CASCADE ON DELETE SET NULL,
    credit_card_type            VARCHAR(100),
    proposed_limit              NUMERIC(18, 2) CHECK (proposed_limit IS NULL OR proposed_limit >= 0),
    loan_id                     VARCHAR(48),
    application_ref             VARCHAR(48),
    application_submission_date DATE,
    approval_date               DATE,
    notes                       TEXT,
    next_action                 VARCHAR(255),
    next_follow_up_date         DATE,
    reporting_period            VARCHAR(7) NOT NULL CHECK (reporting_period ~ '^\d{4}-\d{2}$'),
    import_batch_id             UUID,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at                  TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS lead_status_history (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id     UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    from_status VARCHAR(40) REFERENCES pipeline_statuses(code),
    to_status   VARCHAR(40) NOT NULL REFERENCES pipeline_statuses(code),
    changed_by  UUID REFERENCES users(id) ON DELETE SET NULL,
    remarks     TEXT,
    changed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_leads_customer_id ON leads(customer_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_leads_area_period ON leads(area_id, reporting_period) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_leads_branch_id ON leads(branch_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_leads_stream_id ON leads(stream_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_leads_pipeline_status ON leads(pipeline_status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_leads_pic_user_id ON leads(pic_user_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_leads_next_followup ON leads(next_follow_up_date) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_leads_loan_id ON leads(loan_id) WHERE deleted_at IS NULL AND loan_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_lead_status_history_lead_id ON lead_status_history(lead_id, changed_at DESC);

DROP TRIGGER IF EXISTS trg_leads_updated_at ON leads;
CREATE TRIGGER trg_leads_updated_at
    BEFORE UPDATE ON leads FOR EACH ROW EXECUTE FUNCTION set_updated_at();
