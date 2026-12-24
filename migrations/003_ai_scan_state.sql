CREATE TABLE IF NOT EXISTS ai_scan_state (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  last_requested_at TIMESTAMPTZ
);
INSERT INTO ai_scan_state (id,last_requested_at) VALUES (1,NULL) ON CONFLICT (id) DO NOTHING;