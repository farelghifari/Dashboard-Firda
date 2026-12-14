-- 001_extensions.sql
-- PostgreSQL extensions, migration tracking table, and shared trigger helpers
-- Target engine: PostgreSQL 15+ / 16+

DO $$
BEGIN
    CREATE EXTENSION IF NOT EXISTS "pgcrypto";
EXCEPTION WHEN OTHERS THEN
    -- PostgreSQL 13+ provides gen_random_uuid() in core; ignore if pgcrypto is unavailable
    NULL;
END $$;

-- Migration history registry
CREATE TABLE IF NOT EXISTS schema_migrations (
    id              SERIAL PRIMARY KEY,
    version         VARCHAR(64) NOT NULL UNIQUE,
    name            VARCHAR(180) NOT NULL,
    checksum        VARCHAR(128) NOT NULL,
    applied_by      VARCHAR(100) NOT NULL DEFAULT CURRENT_USER,
    applied_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Shared trigger function for automatic updated_at maintenance
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
