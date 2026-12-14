# Credit Card Business Control Tower
### PT Bank Mandiri (Persero) Tbk — Region VII / Jawa 2

Web-based Credit Card Acquisition Control, Transaction Monitoring, Unified Customer 360°, Business Intelligence, and Performance Forecasting Platform covering Central Java & DIY (Semarang Pemuda, Semarang Pahlawan, Yogyakarta, Solo, Tegal, Kudus, Magelang).

---

## Key Capabilities
1. **Strict Server-Side RBAC & Data Isolation**: Super Admin (Region VII), Area Admin (strictly scoped to assigned Area), and Branch User (strictly scoped to assigned Branch) with `scrypt` password hashing, HTTP-only signed sessions stored in PostgreSQL, contact masking, and full audit logging.
2. **Module A — Credit Card Acquisition Control**: 6 configurable Acquisition Streams (Wealth/Prioritas, Merchant Owners, Payroll, Fund-Based, SME Debtors, Commercial Debtors), 12-stage configurable pipeline with immutable history, lead aging, bulk actions, and one-click follow-up logging.
3. **Module B — Credit Card Transaction Monitoring**: Automatic card creation upon application approval, 8-stage card lifecycle tracking (`APPROVED` -> `IN_PRODUCTION` -> `DISPATCHED` -> `DELIVERED` -> `RECEIVED` -> `ACTIVATED` -> `FIRST_TRANSACTION` -> `ACTIVE_TRANSACTING`), inactive card monitoring, and IDR sales volume analytics.
4. **Unified Customer 360°**: Deduplicated CIF master supporting multiple leads, applications, and cards per customer with full journey timeline.
5. **Business Intelligence & Priority Action Queue**: Rule-driven operational insights and configurable SLA aging alerts.
6. **Statistical Forecasting**: Conservative / Base Case / Optimistic next-month projections using weighted historical moving averages + prorated current-month MTD run-rate.
7. **Excel/CSV Import & Export**: Column mapping, validation, duplicate detection, batch error reporting, and scoped/masked report exports.

---

## Tech Stack
- **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Radix UI, Recharts, TanStack Table, Lucide React
- **Backend**: Next.js Route Handlers, Modular TypeScript Services, Zod Validation, `exceljs`
- **Database**: PostgreSQL with **Raw SQL Files (`.sql`)** as single source of truth (`pg` / `node-postgres`, parameterized queries only, no ORM)

---

## Setup & Installation

### 1. Configure Environment Variables
```bash
cp .env.example .env.local
```
Set `DATABASE_URL` to your PostgreSQL instance and generate a secure `AUTH_SESSION_SECRET`.

### 2. Initialize PostgreSQL Schema & Seeds
Using the built-in Node SQL runner (no `psql` binary required):
```bash
npm install
npm run db:init
```
Or directly via `psql`:
```bash
psql "$DATABASE_URL" -f database/database.sql
```
> **Production Note**: In production (`NODE_ENV=production` or `ALLOW_DEV_SEED=false`), `db:seed` only loads `seed_organizational_structure.sql` and skips `seed_development_users.sql` and `seed_demo_data.sql`.

### 3. Run Application
```bash
npm run dev           # Localhost only (http://localhost:3010)
npm run dev:public    # Localhost + temporary public trycloudflare.com link
npm run build         # Production build
npm run start         # Production server on http://localhost:3010
npm run start:public  # Production server + temporary public trycloudflare.com link
npm run tunnel        # Tunnel only (if localhost:3010 is already running)
```

### 4. Verify Checks
```bash
npm run typecheck
npm run test:security
```

---

## Development Demo Accounts
All seeded development accounts (from `database/seeds/seed_development_users.sql`) use password: `MandiriCC#2026!`
- **Super Admin (Region VII)**: `rbm.region7`
- **Area Admins**: `admin.smp`, `admin.sph`, `admin.yog`, `admin.sol`, `admin.teg`, `admin.kud`, `admin.mag`
- **Branch Users**: `branch.yog.sudirman`, `branch.smp.pemuda`

---

## Documentation
- [Database ERD](docs/ERD.md)
- [API & RBAC Reference](docs/API_AND_RBAC.md)
- [SQL Migration Strategy](database/migrations/README.md)
