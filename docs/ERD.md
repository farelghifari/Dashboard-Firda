# Database Entity-Relationship Diagram (ERD)

The Credit Card Business Control Tower uses **PostgreSQL** with raw SQL files (`database/schema/001..015.sql`) as the single source of truth.

```mermaid
erDiagram
    REGIONS ||--o{ AREAS : contains
    AREAS ||--o{ BRANCHES : contains
    ROLES ||--o{ USERS : assigned_to
    ROLES ||--o{ ROLE_PERMISSIONS : grants
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : granted_via
    USERS ||--o{ USER_SESSIONS : authenticates

    AREAS ||--o{ CUSTOMERS : owns
    BRANCHES ||--o{ CUSTOMERS : services
    CUSTOMERS ||--o{ LEADS : has_many
    ACQUISITION_STREAMS ||--o{ LEADS : classifies

    LEADS ||--o{ LEAD_STATUS_HISTORY : tracks
    LEADS ||--o{ FOLLOW_UP_ACTIVITIES : logs
    LEADS ||--o| APPLICATIONS : converts_to
    CUSTOMERS ||--o{ APPLICATIONS : submits
    CREDIT_CARD_PRODUCTS ||--o{ APPLICATIONS : product

    APPLICATIONS ||--o| CREDIT_CARDS : issues
    CUSTOMERS ||--o{ CREDIT_CARDS : holds_many
    CREDIT_CARDS ||--o{ CARD_LIFECYCLE_EVENTS : records
    CREDIT_CARDS ||--o{ TRANSACTIONS : generates

    REPORTING_PERIODS ||--o{ MONTHLY_TARGETS : scopes
    AREAS ||--o{ MONTHLY_TARGETS : targets
    IMPORT_BATCHES ||--o{ IMPORT_BATCH_ERRORS : logs
    USERS ||--o{ AUDIT_LOGS : audited_for
```

## Key Design Decisions
1. **Deduplicated Customer Master (`customers.cif` UNIQUE)**: Prevents duplicate customer records while allowing one customer to hold multiple leads, multiple applications, and multiple credit cards.
2. **Immutable Event Trails**: `lead_status_history`, `follow_up_activities`, and `card_lifecycle_events` preserve complete historical transitions instead of overwriting past states.
3. **Database-Level Scope Integrity**: Trigger `enforce_user_scope_integrity` guarantees `AREA_ADMIN` users always have `area_id` and `BRANCH_USER` users always have matching `area_id` + `branch_id`.
4. **Monetary Precision**: All IDR amounts, card limits, and revenue metrics use `NUMERIC(18, 2)`.
