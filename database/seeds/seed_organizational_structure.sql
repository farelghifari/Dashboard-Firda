-- seed_organizational_structure.sql
-- Reference / Master Seed: Region VII / Jawa 2, 7 Areas, 21 Branches,
-- RBAC Roles & Permissions, 6 Acquisition Streams, Card Products,
-- 12-stage Acquisition Pipeline & Transitions, Reporting Periods, and System Settings.
-- Safe to re-run (idempotent via ON CONFLICT).

-- 1. Region
INSERT INTO regions (code, name, description)
VALUES (
    'REG-07',
    'Region VII / Jawa 2',
    'PT Bank Mandiri (Persero) Tbk — Regional VII Jawa 2 (Jawa Tengah & DIY)'
)
ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description;

-- 2. Eight Areas in Region VII / Jawa 2
WITH r AS (SELECT id FROM regions WHERE code = 'REG-07')
INSERT INTO areas (region_id, code, name, city, head_name)
SELECT r.id, v.code, v.name, v.city, v.head_name
FROM r, (VALUES
    ('135', '135 - Semarang Pemuda',   'Semarang',   'Raden Aditya Pratama'),
    ('136', '136 - Semarang Pahlawan', 'Semarang',   'Diah Ayu Kusumawardani'),
    ('137', '137 - Yogyakarta',        'Yogyakarta', 'Hendra Wijaya Santoso'),
    ('138', '138 - Solo',              'Surakarta',  'Bagus Nugroho'),
    ('139', '139 - Tegal',             'Tegal',      'Ratna Dewi Lestari'),
    ('180', '180 - Purwokerto',        'Purwokerto', 'Agung Budi Santoso'),
    ('184', '184 - Kudus',             'Kudus',      'Arif Rahman Hakim'),
    ('185', '185 - Magelang',          'Magelang',   'Siti Nurjanah')
) AS v(code, name, city, head_name)
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    city = EXCLUDED.city,
    head_name = EXCLUDED.head_name;

-- 3. Branches across all 8 Areas (24 branches)
INSERT INTO branches (area_id, code, name, branch_type, city, address)
SELECT a.id, v.code, v.name, v.branch_type, v.city, v.address
FROM areas a
JOIN (VALUES
    ('135', 'KC-135-01', 'KC Semarang Pemuda',     'KC',  'Semarang',   'Jl. Pemuda No. 73, Semarang'),
    ('135', 'KCP-135-02','KCP Semarang Bojong',    'KCP', 'Semarang',   'Jl. Imam Bonjol No. 112, Semarang'),
    ('135', 'KCP-135-03','KCP Ungaran',            'KCP', 'Ungaran',    'Jl. Jend. Sudirman No. 48, Kab. Semarang'),
    ('136', 'KC-136-01', 'KC Semarang Pahlawan',   'KC',  'Semarang',   'Jl. Pahlawan No. 3, Semarang'),
    ('136', 'KCP-136-02','KCP Semarang Pandanaran','KCP', 'Semarang',   'Jl. Pandanaran No. 92, Semarang'),
    ('136', 'KCP-136-03','KCP Salatiga',           'KCP', 'Salatiga',   'Jl. Jend. Sudirman No. 145, Salatiga'),
    ('137', 'KC-137-01', 'KC Yogyakarta Sudirman', 'KC',  'Yogyakarta', 'Jl. Jend. Sudirman No. 26, Yogyakarta'),
    ('137', 'KCP-137-02','KCP Sleman Gejayan',     'KCP', 'Sleman',     'Jl. Affandi No. 64, Sleman, DIY'),
    ('137', 'KCP-137-03','KCP Bantul',             'KCP', 'Bantul',     'Jl. Jend. Sudirman No. 89, Bantul, DIY'),
    ('138', 'KC-138-01', 'KC Solo Slamet Riyadi',  'KC',  'Surakarta',  'Jl. Slamet Riyadi No. 16, Surakarta'),
    ('138', 'KCP-138-02','KCP Sukoharjo Solo Baru','KCP', 'Sukoharjo',  'Jl. Ir. Soekarno No. 32, Solo Baru'),
    ('138', 'KCP-138-03','KCP Klaten',             'KCP', 'Klaten',     'Jl. Pemuda Tengah No. 118, Klaten'),
    ('139', 'KC-139-01', 'KC Tegal',               'KC',  'Tegal',      'Jl. Jend. Sudirman No. 2, Tegal'),
    ('139', 'KCP-139-02','KCP Pekalongan',         'KCP', 'Pekalongan', 'Jl. Hayam Wuruk No. 5, Pekalongan'),
    ('139', 'KCP-139-03','KCP Brebes',             'KCP', 'Brebes',     'Jl. P. Diponegoro No. 78, Brebes'),
    ('180', 'KC-180-01', 'KC Purwokerto',          'KC',  'Purwokerto', 'Jl. Jend. Sudirman No. 459, Purwokerto'),
    ('180', 'KCP-180-02','KCP Cilacap',            'KCP', 'Cilacap',    'Jl. A. Yani No. 54, Cilacap'),
    ('180', 'KCP-180-03','KCP Purbalingga',        'KCP', 'Purbalingga','Jl. Jend. Sudirman No. 102, Purbalingga'),
    ('184', 'KC-184-01', 'KC Kudus',               'KC',  'Kudus',      'Jl. Jend. Sudirman No. 54, Kudus'),
    ('184', 'KCP-184-02','KCP Pati',               'KCP', 'Pati',       'Jl. Panglima Sudirman No. 61, Pati'),
    ('184', 'KCP-184-03','KCP Jepara',             'KCP', 'Jepara',     'Jl. Kartini No. 34, Jepara'),
    ('185', 'KC-185-01', 'KC Magelang',            'KC',  'Magelang',   'Jl. Pemuda No. 41, Magelang'),
    ('185', 'KCP-185-02','KCP Purworejo',          'KCP', 'Purworejo',  'Jl. A. Yani No. 22, Purworejo'),
    ('185', 'KCP-185-03','KCP Kebumen',            'KCP', 'Kebumen',    'Jl. Pahlawan No. 119, Kebumen')
) AS v(area_code, code, name, branch_type, city, address)
ON a.code = v.area_code
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    branch_type = EXCLUDED.branch_type,
    city = EXCLUDED.city,
    address = EXCLUDED.address;

-- 4. Roles
INSERT INTO roles (code, name, description, hierarchy_level)
VALUES
    ('SUPER_ADMIN', 'Super Admin — Region VII', 'Regional Relationship Business Manager / Regional Admin with full Region VII visibility and configuration control.', 1),
    ('AREA_ADMIN',  'Area Admin',               'Area Credit Card Admin / Coordinator scoped strictly to one Area and its Branches.', 2),
    ('BRANCH_USER', 'Branch User',              'Branch RM / Sales Officer scoped strictly to one assigned Branch.', 3)
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    hierarchy_level = EXCLUDED.hierarchy_level;

-- 5. Permissions
INSERT INTO permissions (code, module, description) VALUES
    ('dashboard.view_region',      'dashboard',   'View consolidated Region VII performance & Area comparisons'),
    ('dashboard.view_area',        'dashboard',   'View assigned Area and Branch performance'),
    ('leads.read',                 'acquisition', 'View customer leads within authorized scope'),
    ('leads.create',               'acquisition', 'Create new customer leads'),
    ('leads.assign',               'acquisition', 'Assign leads to Areas, Branches, or PICs'),
    ('leads.update_followup',      'acquisition', 'Update customer follow-up status and log activities'),
    ('leads.update_pipeline',      'acquisition', 'Update acquisition pipeline stage and application status'),
    ('cards.read',                 'transactions','View approved & issued credit cards within scope'),
    ('cards.update_lifecycle',     'transactions','Update card production, dispatch, delivery, and activation lifecycle'),
    ('transactions.read',          'transactions','View credit card transactions within scope'),
    ('customers.read',             'customers',   'Access unified customer profile within scope'),
    ('customers.unmask_contact',   'customers',   'Reveal unmasked customer contact details (audited)'),
    ('forecasting.read',           'forecasting', 'View forecasting & scenario projections'),
    ('forecasting.configure',      'forecasting', 'Modify forecasting assumptions & regenerate snapshots'),
    ('imports.execute',            'data',        'Upload, validate, and commit Excel/CSV data imports'),
    ('reports.export',             'reports',     'Export scoped Excel/CSV operational and management reports'),
    ('users.manage',               'admin',       'Create, update, deactivate users and assign roles'),
    ('org.configure',              'admin',       'Configure Regions, Areas, Branches, Streams, and Thresholds'),
    ('targets.configure',          'admin',       'Configure reporting periods and monthly targets'),
    ('audit.read',                 'admin',       'Inspect system security and operational audit logs')
ON CONFLICT (code) DO UPDATE SET
    module = EXCLUDED.module,
    description = EXCLUDED.description;

-- 6. Role-Permission Mapping
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON (
    r.code = 'SUPER_ADMIN'
    OR (r.code = 'AREA_ADMIN' AND p.code IN (
        'dashboard.view_area', 'leads.read', 'leads.create', 'leads.update_followup',
        'leads.update_pipeline', 'cards.read', 'cards.update_lifecycle', 'transactions.read',
        'customers.read', 'customers.unmask_contact', 'forecasting.read',
        'imports.execute', 'reports.export'
    ))
    OR (r.code = 'BRANCH_USER' AND p.code IN (
        'dashboard.view_area', 'leads.read', 'leads.update_followup',
        'leads.update_pipeline', 'cards.read', 'transactions.read', 'customers.read'
    ))
)
ON CONFLICT DO NOTHING;

-- 7. Six Acquisition Streams (with configurable thresholds)
INSERT INTO acquisition_streams (
    code, name, short_label, description, threshold_metric, threshold_amount,
    reference_card_type, reference_limit, display_order
) VALUES
    ('WEALTH_PRIORITAS', 'Wealth / Prioritas Customers', 'Wealth / Prioritas',
     'Existing Wealth & Mandiri Prioritas customers targeted for Mandiri Signature / World Elite.',
     'AUM / Signature Reference Limit', 40000000.00, 'Mandiri Signature', 40000000.00, 1),
    ('MERCHANT', 'Merchant Business Owners', 'Merchant Owners',
     'Existing Mandiri EDC & QRIS merchant owners with high recurring business spend potential.',
     'Monthly Merchant Settlement', 25000000.00, 'Mandiri Platinum', 25000000.00, 2),
    ('PAYROLL', 'Payroll Customers', 'Payroll',
     'Mandiri payroll customers meeting minimum monthly salary eligibility criteria.',
     'Monthly Payroll Income', 10000000.00, 'Mandiri Gold / Everyday', 15000000.00, 3),
    ('FUND_BASED', 'Fund-Based Customers', 'Fund-Based (DPK)',
     'Tabungan / Deposito customers meeting minimum average fund balance criteria.',
     'Minimum Fund Balance (DPK)', 50000000.00, 'Mandiri Platinum', 20000000.00, 4),
    ('SME_DEBTOR', 'SME Banking Debtors', 'SME Debtors',
     'Existing Kredit Usaha Rakyat / SME Banking borrowers and business decision-makers.',
     'SME Facility Limit', 100000000.00, 'Mandiri Platinum / Pertamina', 25000000.00, 5),
    ('COMMERCIAL_DEBTOR', 'Commercial Banking Debtors', 'Commercial Debtors',
     'Existing Commercial Banking corporate debtors, owners, and key executives.',
     'Commercial Facility Limit', 500000000.00, 'Mandiri Signature', 50000000.00, 6)
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    short_label = EXCLUDED.short_label,
    threshold_metric = EXCLUDED.threshold_metric,
    threshold_amount = EXCLUDED.threshold_amount,
    reference_card_type = EXCLUDED.reference_card_type,
    reference_limit = EXCLUDED.reference_limit,
    display_order = EXCLUDED.display_order;

-- 8. Credit Card Products
INSERT INTO credit_card_products (code, name, tier, min_limit, max_limit, default_limit, annual_fee) VALUES
    ('MDR-SIG', 'Mandiri Signature',          'SIGNATURE', 40000000, 150000000, 40000000, 900000),
    ('MDR-PRV', 'Mandiri Prioritas World',    'PRIORITY',  50000000, 300000000, 75000000, 0),
    ('MDR-PLT', 'Mandiri Platinum',           'PLATINUM',  20000000,  75000000, 25000000, 600000),
    ('MDR-GLD', 'Mandiri Gold',               'GOLD',       5000000,  25000000, 12000000, 300000),
    ('MDR-EVD', 'Mandiri Everyday Card',      'GOLD',       5000000,  30000000, 15000000, 300000),
    ('MDR-PTM', 'Mandiri Pertamina Card',     'COBRAND',    8000000,  40000000, 18000000, 400000),
    ('MDR-SHP', 'Mandiri Shopee Card',        'COBRAND',    5000000,  25000000, 10000000, 250000)
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    tier = EXCLUDED.tier,
    default_limit = EXCLUDED.default_limit;

-- 9. 12-Stage Configurable Acquisition Pipeline
INSERT INTO pipeline_statuses (code, label, step_order, category, is_terminal, color_token) VALUES
    ('NEW_LEAD',                'New Lead',                1,  'LEAD',        FALSE, 'slate'),
    ('ASSIGNED',                'Assigned',                2,  'LEAD',        FALSE, 'blue'),
    ('NOT_YET_CONTACTED',       'Not Yet Contacted',       3,  'FOLLOW_UP',   FALSE, 'amber'),
    ('CONTACTED',               'Contacted',               4,  'FOLLOW_UP',   FALSE, 'sky'),
    ('INTERESTED',              'Interested',              5,  'FOLLOW_UP',   FALSE, 'indigo'),
    ('NOT_INTERESTED',          'Not Interested',          6,  'CLOSED',      TRUE,  'zinc'),
    ('APPLICATION_IN_PROGRESS', 'Application in Progress', 7,  'APPLICATION', FALSE, 'violet'),
    ('APPLICATION_SUBMITTED',   'Application Submitted',   8,  'APPLICATION', FALSE, 'blue'),
    ('UNDER_REVIEW',            'Under Review',            9,  'APPLICATION', FALSE, 'amber'),
    ('APPROVED',                'Approved',                10, 'DECISION',    TRUE,  'emerald'),
    ('REJECTED',                'Rejected',                11, 'DECISION',    TRUE,  'rose'),
    ('CANCELLED',               'Cancelled',               12, 'CLOSED',      TRUE,  'neutral')
ON CONFLICT (code) DO UPDATE SET
    label = EXCLUDED.label,
    step_order = EXCLUDED.step_order,
    category = EXCLUDED.category,
    is_terminal = EXCLUDED.is_terminal,
    color_token = EXCLUDED.color_token;

-- Valid pipeline transitions
INSERT INTO pipeline_transitions (from_status, to_status, requires_note) VALUES
    ('NEW_LEAD',                'ASSIGNED',                FALSE),
    ('NEW_LEAD',                'NOT_YET_CONTACTED',       FALSE),
    ('NEW_LEAD',                'CANCELLED',               TRUE),
    ('ASSIGNED',                'NOT_YET_CONTACTED',       FALSE),
    ('ASSIGNED',                'CONTACTED',               FALSE),
    ('ASSIGNED',                'CANCELLED',               TRUE),
    ('NOT_YET_CONTACTED',       'CONTACTED',               FALSE),
    ('NOT_YET_CONTACTED',       'NOT_INTERESTED',          TRUE),
    ('NOT_YET_CONTACTED',       'CANCELLED',               TRUE),
    ('CONTACTED',               'INTERESTED',              FALSE),
    ('CONTACTED',               'NOT_INTERESTED',          TRUE),
    ('CONTACTED',               'APPLICATION_IN_PROGRESS', FALSE),
    ('CONTACTED',               'CANCELLED',               TRUE),
    ('INTERESTED',              'APPLICATION_IN_PROGRESS', FALSE),
    ('INTERESTED',              'APPLICATION_SUBMITTED',   FALSE),
    ('INTERESTED',              'NOT_INTERESTED',          TRUE),
    ('INTERESTED',              'CANCELLED',               TRUE),
    ('APPLICATION_IN_PROGRESS', 'APPLICATION_SUBMITTED',   FALSE),
    ('APPLICATION_IN_PROGRESS', 'CANCELLED',               TRUE),
    ('APPLICATION_SUBMITTED',   'UNDER_REVIEW',            FALSE),
    ('APPLICATION_SUBMITTED',   'APPROVED',                FALSE),
    ('APPLICATION_SUBMITTED',   'REJECTED',                TRUE),
    ('APPLICATION_SUBMITTED',   'CANCELLED',               TRUE),
    ('UNDER_REVIEW',            'APPROVED',                FALSE),
    ('UNDER_REVIEW',            'REJECTED',                TRUE),
    ('UNDER_REVIEW',            'CANCELLED',               TRUE)
ON CONFLICT DO NOTHING;

-- 10. Reporting Periods (Full Year Jan 2026 - Dec 2026 current MTD)
INSERT INTO reporting_periods (period_code, label, start_date, end_date, is_current, is_closed) VALUES
    ('2026-01', 'Jan 2026', '2026-01-01', '2026-01-31', FALSE, TRUE),
    ('2026-02', 'Feb 2026', '2026-02-01', '2026-02-28', FALSE, TRUE),
    ('2026-03', 'Mar 2026', '2026-03-01', '2026-03-31', FALSE, TRUE),
    ('2026-04', 'Apr 2026', '2026-04-01', '2026-04-30', FALSE, TRUE),
    ('2026-05', 'May 2026', '2026-05-01', '2026-05-31', FALSE, TRUE),
    ('2026-06', 'Jun 2026', '2026-06-01', '2026-06-30', FALSE, TRUE),
    ('2026-07', 'Jul 2026', '2026-07-01', '2026-07-31', FALSE, TRUE),
    ('2026-08', 'Aug 2026', '2026-08-01', '2026-08-31', FALSE, TRUE),
    ('2026-09', 'Sep 2026', '2026-09-01', '2026-09-30', FALSE, TRUE),
    ('2026-10', 'Oct 2026', '2026-10-01', '2026-10-31', FALSE, TRUE),
    ('2026-11', 'Nov 2026', '2026-11-01', '2026-11-30', FALSE, TRUE),
    ('2026-12', 'Dec 2026 (MTD)', '2026-12-01', '2026-12-31', TRUE, FALSE)
ON CONFLICT (period_code) DO UPDATE SET
    label = EXCLUDED.label,
    is_current = EXCLUDED.is_current,
    is_closed = EXCLUDED.is_closed;

-- 11. Configurable System Settings & BI Rule Thresholds
INSERT INTO system_settings (key, value_json, category, description) VALUES
    ('bi.lead_no_followup_high_days', '{"days": 7}'::jsonb, 'BI_RULES',
     'Days without follow-up before a lead is flagged as HIGH priority overdue'),
    ('bi.card_no_activation_high_days', '{"days": 14}'::jsonb, 'BI_RULES',
     'Days since approval without card activation before flagging HIGH priority'),
    ('bi.card_delivered_no_activation_medium_days', '{"days": 5}'::jsonb, 'BI_RULES',
     'Days since delivery/receipt without activation before flagging MEDIUM priority'),
    ('bi.card_activated_no_tx_medium_days', '{"days": 14}'::jsonb, 'BI_RULES',
     'Days since activation without first transaction before flagging MEDIUM priority'),
    ('bi.low_conversion_threshold_pct', '{"pct": 18}'::jsonb, 'BI_RULES',
     'Minimum lead-to-approved conversion rate (%) before stream/area triggers insight alert'),
    ('security.mask_contact_in_exports', '{"enabled": true}'::jsonb, 'SECURITY',
     'Mask customer phone/email in Excel/CSV exports for compliance'),
    ('security.session_ttl_hours', '{"hours": 12}'::jsonb, 'SECURITY',
     'Server-side session lifetime in hours')
ON CONFLICT (key) DO NOTHING;

-- 12. Baseline Regional Forecast Assumptions
INSERT INTO forecast_assumptions (
    scope_type, area_id, stream_id,
    lead_growth_rate, conversion_rate_delta, activation_rate_delta,
    first_tx_rate_delta, avg_spend_multiplier, conservative_factor,
    optimistic_factor, lookback_months, methodology_notes
) VALUES (
    'REGION', NULL, NULL,
    0.0600, 0.0150, 0.0200, 0.0250, 1.0400,
    0.8500, 1.1800, 3,
    'Weighted 3-month trailing actuals + prorated current-month run-rate using business-day elapsed ratio, adjusted by conversion funnel rates.'
)
ON CONFLICT ON CONSTRAINT uq_forecast_assumption_scope DO NOTHING;
