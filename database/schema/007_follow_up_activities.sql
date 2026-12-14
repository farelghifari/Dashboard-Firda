-- 007_follow_up_activities.sql
-- Historical Follow-up Activity Log per Lead & Customer

CREATE TABLE IF NOT EXISTS follow_up_activities (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id             UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    customer_id         UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    pic_user_id         UUID REFERENCES users(id) ON DELETE SET NULL,
    pic_name            VARCHAR(120),
    channel             VARCHAR(32) NOT NULL CHECK (channel IN ('VIP', 'CAKRA', 'WL_LIVIN', 'MKK', 'SIAGA', 'PHONE', 'WHATSAPP', 'VISIT', 'EMAIL', 'BRANCH_DESK')),
    outcome             VARCHAR(40) NOT NULL CHECK (
        outcome IN (
            'INTERESTED', 'CALLBACK_REQUESTED', 'NOT_INTERESTED',
            'NO_ANSWER', 'INVALID_CONTACT', 'DOCS_COLLECTED', 'SUBMITTED'
        )
    ),
    previous_status     VARCHAR(40) REFERENCES pipeline_statuses(code),
    new_status          VARCHAR(40) REFERENCES pipeline_statuses(code),
    notes               TEXT,
    next_action         VARCHAR(255),
    next_follow_up_date DATE,
    followed_up_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_followups_lead_id ON follow_up_activities(lead_id, followed_up_at DESC);
CREATE INDEX IF NOT EXISTS idx_followups_customer_id ON follow_up_activities(customer_id, followed_up_at DESC);
CREATE INDEX IF NOT EXISTS idx_followups_pic ON follow_up_activities(pic_user_id, followed_up_at DESC);
