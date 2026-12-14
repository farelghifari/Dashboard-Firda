# API Documentation & RBAC Matrix

## Role-Based Access Control (RBAC)

| Role | Scope | Key Permissions |
| :--- | :--- | :--- |
| `SUPER_ADMIN` | Region VII / Jawa 2 (All 7 Areas & 21+ Branches) | Full regional visibility, Area comparisons, user/org management, stream & BI threshold config, targets, forecasting assumptions, audit logs, imports/exports |
| `AREA_ADMIN` | Strictly assigned Area and its Branches | View Area performance, manage Area leads & follow-ups, update pipeline, advance card lifecycle, view Area transactions & forecasts, Area-scoped imports & exports (403 on other Areas) |
| `BRANCH_USER` | Strictly assigned Branch | View assigned Branch leads, log follow-ups, update pipeline, view Branch card/transaction metrics (403 on other Branches) |

All authorization is enforced server-side in `src/lib/permissions/rbac.ts` (`requireAuth`, `requirePermission`, `resolveOrgScope`, `assertRecordInScope`) and parameterized PostgreSQL queries.

## API Endpoints

| Method & Path | Permission | Description |
| :--- | :--- | :--- |
| `GET /api/health` | Public | Database connectivity check |
| `POST /api/auth/login` | Public (Rate-limited) | Authenticates user via scrypt, creates DB session, sets HTTP-only signed cookie |
| `POST /api/auth/logout` | Authenticated | Revokes DB session and clears cookie |
| `GET /api/auth/me` | Authenticated | Returns current `SessionUser` |
| `GET /api/reference` | Authenticated | Returns scoped Areas, Branches, Streams, Card Products, Pipeline Statuses, Periods |
| `GET /api/overview` | Authenticated | Consolidated KPIs, funnels, Area/Stream comparisons, Priority Queue, BI Insights |
| `GET /api/acquisition` | `leads.read` | Acquisition KPIs, analytics charts, and paginated/filtered lead records |
| `POST /api/acquisition` | `leads.create` | Creates lead and upserts unified customer by CIF |
| `POST /api/acquisition/[id]/followup` | `leads.update_followup` | Logs follow-up, transitions pipeline, auto-creates Application & Credit Card on `APPROVED` |
| `POST /api/acquisition/bulk` | `leads.assign` / `leads.update_followup` | Bulk lead assignment or follow-up status update |
| `GET /api/transactions` | `cards.read` | Transaction KPIs, lifecycle funnel, card list, and transaction ledger |
| `POST /api/transactions/cards/[id]/lifecycle` | `cards.update_lifecycle` | Advances card lifecycle stage and records immutable event |
| `GET /api/customers` | `customers.read` | Scoped unified customer directory with masked contact info |
| `GET /api/customers/[id]` | `customers.read` | Customer 360° profile (`?unmask=true` requires `customers.unmask_contact` & logs audit) |
| `GET /api/bi/actions` | Authenticated | Dynamic rule-driven Priority Action Queue |
| `POST /api/bi/actions` | Authenticated | Resolves/updates action recommendation status |
| `GET /api/forecasting` | `forecasting.read` | Statistical 3-scenario forecast (Conservative, Base Case, Optimistic) |
| `PUT /api/forecasting` | `forecasting.configure` | Updates regional forecast assumptions |
| `GET/POST /api/imports` | `imports.execute` | Import history, Excel/CSV parsing, validation preview, and transactional commit |
| `GET /api/reports/export` | `reports.export` | Scoped & masked Excel (`.xlsx`) / CSV export |
| `GET/POST /api/users` | `users.manage` | List and create users (Super Admin) |
| `PATCH /api/users/[id]` | `users.manage` | Activate/deactivate or update user scope |
| `GET/PATCH /api/settings` | Authenticated / `org.configure` | System settings, stream thresholds, branches, notifications, audit logs |
