-- database.sql
-- Unified fresh-database initialization script for PostgreSQL (`psql -f database/database.sql`)
-- Executes schema 001..015, organizational seed, development users, and demo dataset.
-- Note: For production deployment, execute schema/001..015.sql and seeds/seed_organizational_structure.sql ONLY.

\i schema/001_extensions.sql
\i schema/002_organizational_structure.sql
\i schema/003_users_roles_permissions.sql
\i schema/004_customers.sql
\i schema/005_acquisition_streams.sql
\i schema/006_leads.sql
\i schema/007_follow_up_activities.sql
\i schema/008_applications.sql
\i schema/009_credit_cards.sql
\i schema/010_card_lifecycle_events.sql
\i schema/011_transactions.sql
\i schema/012_targets.sql
\i schema/013_forecasting.sql
\i schema/014_import_batches.sql
\i schema/015_audit_logs.sql

\i migrations/001_initial_schema.sql

\i seeds/seed_organizational_structure.sql
\i seeds/seed_development_users.sql
\i seeds/seed_demo_data.sql
