-- 003_users_roles_permissions.sql
-- Role-Based Access Control (RBAC), User accounts, Scope integrity, and Sessions

CREATE TABLE IF NOT EXISTS roles (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code            VARCHAR(32) NOT NULL UNIQUE CHECK (code IN ('SUPER_ADMIN', 'AREA_ADMIN', 'BRANCH_USER')),
    name            VARCHAR(80) NOT NULL,
    description     TEXT,
    hierarchy_level INT NOT NULL CHECK (hierarchy_level BETWEEN 1 AND 10),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS permissions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(80) NOT NULL UNIQUE,
    module      VARCHAR(48) NOT NULL,
    description TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id       UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id   VARCHAR(32) NOT NULL UNIQUE,
    username      VARCHAR(64) NOT NULL UNIQUE,
    email         VARCHAR(160) NOT NULL UNIQUE,
    full_name     VARCHAR(150) NOT NULL,
    title         VARCHAR(120),
    password_hash TEXT NOT NULL,
    role_id       UUID NOT NULL REFERENCES roles(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    region_id     UUID NOT NULL REFERENCES regions(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    area_id       UUID REFERENCES areas(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    branch_id     UUID REFERENCES branches(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    last_login_at TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at    TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS user_sessions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash  VARCHAR(128) NOT NULL UNIQUE,
    ip_address  VARCHAR(64),
    user_agent  TEXT,
    expires_at  TIMESTAMPTZ NOT NULL,
    revoked_at  TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role_id ON users(role_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_users_area_branch ON users(area_id, branch_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_user_sessions_token_hash ON user_sessions(token_hash) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);

-- Enforce strict organizational scope integrity per role at database level
CREATE OR REPLACE FUNCTION enforce_user_scope_integrity()
RETURNS TRIGGER AS $$
DECLARE
    v_role_code VARCHAR(32);
    v_branch_area UUID;
BEGIN
    SELECT code INTO v_role_code FROM roles WHERE id = NEW.role_id;
    IF v_role_code = 'AREA_ADMIN' AND NEW.area_id IS NULL THEN
        RAISE EXCEPTION 'AREA_ADMIN user must be assigned to an Area (area_id IS NOT NULL)';
    END IF;
    IF v_role_code = 'BRANCH_USER' AND (NEW.area_id IS NULL OR NEW.branch_id IS NULL) THEN
        RAISE EXCEPTION 'BRANCH_USER user must be assigned to both an Area and a Branch';
    END IF;
    IF NEW.branch_id IS NOT NULL THEN
        SELECT area_id INTO v_branch_area FROM branches WHERE id = NEW.branch_id;
        IF v_branch_area IS NULL OR (NEW.area_id IS NOT NULL AND v_branch_area <> NEW.area_id) THEN
            RAISE EXCEPTION 'Assigned branch_id does not belong to assigned area_id';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_scope_integrity ON users;
CREATE TRIGGER trg_users_scope_integrity
    BEFORE INSERT OR UPDATE ON users FOR EACH ROW EXECUTE FUNCTION enforce_user_scope_integrity();

DROP TRIGGER IF EXISTS trg_roles_updated_at ON roles;
CREATE TRIGGER trg_roles_updated_at
    BEFORE UPDATE ON roles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
