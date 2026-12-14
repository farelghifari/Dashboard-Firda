-- 015_audit_logs.sql
-- Audit Trail, Operational Notifications, Configurable System Settings, and Priority Action Queue

CREATE TABLE IF NOT EXISTS audit_logs (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id  UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_username VARCHAR(64),
    actor_role     VARCHAR(32),
    action         VARCHAR(80) NOT NULL,
    entity_type    VARCHAR(64) NOT NULL,
    entity_id      VARCHAR(120),
    area_id        UUID REFERENCES areas(id) ON DELETE SET NULL,
    branch_id      UUID REFERENCES branches(id) ON DELETE SET NULL,
    status         VARCHAR(24) NOT NULL CHECK (status IN ('SUCCESS', 'DENIED', 'ERROR')),
    ip_address     VARCHAR(64),
    metadata       JSONB,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID REFERENCES users(id) ON DELETE CASCADE,
    area_id     UUID REFERENCES areas(id) ON DELETE CASCADE,
    branch_id   UUID REFERENCES branches(id) ON DELETE CASCADE,
    severity    VARCHAR(16) NOT NULL CHECK (severity IN ('HIGH', 'MEDIUM', 'INFO')),
    category    VARCHAR(40) NOT NULL,
    title       VARCHAR(160) NOT NULL,
    message     TEXT NOT NULL,
    entity_type VARCHAR(64),
    entity_id   VARCHAR(120),
    action_url  VARCHAR(255),
    is_read     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS system_settings (
    key         VARCHAR(80) PRIMARY KEY,
    value_json  JSONB NOT NULL,
    category    VARCHAR(40) NOT NULL,
    description TEXT,
    updated_by  UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS action_recommendations (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_code          VARCHAR(48) NOT NULL,
    entity_type        VARCHAR(32) NOT NULL CHECK (entity_type IN ('LEAD', 'APPLICATION', 'CREDIT_CARD', 'AREA', 'BRANCH')),
    entity_id          UUID NOT NULL,
    customer_id        UUID REFERENCES customers(id) ON DELETE CASCADE,
    area_id            UUID NOT NULL REFERENCES areas(id) ON DELETE CASCADE,
    branch_id          UUID REFERENCES branches(id) ON DELETE SET NULL,
    pic_user_id        UUID REFERENCES users(id) ON DELETE SET NULL,
    pic_name           VARCHAR(120),
    issue              TEXT NOT NULL,
    priority           VARCHAR(16) NOT NULL CHECK (priority IN ('HIGH', 'MEDIUM', 'LOW')),
    recommended_action TEXT NOT NULL,
    due_date           DATE NOT NULL,
    status             VARCHAR(24) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'DISMISSED')),
    resolved_by        UUID REFERENCES users(id) ON DELETE SET NULL,
    resolved_at        TIMESTAMPTZ,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (rule_code, entity_id)
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs(actor_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_area ON audit_logs(area_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_scope ON notifications(area_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_action_recs_priority_status ON action_recommendations(priority, status, area_id);

DROP TRIGGER IF EXISTS trg_system_settings_updated_at ON system_settings;
CREATE TRIGGER trg_system_settings_updated_at
    BEFORE UPDATE ON system_settings FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_action_recommendations_updated_at ON action_recommendations;
CREATE TRIGGER trg_action_recommendations_updated_at
    BEFORE UPDATE ON action_recommendations FOR EACH ROW EXECUTE FUNCTION set_updated_at();
