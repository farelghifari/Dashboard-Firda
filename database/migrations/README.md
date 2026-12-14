# Database Migrations Strategy

## Overview
This project uses **Raw SQL files (`.sql`)** as the single source of truth for PostgreSQL schema management—without Prisma, Drizzle, or ORM schema generators.

## Directory Layout
- `database/schema/001..015.sql`: Modular DDL definitions ordered by dependency.
- `database/migrations/`: Versioned incremental schema migrations tracked in `schema_migrations`.
- `database/seeds/`: Reference organizational seeds, development-only users, and synthetic demo data.
- `database/database.sql`: Unified initialization entrypoint for fresh development databases.

## Rules
1. **Never overwrite production data silently**: Incremental migrations must use `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` or guarded DDL blocks, never destructive `DROP TABLE` in production forward migrations.
2. **Keep dev seeds separate from production**: Only `seed_organizational_structure.sql` contains master reference configuration; `seed_development_users.sql` and `seed_demo_data.sql` are strictly for development/UAT environments.
3. **Track every migration**: Every applied migration records its `version`, `name`, `checksum` (SHA-256), and `applied_at` inside `schema_migrations`.
4. **Rollback procedures**: Each numbered migration includes a paired `.down.sql` rollback file or documented rollback procedure.

## Execution Commands
Via Node runner (recommended, zero `psql` dependency):
```bash
npm run db:init     # Initializes schema + org master + dev users + demo data (dev only)
npm run db:migrate  # Applies pending files in database/migrations/
npm run db:seed     # Re-runs idempotent seed scripts
```

Via `psql` directly:
```bash
psql "$DATABASE_URL" -f database/database.sql
```
