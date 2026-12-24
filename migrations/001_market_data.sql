CREATE TABLE IF NOT EXISTS market_snapshots (
  id BIGSERIAL PRIMARY KEY,
  symbol TEXT NOT NULL,
  bid NUMERIC(20,8),
  ask NUMERIC(20,8),
  spread NUMERIC(20,8),
  timeframe TEXT,
  candles JSONB NOT NULL DEFAULT '[]'::jsonb,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  broker_time TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS market_snapshots_symbol_received_idx ON market_snapshots (symbol, received_at DESC);
CREATE TABLE IF NOT EXISTS market_signals (
  id BIGSERIAL PRIMARY KEY,
  symbol TEXT NOT NULL,
  direction TEXT NOT NULL,
  entry_low NUMERIC(20,8),
  entry_high NUMERIC(20,8),
  stop_loss NUMERIC(20,8),
  take_profit_1 NUMERIC(20,8),
  take_profit_2 NUMERIC(20,8),
  take_profit_3 NUMERIC(20,8),
  timeframe TEXT,
  rationale JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS market_signals_created_idx ON market_signals (created_at DESC);