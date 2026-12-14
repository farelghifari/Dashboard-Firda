-- 001_initial_schema.down.sql
-- Rollback script for development database reset ONLY. NEVER run against production data.

DROP TABLE IF EXISTS action_recommendations CASCADE;
DROP TABLE IF EXISTS system_settings CASCADE;
DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS audit_logs CASCADE;
DROP TABLE IF EXISTS import_batch_errors CASCADE;
DROP TABLE IF EXISTS import_batches CASCADE;
DROP TABLE IF EXISTS forecast_snapshots CASCADE;
DROP TABLE IF EXISTS forecast_assumptions CASCADE;
DROP TABLE IF EXISTS monthly_targets CASCADE;
DROP TABLE IF EXISTS reporting_periods CASCADE;
DROP TABLE IF EXISTS transactions CASCADE;
DROP TABLE IF EXISTS card_lifecycle_events CASCADE;
DROP TABLE IF EXISTS credit_cards CASCADE;
DROP TABLE IF EXISTS applications CASCADE;
DROP TABLE IF EXISTS follow_up_activities CASCADE;
DROP TABLE IF EXISTS lead_status_history CASCADE;
DROP TABLE IF EXISTS leads CASCADE;
DROP TABLE IF EXISTS pipeline_transitions CASCADE;
DROP TABLE IF EXISTS pipeline_statuses CASCADE;
DROP TABLE IF EXISTS credit_card_products CASCADE;
DROP TABLE IF EXISTS acquisition_streams CASCADE;
DROP TABLE IF EXISTS customers CASCADE;
DROP TABLE IF EXISTS user_sessions CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS role_permissions CASCADE;
DROP TABLE IF EXISTS permissions CASCADE;
DROP TABLE IF EXISTS roles CASCADE;
DROP TABLE IF EXISTS branches CASCADE;
DROP TABLE IF EXISTS areas CASCADE;
DROP TABLE IF EXISTS regions CASCADE;
DROP TABLE IF EXISTS schema_migrations CASCADE;
DROP FUNCTION IF EXISTS enforce_user_scope_integrity CASCADE;
DROP FUNCTION IF EXISTS set_updated_at CASCADE;
