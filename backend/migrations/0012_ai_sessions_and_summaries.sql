-- Migration 0012: Multi-Turn Orbit AI Sessions, Sliding Context Window & Thinking Effort Tracking
-- Strictly multi-tenant isolated by (company_id, user_id).

CREATE TABLE IF NOT EXISTS ai_sessions (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT,
  title TEXT NOT NULL,
  thinking_effort TEXT NOT NULL DEFAULT 'medium' CHECK (thinking_effort IN ('low', 'medium')),
  turn_count INTEGER NOT NULL DEFAULT 0,
  last_message_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_ai_sessions_tenant_user
  ON ai_sessions(company_id, user_id, deleted_at, last_message_at DESC);

ALTER TABLE ai_turns ADD COLUMN session_id TEXT;
ALTER TABLE ai_turns ADD COLUMN thinking_effort TEXT NOT NULL DEFAULT 'medium';

CREATE INDEX IF NOT EXISTS idx_ai_turns_session
  ON ai_turns(session_id, created_at ASC);

-- Backfill any pre-existing ai_turns into one default session per (company_id, user_id)
INSERT OR IGNORE INTO ai_sessions (
  id, company_id, user_id, project_id, title, thinking_effort, turn_count, last_message_at, created_at
)
SELECT
  'aisess-legacy-' || user_id,
  company_id,
  user_id,
  MAX(project_id),
  'Previous chat',
  'medium',
  COUNT(*),
  MAX(created_at),
  MIN(created_at)
FROM ai_turns
WHERE session_id IS NULL
GROUP BY company_id, user_id;

UPDATE ai_turns
SET session_id = 'aisess-legacy-' || user_id
WHERE session_id IS NULL;
