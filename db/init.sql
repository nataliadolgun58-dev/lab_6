CREATE TABLE IF NOT EXISTS links (
    code VARCHAR(32) PRIMARY KEY,
    original_url TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    clicks BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT valid_code
        CHECK (code ~ '^[A-Za-z0-9_-]{3,32}$'),

    CONSTRAINT non_negative_clicks
        CHECK (clicks >= 0)
);

CREATE INDEX IF NOT EXISTS idx_links_created_at
ON links(created_at DESC);