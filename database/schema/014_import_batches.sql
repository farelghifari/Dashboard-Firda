-- 014_import_batches.sql
-- Excel & CSV Import Batch Tracking, Row Error Reports, and Foreign Key Links

CREATE TABLE IF NOT EXISTS import_batches (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_code      VARCHAR(48) NOT NULL UNIQUE,
    import_type     VARCHAR(32) NOT NULL CHECK (import_type IN ('LEADS', 'APPLICATIONS', 'CARDS_LIFECYCLE', 'TRANSACTIONS')),
    file_name       VARCHAR(255) NOT NULL,
    file_format     VARCHAR(16) NOT NULL CHECK (file_format IN ('XLSX', 'CSV')),
    uploaded_by     UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    area_id         UUID REFERENCES areas(id) ON DELETE SET NULL,
    total_rows      INT NOT NULL DEFAULT 0 CHECK (total_rows >= 0),
    new_count       INT NOT NULL DEFAULT 0 CHECK (new_count >= 0),
    updated_count   INT NOT NULL DEFAULT 0 CHECK (updated_count >= 0),
    duplicate_count INT NOT NULL DEFAULT 0 CHECK (duplicate_count >= 0),
    invalid_count   INT NOT NULL DEFAULT 0 CHECK (invalid_count >= 0),
    rejected_count  INT NOT NULL DEFAULT 0 CHECK (rejected_count >= 0),
    status          VARCHAR(24) NOT NULL CHECK (status IN ('VALIDATED', 'PROCESSING', 'COMPLETED', 'FAILED', 'PARTIAL')),
    column_mapping  JSONB,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at    TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS import_batch_errors (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id       UUID NOT NULL REFERENCES import_batches(id) ON DELETE CASCADE,
    row_number     INT NOT NULL,
    error_type     VARCHAR(24) NOT NULL CHECK (error_type IN ('VALIDATION', 'DUPLICATE', 'PERMISSION', 'CONSTRAINT')),
    raw_identifier VARCHAR(120),
    error_message  TEXT NOT NULL,
    raw_payload    JSONB,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Link import_batch_id on operational tables cleanly
ALTER TABLE leads
    DROP CONSTRAINT IF EXISTS fk_leads_import_batch,
    ADD CONSTRAINT fk_leads_import_batch FOREIGN KEY (import_batch_id) REFERENCES import_batches(id) ON DELETE SET NULL;

ALTER TABLE applications
    DROP CONSTRAINT IF EXISTS fk_applications_import_batch,
    ADD CONSTRAINT fk_applications_import_batch FOREIGN KEY (import_batch_id) REFERENCES import_batches(id) ON DELETE SET NULL;

ALTER TABLE transactions
    DROP CONSTRAINT IF EXISTS fk_transactions_import_batch,
    ADD CONSTRAINT fk_transactions_import_batch FOREIGN KEY (import_batch_id) REFERENCES import_batches(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_import_batches_uploaded_by ON import_batches(uploaded_by, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_import_batch_errors_batch_id ON import_batch_errors(batch_id, row_number);
