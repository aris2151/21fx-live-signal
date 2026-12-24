ALTER TABLE market_snapshots ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'mt5';
CREATE INDEX IF NOT EXISTS market_snapshots_source_received_idx ON market_snapshots (source, received_at DESC);
