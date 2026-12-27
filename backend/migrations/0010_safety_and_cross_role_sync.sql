-- Migration 0010: Safety Inspections / PTW / Toolbox Talks & Cross-Role Sync Indexes
-- Purely additive and idempotent for Cloudflare D1 & local Docker SQLite.

CREATE TABLE IF NOT EXISTS safety_inspections (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  unit_id TEXT REFERENCES units(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('inspection', 'ptw', 'toolbox_talk', 'hazard_audit')),
  title TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'active', 'action_required', 'closed', 'revoked')),
  severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  permit_type TEXT,
  permit_valid_until TEXT,
  attendees_count INTEGER NOT NULL DEFAULT 0,
  checklist_json TEXT NOT NULL DEFAULT '[]',
  notes TEXT NOT NULL DEFAULT '',
  photos_json TEXT NOT NULL DEFAULT '[]',
  conducted_by_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  assigned_to_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  linked_issue_id TEXT REFERENCES issues(id) ON DELETE SET NULL,
  linked_ncr_id TEXT REFERENCES ncrs(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_safety_project_status ON safety_inspections(project_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inspections_project_inspector ON inspections(project_id, inspector_id, status);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_week_plans_project_eng ON week_plans(project_id, engineer_id, week_of);
CREATE INDEX IF NOT EXISTS idx_material_returns_project_status ON material_returns(project_id, status, at DESC);
