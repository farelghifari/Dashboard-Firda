-- 002_organizational_structure.sql
-- Configurable hierarchical organizational structure: Region -> Area -> Branch

CREATE TABLE IF NOT EXISTS regions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(32) NOT NULL UNIQUE,
    name        VARCHAR(120) NOT NULL,
    description TEXT,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at  TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS areas (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    region_id   UUID NOT NULL REFERENCES regions(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    code        VARCHAR(32) NOT NULL UNIQUE,
    name        VARCHAR(120) NOT NULL,
    city        VARCHAR(80) NOT NULL,
    head_name   VARCHAR(120),
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at  TIMESTAMPTZ,
    UNIQUE (region_id, name)
);

CREATE TABLE IF NOT EXISTS branches (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    area_id     UUID NOT NULL REFERENCES areas(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    code        VARCHAR(32) NOT NULL UNIQUE,
    name        VARCHAR(150) NOT NULL,
    branch_type VARCHAR(16) NOT NULL DEFAULT 'KCP' CHECK (branch_type IN ('KC', 'KCP', 'KK')),
    city        VARCHAR(80),
    address     TEXT,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at  TIMESTAMPTZ,
    UNIQUE (area_id, name)
);

CREATE INDEX IF NOT EXISTS idx_areas_region_id ON areas(region_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_branches_area_id ON branches(area_id) WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_regions_updated_at ON regions;
CREATE TRIGGER trg_regions_updated_at
    BEFORE UPDATE ON regions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_areas_updated_at ON areas;
CREATE TRIGGER trg_areas_updated_at
    BEFORE UPDATE ON areas FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_branches_updated_at ON branches;
CREATE TRIGGER trg_branches_updated_at
    BEFORE UPDATE ON branches FOR EACH ROW EXECUTE FUNCTION set_updated_at();
