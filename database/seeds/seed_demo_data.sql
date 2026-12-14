-- seed_demo_data.sql
-- Synthetic Development & Demonstration Dataset for Region VII / Jawa 2 (All 8 Areas)
-- Covers all 12 reporting periods (2026-01 to 2026-12 MTD as of 2026-12-14)
-- Includes carry-over unfollowed-up leads, LOS PEGA Loan IDs, 5 Mandiri channels, and Daily Incomings.

DO $$
DECLARE
    v_existing_leads INT;
    v_reg_id UUID;
    v_super_id UUID;
    v_areas UUID[];
    v_area_codes TEXT[] := ARRAY['135','136','137','138','139','180','184','185'];
    v_streams UUID[];
    v_stream_codes TEXT[] := ARRAY['WEALTH_PRIORITAS','MERCHANT','PAYROLL','FUND_BASED','SME_DEBTOR','COMMERCIAL_DEBTOR'];
    v_products UUID[];
    v_product_names TEXT[];
    v_product_limits NUMERIC[];
    v_periods TEXT[] := ARRAY['2026-01','2026-02','2026-03','2026-04','2026-05','2026-06','2026-07','2026-08','2026-09','2026-10','2026-11','2026-12'];

    v_first_names TEXT[] := ARRAY[
        'Budi','Siti','Agus','Dewi','Andi','Rina','Hendra','Lestari','Bambang','Sri',
        'Rudi','Maya','Eko','Indah','Dedi','Putri','Wahyu','Fitri','Tono','Ratna',
        'Irwan','Yuni','Fajar','Wulan','Arif','Nadia','Bayu','Kartika','Rizki','Ayu',
        'Dimas','Sari','Yoga','Mega','Hadi','Anisa','Taufik','Novi','Gunawan','Puspita'
    ];
    v_last_names TEXT[] := ARRAY[
        'Santoso','Wijaya','Pratama','Kusuma','Nugroho','Hidayat','Saputra','Rahmawati',
        'Setiawan','Lestari','Wibowo','Purnama','Hartono','Susanto','Suharto','Utami',
        'Kurniawan','Permana','Handayani','Sulistyo','Gunawan','Surya','Mahendra','Halim'
    ];
    v_merchants TEXT[] := ARRAY[
        'Tokopedia Marketplace','Shopee Indonesia','Pertamina SPBU Jawa Tengah','Garuda Indonesia',
        'Superindo Supermarket','Paragon Mall Semarang','Pakuwon Mall Jogja','Solo Square Retail',
        'Hotel Tentrem Semarang','RSUP Dr. Kariadi','Indomaret Point','Grab Transport & Food',
        'KAI Access Ticketing','PLN Mobile Billing','Blibli Electronics','Ace Hardware DIY'
    ];
    v_categories TEXT[] := ARRAY[
        'E-Commerce','E-Commerce','Fuel & Auto','Travel & Airlines',
        'Groceries','Department Store','Department Store','Retail Shopping',
        'Hospitality','Healthcare','Convenience','Transport & Dining',
        'Travel & Transit','Utilities','Electronics','Home & Living'
    ];
    v_tx_channels TEXT[] := ARRAY['ECOMMERCE','ECOMMERCE','POS','ECOMMERCE','POS','POS','POS','POS','POS','POS','QRIS_CC','ECOMMERCE','ECOMMERCE','RECURRING','ECOMMERCE','POS'];
    v_fu_channels TEXT[] := ARRAY['VIP','CAKRA','WL_LIVIN','MKK','SIAGA'];

    i INT;
    j INT;
    k INT;
    v_area_idx INT;
    v_area_id UUID;
    v_branch_id UUID;
    v_branch_ids UUID[];
    v_area_admin_id UUID;
    v_stream_idx INT;
    v_stream_id UUID;
    v_prod_idx INT;
    v_prod_id UUID;
    v_cust_id UUID;
    v_cust_ids UUID[] := ARRAY[]::UUID[];
    v_cust_area_idx INT[] := ARRAY[]::INT[];
    v_lead_id UUID;
    v_app_id UUID;
    v_card_id UUID;

    v_period TEXT;
    v_period_start DATE;
    v_max_day INT;
    v_recv_date DATE;
    v_sub_date DATE;
    v_app_date DATE;
    v_pipeline TEXT;
    v_followup_status TEXT;
    v_app_status TEXT;
    v_card_status TEXT;
    v_limit NUMERIC;
    v_roll INT;
    v_tx_count INT;
    v_tx_amt NUMERIC;
    v_total_amt NUMERIC;
    v_first_tx_date DATE;
    v_last_tx_date DATE;
    v_batch_id UUID;
    v_pic_name TEXT;
    v_cif TEXT;
    v_loan_id TEXT;
    v_channel TEXT;
    v_lead_seq INT := 0;
    v_app_seq INT := 0;
    v_card_seq INT := 0;
    v_tx_seq INT := 0;
    v_inc_seq INT := 0;
BEGIN
    SELECT COUNT(*) INTO v_existing_leads FROM leads;
    IF v_existing_leads > 0 THEN
        RAISE NOTICE 'Demo data already seeded (% leads present). Skipping.', v_existing_leads;
        RETURN;
    END IF;

    SELECT id INTO v_reg_id FROM regions WHERE code = 'REG-07';
    SELECT id INTO v_super_id FROM users WHERE username = 'rbm.region7';

    v_areas := ARRAY(
        SELECT a.id FROM unnest(v_area_codes) WITH ORDINALITY AS t(code, ord)
        JOIN areas a ON a.code = t.code
        ORDER BY t.ord
    );

    v_streams := ARRAY(
        SELECT s.id FROM unnest(v_stream_codes) WITH ORDINALITY AS t(code, ord)
        JOIN acquisition_streams s ON s.code = t.code
        ORDER BY t.ord
    );

    SELECT array_agg(id ORDER BY default_limit DESC),
           array_agg(name ORDER BY default_limit DESC),
           array_agg(default_limit ORDER BY default_limit DESC)
    INTO v_products, v_product_names, v_product_limits
    FROM credit_card_products;

    -- 1. Seed Monthly Targets across all 12 months and all 8 Areas
    FOR i IN 1..array_length(v_periods, 1) LOOP
        v_period := v_periods[i];
        FOR v_area_idx IN 1..8 LOOP
            DECLARE
                v_base INT := CASE v_area_idx
                    WHEN 1 THEN 14 -- 135 Semarang Pemuda
                    WHEN 2 THEN 12 -- 136 Semarang Pahlawan
                    WHEN 3 THEN 14 -- 137 Yogyakarta
                    WHEN 4 THEN 12 -- 138 Solo
                    WHEN 5 THEN 9  -- 139 Tegal
                    WHEN 6 THEN 9  -- 180 Purwokerto
                    WHEN 7 THEN 8  -- 184 Kudus
                    ELSE 7         -- 185 Magelang
                END;
            BEGIN
                INSERT INTO monthly_targets (
                    reporting_period, region_id, area_id, branch_id, stream_id,
                    target_leads, target_applications, target_approved_cards,
                    target_activated_cards, target_transacting_cards,
                    target_tx_volume, target_tx_amount
                ) VALUES (
                    v_period, v_reg_id, v_areas[v_area_idx], NULL, NULL,
                    v_base,
                    ROUND(v_base * 0.62)::INT,
                    ROUND(v_base * 0.45)::INT,
                    ROUND(v_base * 0.38)::INT,
                    ROUND(v_base * 0.32)::INT,
                    ROUND(v_base * 3.8)::INT,
                    (v_base * 18500000)::NUMERIC(18,2)
                );
            END;
        END LOOP;
    END LOOP;

    -- 2. Create 240 Unique Customers across all 8 Areas & 24 Branches
    FOR i IN 1..240 LOOP
        v_area_idx := ((i - 1) % 8) + 1;
        v_area_id := v_areas[v_area_idx];

        SELECT array_agg(id ORDER BY code) INTO v_branch_ids FROM branches WHERE area_id = v_area_id;
        v_branch_id := v_branch_ids[((i - 1) % array_length(v_branch_ids, 1)) + 1];

        SELECT id, full_name INTO v_area_admin_id, v_pic_name
        FROM users WHERE area_id = v_area_id AND deleted_at IS NULL ORDER BY created_at LIMIT 1;

        v_stream_idx := ((i * 7 + v_area_idx) % 6) + 1;
        v_cif := 'CIF' || LPAD((7000100 + i)::TEXT, 10, '0');

        INSERT INTO customers (
            cif, full_name, phone, email, segment, occupation, company_name,
            monthly_income, fund_balance, is_merchant, debtor_type,
            region_id, area_id, branch_id, pic_user_id, lifecycle_stage, notes
        ) VALUES (
            v_cif,
            v_first_names[((i - 1) % array_length(v_first_names, 1)) + 1] || ' ' ||
            v_last_names[((i * 3 - 1) % array_length(v_last_names, 1)) + 1],
            '081' || ((i % 7) + 2)::TEXT || LPAD(((10000000 + i * 7919) % 90000000 + 10000000)::TEXT, 8, '0'),
            LOWER(v_first_names[((i - 1) % array_length(v_first_names, 1)) + 1]) || '.' ||
            LOWER(v_last_names[((i * 3 - 1) % array_length(v_last_names, 1)) + 1]) || i::TEXT || '@mandiri-nasabah.id',
            CASE v_stream_idx
                WHEN 1 THEN 'Mandiri Prioritas'
                WHEN 2 THEN 'Merchant UMKM & Retail'
                WHEN 3 THEN 'Payroll Corporate'
                WHEN 4 THEN 'High Net Fund Saver'
                WHEN 5 THEN 'SME Banking Debtor'
                ELSE 'Commercial Debtor'
            END,
            CASE v_stream_idx
                WHEN 1 THEN 'Business Executive / Investor'
                WHEN 2 THEN 'Business Owner'
                WHEN 3 THEN 'Senior Manager'
                WHEN 4 THEN 'Private Practitioner'
                WHEN 5 THEN 'CV / UD Owner'
                ELSE 'Corporate Director'
            END,
            CASE v_stream_idx
                WHEN 2 THEN 'UD Makmur Sejahtera ' || i::TEXT
                WHEN 5 THEN 'CV Karya Mandiri ' || i::TEXT
                WHEN 6 THEN 'PT Nusantara Logistik ' || i::TEXT
                ELSE 'PT Mitra Jawa Tengah'
            END,
            CASE v_stream_idx
                WHEN 1 THEN 65000000 + (i % 5) * 15000000
                WHEN 2 THEN 32000000 + (i % 6) * 8000000
                WHEN 3 THEN 14000000 + (i % 6) * 3500000
                WHEN 4 THEN 24000000 + (i % 5) * 6000000
                WHEN 5 THEN 38000000 + (i % 4) * 9000000
                ELSE 85000000 + (i % 4) * 20000000
            END,
            CASE v_stream_idx
                WHEN 1 THEN 850000000 + (i % 6) * 180000000
                WHEN 4 THEN 95000000 + (i % 8) * 35000000
                ELSE 45000000 + (i % 7) * 15000000
            END,
            (v_stream_idx = 2),
            CASE v_stream_idx WHEN 5 THEN 'SME' WHEN 6 THEN 'COMMERCIAL' ELSE 'NONE' END,
            v_reg_id, v_area_id, v_branch_id, v_area_admin_id, 'LEAD',
            'Unified customer profile synchronized from Region VII acquisition base.'
        ) RETURNING id INTO v_cust_id;

        v_cust_ids := array_append(v_cust_ids, v_cust_id);
        v_cust_area_idx := array_append(v_cust_area_idx, v_area_idx);
    END LOOP;

    -- 3. Generate 480 Leads across all 12 months (40 per month Jan-Dec 2026)
    FOR i IN 1..480 LOOP
        v_lead_seq := v_lead_seq + 1;
        k := ((i - 1) % 240) + 1;
        v_cust_id := v_cust_ids[k];
        v_area_idx := v_cust_area_idx[k];
        v_area_id := v_areas[v_area_idx];

        SELECT branch_id, pic_user_id INTO v_branch_id, v_area_admin_id FROM customers WHERE id = v_cust_id;
        SELECT full_name INTO v_pic_name FROM users WHERE id = v_area_admin_id;

        j := ((i - 1) / 40) + 1; -- 1..12 (Jan..Dec)
        v_period := v_periods[j];
        v_period_start := TO_DATE(v_period || '-01', 'YYYY-MM-DD');
        v_max_day := CASE WHEN j = 12 THEN 13 ELSE 26 END;
        v_recv_date := v_period_start + ((i * 5 + j * 3) % v_max_day);

        v_stream_idx := ((i * 3 + v_area_idx) % 6) + 1;
        v_stream_id := v_streams[v_stream_idx];
        v_channel := v_fu_channels[((i + v_area_idx) % 5) + 1];

        v_prod_idx := CASE v_stream_idx
            WHEN 1 THEN 2
            WHEN 6 THEN 1
            WHEN 2 THEN 3
            WHEN 5 THEN 4
            WHEN 4 THEN 3
            ELSE CASE WHEN (i % 2 = 0) THEN 5 ELSE 6 END
        END;
        v_prod_id := v_products[v_prod_idx];
        v_limit := v_product_limits[v_prod_idx];

        v_roll := (i * 17 + v_area_idx * 13 + j * 7) % 100;

        IF j = 12 THEN
            IF v_area_idx = 5 AND v_roll < 50 THEN
                v_pipeline := CASE WHEN v_roll < 22 THEN 'NEW_LEAD' WHEN v_roll < 36 THEN 'ASSIGNED' ELSE 'NOT_YET_CONTACTED' END;
                v_recv_date := DATE '2026-12-01' + (i % 4);
            ELSIF v_roll < 18 THEN
                v_pipeline := 'NEW_LEAD';
                v_recv_date := DATE '2026-12-02' + (i % 3);
            ELSIF v_roll < 30 THEN
                v_pipeline := 'NOT_YET_CONTACTED';
                v_recv_date := DATE '2026-12-01' + (i % 4);
            ELSIF v_roll < 44 THEN
                v_pipeline := 'CONTACTED';
            ELSIF v_roll < 56 THEN
                v_pipeline := 'INTERESTED';
            ELSIF v_roll < 68 THEN
                v_pipeline := 'APPLICATION_IN_PROGRESS';
            ELSIF v_roll < 80 THEN
                v_pipeline := 'APPLICATION_SUBMITTED';
            ELSIF v_roll < 88 THEN
                v_pipeline := 'UNDER_REVIEW';
            ELSIF v_roll < 96 THEN
                v_pipeline := 'APPROVED';
            ELSE
                v_pipeline := 'REJECTED';
            END IF;
        ELSE
            -- Leave realistic unfollowed-up carry-over leads from Jan-Nov!
            IF v_roll < 12 THEN
                v_pipeline := 'NOT_YET_CONTACTED';
            ELSIF v_roll < 18 THEN
                v_pipeline := 'ASSIGNED';
            ELSIF v_roll < 24 THEN
                v_pipeline := 'NOT_INTERESTED';
            ELSIF v_roll < 28 THEN
                v_pipeline := 'CANCELLED';
            ELSIF v_roll < 36 THEN
                v_pipeline := 'REJECTED';
            ELSIF v_roll < 42 THEN
                v_pipeline := 'UNDER_REVIEW';
            ELSIF v_roll < 48 THEN
                v_pipeline := 'APPLICATION_SUBMITTED';
            ELSE
                v_pipeline := 'APPROVED';
            END IF;
        END IF;

        v_followup_status := CASE
            WHEN v_pipeline IN ('NEW_LEAD','ASSIGNED','NOT_YET_CONTACTED') THEN 'NOT_STARTED'
            WHEN v_pipeline IN ('CONTACTED','INTERESTED','APPLICATION_IN_PROGRESS') THEN 'IN_PROGRESS'
            ELSE 'COMPLETED'
        END;

        v_sub_date := CASE
            WHEN v_pipeline IN ('APPLICATION_SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED')
            THEN LEAST(DATE '2026-12-14', v_recv_date + 3 + (i % 4))
            ELSE NULL
        END;

        v_app_date := CASE
            WHEN v_pipeline = 'APPROVED'
            THEN LEAST(DATE '2026-12-14', COALESCE(v_sub_date, v_recv_date) + 4 + (i % 4))
            ELSE NULL
        END;

        v_loan_id := NULL;
        IF v_pipeline IN ('APPLICATION_IN_PROGRESS','APPLICATION_SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED') THEN
            v_app_seq := v_app_seq + 1;
            v_loan_id := 'PEGA-' || v_area_codes[v_area_idx] || '-' || REPLACE(v_period, '-', '') || '-' || LPAD(v_app_seq::TEXT, 5, '0');
        END IF;

        INSERT INTO leads (
            lead_code, customer_id, stream_id, region_id, area_id, branch_id,
            pic_user_id, pic_name, lead_received_date, assigned_at,
            follow_up_date, last_follow_up_date, follow_up_status, pipeline_status,
            card_product_id, credit_card_type, proposed_limit,
            loan_id, application_ref, application_submission_date, approval_date,
            notes, next_action, next_follow_up_date, reporting_period
        ) VALUES (
            'LD-R7-' || REPLACE(v_period, '-', '') || '-' || LPAD(v_lead_seq::TEXT, 4, '0'),
            v_cust_id, v_stream_id, v_reg_id, v_area_id,
            CASE WHEN v_pipeline = 'NEW_LEAD' AND (i % 2 = 0) THEN NULL ELSE v_branch_id END,
            CASE WHEN v_pipeline = 'NEW_LEAD' AND (i % 2 = 0) THEN NULL ELSE v_area_admin_id END,
            CASE WHEN v_pipeline = 'NEW_LEAD' AND (i % 2 = 0) THEN NULL ELSE v_pic_name END,
            v_recv_date,
            CASE WHEN v_pipeline <> 'NEW_LEAD' THEN (v_recv_date + 1)::TIMESTAMPTZ ELSE NULL END,
            CASE WHEN v_followup_status <> 'NOT_STARTED' THEN v_recv_date + 2 ELSE NULL END,
            CASE WHEN v_followup_status <> 'NOT_STARTED' THEN (v_recv_date + 2)::TIMESTAMPTZ ELSE NULL END,
            v_followup_status,
            v_pipeline,
            v_prod_id,
            v_product_names[v_prod_idx],
            v_limit,
            v_loan_id,
            CASE WHEN v_loan_id IS NOT NULL THEN 'APP-R7-' || LPAD(v_app_seq::TEXT, 5, '0') ELSE NULL END,
            v_sub_date,
            v_app_date,
            'Lead sourced from ' || v_stream_codes[v_stream_idx] || ' (' || v_channel || ').',
            CASE
                WHEN v_pipeline IN ('NEW_LEAD','ASSIGNED','NOT_YET_CONTACTED') THEN 'Initial RM outreach via ' || v_channel
                WHEN v_pipeline IN ('CONTACTED','INTERESTED') THEN 'Collect KTP, NPWP & submit to LOS PEGA'
                WHEN v_pipeline IN ('APPLICATION_IN_PROGRESS','APPLICATION_SUBMITTED','UNDER_REVIEW') THEN 'Monitor LOS PEGA (' || COALESCE(v_loan_id, '-') || ') & H+1 HO Report'
                WHEN v_pipeline = 'APPROVED' THEN 'Monitor card printing, delivery & activation'
                ELSE 'Archive outcome'
            END,
            CASE
                WHEN v_pipeline IN ('NEW_LEAD','ASSIGNED','NOT_YET_CONTACTED','CONTACTED','INTERESTED')
                THEN LEAST(DATE '2026-12-20', v_recv_date + 3)
                ELSE NULL
            END,
            v_period
        ) RETURNING id INTO v_lead_id;

        INSERT INTO lead_status_history (lead_id, from_status, to_status, changed_by, remarks, changed_at)
        VALUES (v_lead_id, NULL, 'NEW_LEAD', v_super_id, 'Lead ingested into Region VII pipeline', v_recv_date::TIMESTAMPTZ);

        IF v_pipeline <> 'NEW_LEAD' THEN
            INSERT INTO lead_status_history (lead_id, from_status, to_status, changed_by, remarks, changed_at)
            VALUES (v_lead_id, 'NEW_LEAD', v_pipeline, v_area_admin_id, 'Updated via RM workflow', (v_recv_date + 2)::TIMESTAMPTZ);
        END IF;

        IF v_followup_status <> 'NOT_STARTED' THEN
            INSERT INTO follow_up_activities (
                lead_id, customer_id, pic_user_id, pic_name, channel, outcome,
                previous_status, new_status, notes, next_action, next_follow_up_date, followed_up_at
            ) VALUES (
                v_lead_id, v_cust_id, v_area_admin_id, v_pic_name, v_channel,
                CASE
                    WHEN v_pipeline = 'NOT_INTERESTED' THEN 'NOT_INTERESTED'
                    WHEN v_pipeline IN ('APPLICATION_SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED') THEN 'SUBMITTED'
                    WHEN v_pipeline = 'APPLICATION_IN_PROGRESS' THEN 'DOCS_COLLECTED'
                    ELSE 'INTERESTED'
                END,
                'NOT_YET_CONTACTED', v_pipeline,
                'Follow-up via ' || v_channel || ' for Mandiri ' || v_product_names[v_prod_idx] || '.',
                'Track LOS PEGA & H+1 HO approval', LEAST(DATE '2026-12-20', v_recv_date + 4),
                (v_recv_date + 2)::TIMESTAMPTZ
            );
        END IF;

        IF v_loan_id IS NOT NULL THEN
            v_app_status := CASE v_pipeline
                WHEN 'APPLICATION_IN_PROGRESS' THEN 'IN_PROGRESS'
                WHEN 'APPLICATION_SUBMITTED'   THEN 'SUBMITTED'
                WHEN 'UNDER_REVIEW'            THEN 'UNDER_REVIEW'
                WHEN 'APPROVED'                THEN 'APPROVED'
                ELSE 'REJECTED'
            END;

            INSERT INTO applications (
                application_ref, loan_id, lead_id, customer_id, stream_id, region_id, area_id, branch_id,
                pic_user_id, card_product_id, credit_card_type, proposed_limit, approved_limit,
                status, rejection_reason, submission_date, review_date, approval_date,
                reporting_period, notes
            ) VALUES (
                'APP-R7-' || LPAD(v_app_seq::TEXT, 5, '0'),
                v_loan_id, v_lead_id, v_cust_id, v_stream_id, v_reg_id, v_area_id, v_branch_id,
                v_area_admin_id, v_prod_id, v_product_names[v_prod_idx], v_limit,
                CASE WHEN v_app_status = 'APPROVED' THEN v_limit ELSE NULL END,
                v_app_status,
                CASE WHEN v_app_status = 'REJECTED' THEN 'DSR / Credit Bureau scoring threshold' ELSE NULL END,
                v_sub_date,
                CASE WHEN v_app_status IN ('UNDER_REVIEW','APPROVED','REJECTED') THEN COALESCE(v_sub_date, v_recv_date) + 2 ELSE NULL END,
                v_app_date,
                v_period,
                'LOS PEGA Loan ID: ' || v_loan_id
            ) RETURNING id INTO v_app_id;

            UPDATE customers SET lifecycle_stage = CASE
                WHEN v_app_status = 'APPROVED' THEN 'APPROVED'
                ELSE 'APPLICATION'
            END
            WHERE id = v_cust_id AND lifecycle_stage IN ('LEAD','FOLLOW_UP','APPLICATION');

            IF v_app_status = 'APPROVED' THEN
                v_card_seq := v_card_seq + 1;
                DECLARE
                    v_days_since_app INT := (DATE '2026-12-14' - v_app_date);
                    v_stage_roll INT := (v_card_seq * 19 + v_area_idx * 11) % 100;
                    v_prod_dt DATE := NULL;
                    v_disp_dt DATE := NULL;
                    v_deliv_dt DATE := NULL;
                    v_recv_card_dt DATE := NULL;
                    v_act_dt DATE := NULL;
                BEGIN
                    IF v_days_since_app <= 5 THEN
                        v_card_status := CASE WHEN v_stage_roll < 50 THEN 'APPROVED' ELSE 'IN_PRODUCTION' END;
                    ELSIF v_days_since_app <= 12 THEN
                        v_card_status := CASE
                            WHEN v_stage_roll < 25 THEN 'IN_PRODUCTION'
                            WHEN v_stage_roll < 55 THEN 'DISPATCHED'
                            WHEN v_stage_roll < 80 THEN 'DELIVERED'
                            ELSE 'ACTIVATED'
                        END;
                    ELSE
                        IF v_area_idx = 4 AND v_stage_roll < 24 THEN
                            v_card_status := CASE WHEN v_stage_roll < 12 THEN 'DELIVERED' ELSE 'RECEIVED' END;
                        ELSIF v_area_idx = 7 AND v_stage_roll < 30 THEN
                            v_card_status := 'ACTIVATED';
                        ELSIF v_stage_roll < 7 THEN
                            v_card_status := 'IN_PRODUCTION';
                        ELSIF v_stage_roll < 14 THEN
                            v_card_status := 'DISPATCHED';
                        ELSIF v_stage_roll < 22 THEN
                            v_card_status := 'DELIVERED';
                        ELSIF v_stage_roll < 32 THEN
                            v_card_status := 'ACTIVATED';
                        ELSIF v_stage_roll < 45 THEN
                            v_card_status := 'FIRST_TRANSACTION';
                        ELSE
                            v_card_status := 'ACTIVE_TRANSACTING';
                        END IF;
                    END IF;

                    IF v_card_status IN ('IN_PRODUCTION','DISPATCHED','DELIVERED','RECEIVED','ACTIVATED','FIRST_TRANSACTION','ACTIVE_TRANSACTING') THEN
                        v_prod_dt := LEAST(DATE '2026-12-14', v_app_date + 2);
                    END IF;
                    IF v_card_status IN ('DISPATCHED','DELIVERED','RECEIVED','ACTIVATED','FIRST_TRANSACTION','ACTIVE_TRANSACTING') THEN
                        v_disp_dt := LEAST(DATE '2026-12-14', v_app_date + 4);
                    END IF;
                    IF v_card_status IN ('DELIVERED','RECEIVED','ACTIVATED','FIRST_TRANSACTION','ACTIVE_TRANSACTING') THEN
                        v_deliv_dt := LEAST(DATE '2026-12-14', v_app_date + 6);
                    END IF;
                    IF v_card_status IN ('RECEIVED','ACTIVATED','FIRST_TRANSACTION','ACTIVE_TRANSACTING') THEN
                        v_recv_card_dt := LEAST(DATE '2026-12-14', v_app_date + 7);
                    END IF;
                    IF v_card_status IN ('ACTIVATED','FIRST_TRANSACTION','ACTIVE_TRANSACTING') THEN
                        v_act_dt := LEAST(DATE '2026-12-14', v_app_date + 9);
                    END IF;

                    v_total_amt := 0;
                    v_tx_count := 0;
                    v_first_tx_date := NULL;
                    v_last_tx_date := NULL;

                    INSERT INTO credit_cards (
                        card_ref, masked_card_number, application_id, customer_id, stream_id,
                        region_id, area_id, branch_id, pic_user_id, card_product_id, card_type,
                        credit_limit, current_lifecycle_status, status_updated_at,
                        approval_date, production_date, dispatch_date, delivery_date,
                        received_date, activation_date, next_action, remarks, reporting_period
                    ) VALUES (
                        'CC-R7-' || LPAD(v_card_seq::TEXT, 5, '0'),
                        '4111-XXXX-XXXX-' || LPAD((1000 + (v_card_seq * 73) % 8999)::TEXT, 4, '0'),
                        v_app_id, v_cust_id, v_stream_id, v_reg_id, v_area_id, v_branch_id,
                        v_area_admin_id, v_prod_id, v_product_names[v_prod_idx], v_limit,
                        v_card_status, COALESCE(v_act_dt, v_deliv_dt, v_disp_dt, v_prod_dt, v_app_date)::TIMESTAMPTZ,
                        v_app_date, v_prod_dt, v_disp_dt, v_deliv_dt, v_recv_card_dt, v_act_dt,
                        CASE
                            WHEN v_card_status IN ('APPROVED','IN_PRODUCTION','DISPATCHED') THEN 'Expedite courier delivery & notify cardholder'
                            WHEN v_card_status IN ('DELIVERED','RECEIVED') THEN 'Call cardholder to assist Livin activation'
                            WHEN v_card_status = 'ACTIVATED' THEN 'Trigger welcome spend / QRIS first transaction campaign'
                            ELSE 'Retain active spend & monitor monthly utilization'
                        END,
                        'Issued via Region VII automated approval workflow',
                        v_period
                    ) RETURNING id INTO v_card_id;

                    INSERT INTO card_lifecycle_events (credit_card_id, customer_id, from_status, to_status, event_date, aging_days, responsible_pic_id, responsible_pic_name, remarks)
                    VALUES (v_card_id, v_cust_id, NULL, 'APPROVED', v_app_date::TIMESTAMPTZ, 0, v_area_admin_id, v_pic_name, 'Application approved (H+1 HO Report)');

                    IF v_act_dt IS NOT NULL THEN
                        INSERT INTO card_lifecycle_events (credit_card_id, customer_id, from_status, to_status, event_date, aging_days, responsible_pic_id, responsible_pic_name, remarks)
                        VALUES (v_card_id, v_cust_id, 'DELIVERED', 'ACTIVATED', v_act_dt::TIMESTAMPTZ, GREATEST(0, v_act_dt - COALESCE(v_deliv_dt, v_app_date)), v_area_admin_id, v_pic_name, 'Activated via Livin by Mandiri');
                    END IF;

                    IF v_card_status IN ('FIRST_TRANSACTION','ACTIVE_TRANSACTING') AND v_act_dt IS NOT NULL THEN
                        v_tx_count := CASE
                            WHEN v_card_status = 'FIRST_TRANSACTION' THEN 1
                            ELSE 3 + ((v_card_seq + v_area_idx) % 5)
                        END;

                        FOR k IN 1..v_tx_count LOOP
                            v_tx_seq := v_tx_seq + 1;
                            DECLARE
                                v_m_idx INT := ((v_tx_seq + k * 3) % array_length(v_merchants, 1)) + 1;
                                v_tx_day DATE := LEAST(DATE '2026-12-14', v_act_dt + ((k - 1) * 6 + (v_tx_seq % 5)));
                                v_tx_period TEXT := TO_CHAR(v_tx_day, 'YYYY-MM');
                            BEGIN
                                IF v_tx_period < '2026-01' THEN v_tx_period := v_period; END IF;
                                IF v_tx_period > '2026-12' THEN v_tx_period := '2026-12'; END IF;

                                v_tx_amt := CASE
                                    WHEN v_stream_idx IN (1, 6) THEN (1800000 + ((v_tx_seq * 412000) % 14500000))
                                    WHEN v_stream_idx IN (2, 5) THEN (950000 + ((v_tx_seq * 275000) % 7500000))
                                    ELSE (320000 + ((v_tx_seq * 185000) % 3800000))
                                END;

                                INSERT INTO transactions (
                                    tx_ref, credit_card_id, customer_id, region_id, area_id, branch_id,
                                    merchant_name, merchant_category, tx_channel, tx_amount,
                                    estimated_mdr_revenue, tx_date, reporting_period, is_first_transaction
                                ) VALUES (
                                    'TX-R7-' || LPAD(v_tx_seq::TEXT, 6, '0'),
                                    v_card_id, v_cust_id, v_reg_id, v_area_id, v_branch_id,
                                    v_merchants[v_m_idx], v_categories[v_m_idx], v_tx_channels[v_m_idx],
                                    v_tx_amt, ROUND(v_tx_amt * 0.0175, 2),
                                    v_tx_day::TIMESTAMPTZ + INTERVAL '11 hours',
                                    v_tx_period, (k = 1)
                                );

                                v_total_amt := v_total_amt + v_tx_amt;
                                IF k = 1 THEN v_first_tx_date := v_tx_day; END IF;
                                IF v_last_tx_date IS NULL OR v_tx_day > v_last_tx_date THEN v_last_tx_date := v_tx_day; END IF;
                            END;
                        END LOOP;

                        UPDATE credit_cards SET
                            first_transaction_date = v_first_tx_date,
                            last_transaction_date = v_last_tx_date,
                            total_transaction_volume = v_tx_count,
                            total_transaction_amount = v_total_amt,
                            estimated_revenue = ROUND(v_total_amt * 0.0175, 2),
                            status_updated_at = v_last_tx_date::TIMESTAMPTZ
                        WHERE id = v_card_id;
                    END IF;

                    UPDATE customers SET
                        total_active_cards = total_active_cards + CASE WHEN v_act_dt IS NOT NULL THEN 1 ELSE 0 END,
                        lifecycle_stage = CASE
                            WHEN v_card_status IN ('FIRST_TRANSACTION','ACTIVE_TRANSACTING') THEN 'ACTIVE_TRANSACTING'
                            WHEN v_card_status = 'ACTIVATED' AND customers.lifecycle_stage <> 'ACTIVE_TRANSACTING' THEN 'ACTIVATED'
                            WHEN customers.lifecycle_stage NOT IN ('ACTIVE_TRANSACTING','ACTIVATED') THEN 'CARD_ISSUANCE'
                            ELSE customers.lifecycle_stage
                        END
                    WHERE id = v_cust_id;
                END;
            END IF;
        END IF;
    END LOOP;

    -- 4. Seed Daily Incoming Applications (Real-time Area -> Region replacement for WhatsApp)
    FOR i IN 1..36 LOOP
        v_inc_seq := v_inc_seq + 1;
        v_area_idx := ((i - 1) % 8) + 1;
        v_area_id := v_areas[v_area_idx];
        SELECT array_agg(id ORDER BY code) INTO v_branch_ids FROM branches WHERE area_id = v_area_id;
        v_branch_id := v_branch_ids[((i - 1) % array_length(v_branch_ids, 1)) + 1];
        SELECT id, full_name INTO v_area_admin_id, v_pic_name
        FROM users WHERE area_id = v_area_id AND deleted_at IS NULL ORDER BY created_at LIMIT 1;

        v_stream_idx := ((i + v_area_idx) % 6) + 1;
        v_stream_id := v_streams[v_stream_idx];
        v_channel := v_fu_channels[((i * 2 + v_area_idx) % 5) + 1];
        v_prod_idx := (i % 5) + 1;

        DECLARE
            v_inc_date DATE := CASE
                WHEN i <= 14 THEN DATE '2026-12-14' -- Today's real-time incoming!
                WHEN i <= 26 THEN DATE '2026-12-13' -- Yesterday (H+1 HO report announced today)
                ELSE DATE '2026-12-11'
            END;
            v_inc_status TEXT := CASE
                WHEN i <= 10 THEN 'ON_PROCESS'
                WHEN i <= 14 THEN 'SUBMITTED_TO_PEGA'
                WHEN i <= 28 THEN 'APPROVED_HO'
                ELSE 'REJECTED_HO'
            END;
            v_ho_dt DATE := CASE WHEN i > 14 THEN v_inc_date + 1 ELSE NULL END;
        BEGIN
            INSERT INTO daily_incomings (
                incoming_code, incoming_date, reporting_period, region_id, area_id, branch_id,
                stream_id, cif, customer_name, loan_id, channel, card_product_id, credit_card_type,
                proposed_limit, approved_limit, incoming_status, ho_report_date, approval_date,
                submitted_by, pic_name, notes
            ) VALUES (
                'INC-' || REPLACE(v_inc_date::TEXT, '-', '') || '-' || LPAD(v_inc_seq::TEXT, 4, '0'),
                v_inc_date,
                '2026-12',
                v_reg_id,
                v_area_id,
                v_branch_id,
                v_stream_id,
                'CIF' || LPAD((7009000 + i)::TEXT, 10, '0'),
                v_first_names[((i * 3) % array_length(v_first_names, 1)) + 1] || ' ' ||
                v_last_names[((i * 5) % array_length(v_last_names, 1)) + 1],
                'PEGA-' || v_area_codes[v_area_idx] || '-202612-' || LPAD((800 + i)::TEXT, 5, '0'),
                v_channel,
                v_products[v_prod_idx],
                v_product_names[v_prod_idx],
                v_product_limits[v_prod_idx],
                CASE WHEN v_inc_status = 'APPROVED_HO' THEN v_product_limits[v_prod_idx] ELSE NULL END,
                v_inc_status,
                v_ho_dt,
                CASE WHEN v_inc_status = 'APPROVED_HO' THEN v_ho_dt ELSE NULL END,
                v_area_admin_id,
                v_pic_name,
                CASE
                    WHEN v_inc_status IN ('ON_PROCESS','SUBMITTED_TO_PEGA') THEN 'Real-time submission to LOS PEGA; awaiting H+1 Kantor Pusat report'
                    WHEN v_inc_status = 'APPROVED_HO' THEN 'Reconciled with Kantor Pusat H+1 Approval Report'
                    ELSE 'Declined on Kantor Pusat H+1 Report'
                END
            );
        END;
    END LOOP;

    -- 5. Sample Import Batch + Errors
    INSERT INTO import_batches (
        batch_code, import_type, file_name, file_format, uploaded_by, area_id,
        total_rows, new_count, updated_count, duplicate_count, invalid_count, rejected_count,
        status, column_mapping, created_at, completed_at
    ) VALUES (
        'IMP-202612-001', 'LEADS', 'Region7_Payroll_Wealth_Leads_Dec2026.xlsx', 'XLSX', v_super_id, NULL,
        58, 52, 2, 3, 1, 4, 'PARTIAL',
        '{"cif":"CIF_NASABAH","full_name":"NAMA_LENGKAP","stream_code":"ACQ_STREAM","area_code":"KODE_AREA","proposed_limit":"LIMIT_USULAN"}'::jsonb,
        TIMESTAMPTZ '2026-12-05 09:15:00+07', TIMESTAMPTZ '2026-12-05 09:15:12+07'
    ) RETURNING id INTO v_batch_id;

    INSERT INTO import_batch_errors (batch_id, row_number, error_type, raw_identifier, error_message, raw_payload) VALUES
        (v_batch_id, 14, 'DUPLICATE',  'CIF0007000112', 'Lead for CIF and Acquisition Stream already open in period 2026-12.', '{"cif":"CIF0007000112"}'::jsonb),
        (v_batch_id, 53, 'VALIDATION', 'CIF-BAD-99',    'Invalid phone format and missing area_code mapping.', '{"cif":"CIF-BAD-99"}'::jsonb);

    -- 6. Notifications & Audit Log
    INSERT INTO notifications (area_id, severity, category, title, message, action_url)
    SELECT a.id, 'HIGH', 'BI_ALERT',
           'Overdue Leads Detected — ' || a.name,
           'Leads exceeding 7-day follow-up SLA require immediate RM outreach.',
           '/follow-ups?priority=HIGH'
    FROM areas a WHERE a.code IN ('139', '138', '180');

    INSERT INTO audit_logs (actor_user_id, actor_username, actor_role, action, entity_type, entity_id, status, metadata)
    VALUES (
        v_super_id, 'rbm.region7', 'SUPER_ADMIN', 'SYSTEM_SEED_COMPLETED', 'SYSTEM', 'REG-07', 'SUCCESS',
        jsonb_build_object('leads_seeded', v_lead_seq, 'applications_seeded', v_app_seq, 'cards_seeded', v_card_seq, 'incomings_seeded', v_inc_seq)
    );
END $$;
