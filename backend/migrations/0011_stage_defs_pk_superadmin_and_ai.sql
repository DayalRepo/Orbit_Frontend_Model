-- Migration 0011: Composite PK on stage_defs (fixes multi-project stage overwrite crash),
-- Multi-Tenant AI Budget Controls, 3D Project Config, AI Conversation/Usage Tables & Super-Admin Seed
PRAGMA foreign_keys = OFF;

-- 1. Rebuild stage_defs with composite PRIMARY KEY (project_id, id) so projects never overwrite shared stage IDs
CREATE TABLE IF NOT EXISTS stage_defs_v2 (
  id TEXT NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  stage_order INTEGER NOT NULL,
  name TEXT NOT NULL,
  short_code TEXT NOT NULL,
  stage_group TEXT NOT NULL CHECK (stage_group IN ('Foundation', 'Structure', 'Walls and services', 'Finishes')),
  by_party TEXT NOT NULL CHECK (by_party IN ('contractor', 'survey')),
  check_before INTEGER NOT NULL DEFAULT 0 CHECK (check_before IN (0, 1)),
  checklist_json TEXT NOT NULL DEFAULT '[]',
  before_checklist_json TEXT,
  contractor_id TEXT REFERENCES organizations(id) ON DELETE SET NULL,
  PRIMARY KEY (project_id, id)
);

INSERT OR IGNORE INTO stage_defs_v2 (
  id, project_id, stage_order, name, short_code, stage_group, by_party,
  check_before, checklist_json, before_checklist_json, contractor_id
)
SELECT
  id, project_id, stage_order, name, short_code, stage_group, by_party,
  check_before, checklist_json, before_checklist_json, contractor_id
FROM stage_defs;

DROP TABLE IF EXISTS stage_defs;
ALTER TABLE stage_defs_v2 RENAME TO stage_defs;
CREATE INDEX IF NOT EXISTS idx_stage_defs_project_order ON stage_defs(project_id, stage_order ASC);

-- 2. Multi-tenant AI budget & 3D project config metadata
ALTER TABLE companies ADD COLUMN ai_monthly_budget_inr REAL NOT NULL DEFAULT 250.0;
ALTER TABLE companies ADD COLUMN ai_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE projects ADD COLUMN site_3d_config_json TEXT;

-- 3. Orbit AI Turn History (strictly isolated by company_id + user_id)
CREATE TABLE IF NOT EXISTS ai_turns (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT,
  role TEXT NOT NULL,
  prompt_text TEXT NOT NULL,
  response_json TEXT NOT NULL,
  model TEXT NOT NULL DEFAULT 'gemini-2.5-flash-lite',
  cached INTEGER NOT NULL DEFAULT 0 CHECK (cached IN (0, 1)),
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cost_inr REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_ai_turns_tenant_user
  ON ai_turns(company_id, user_id, created_at DESC);

-- 4. Orbit AI Usage & Security Audit Ledger (powers ₹900 hard budget cap + per-org/per-user metering)
CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  model TEXT NOT NULL DEFAULT 'gemini-2.5-flash-lite',
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cost_usd REAL NOT NULL DEFAULT 0,
  cost_inr REAL NOT NULL DEFAULT 0,
  cached INTEGER NOT NULL DEFAULT 0 CHECK (cached IN (0, 1)),
  blocked_reason TEXT,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_company_date
  ON ai_usage_logs(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_user_date
  ON ai_usage_logs(user_id, created_at DESC);

-- 5. Seed Orbit Platform company & Super-Admin account (+919000000000, OTP 123456)
INSERT OR IGNORE INTO companies (
  id, name, city, country_code, currency, slug, status, plan_tier, active_roles_json, ai_monthly_budget_inr, ai_enabled
) VALUES (
  'c-orbit-platform', 'Orbit Platform', 'Hyderabad', 'IN', 'INR', 'orbit-platform',
  'active', 'platform',
  '["super_admin","executive","project_lead","project_manager","qc","safety","site_engineer","stores"]',
  900.0, 1
);

INSERT OR IGNORE INTO users (
  id, company_id, org_id, name, initials, title, role, department,
  phone_e164, responsibility, is_active, is_demo_account
) VALUES (
  'u-super-admin', 'c-orbit-platform', NULL, 'Orbit Platform Admin', 'OA',
  'Super Admin · Multi-Tenant Onboarding', 'super_admin', 'Platform Operations',
  '+919000000000', 'Onboard organizations, projects, 3D configs, users, and work across Orbit', 1, 1
);

UPDATE companies
SET ai_monthly_budget_inr = 300.0, ai_enabled = 1
WHERE id = 'c-hallmark';

PRAGMA foreign_keys = ON;
