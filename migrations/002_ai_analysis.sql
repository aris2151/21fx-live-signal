CREATE TABLE IF NOT EXISTS ai_market_analysis (
  id BIGSERIAL PRIMARY KEY,
  symbol TEXT NOT NULL DEFAULT 'XAUUSD',
  analysis JSONB NOT NULL,
  model TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ai_market_analysis_created_idx ON ai_market_analysis (symbol, created_at DESC);