-- 001_initial_schema.sql
-- Versioned baseline migration for Credit Card Business Control Tower (Region VII / Jawa 2)
-- Note: For fresh database setup, execute database/database.sql or run `npm run db:init`.
-- This file serves as the tracked version 001 marker after schema/001..015.sql are applied.

INSERT INTO schema_migrations (version, name, checksum, applied_by)
VALUES (
    '001',
    'initial_control_tower_schema',
    'raw-sql-001-to-015-baseline',
    CURRENT_USER
)
ON CONFLICT (version) DO NOTHING;
