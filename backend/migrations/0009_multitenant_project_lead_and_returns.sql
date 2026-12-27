-- Migration 0009: Multi-Tenant Company Fields, Project Lead Indexes, Task/Issue Material Returns & RealX Imports
PRAGMA foreign_keys = ON;

-- 1. Multi-tenant SaaS company metadata (Orbit product -> Client Organization tenants)
ALTER TABLE companies ADD COLUMN slug TEXT;
ALTER TABLE companies ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE companies ADD COLUMN plan_tier TEXT NOT NULL DEFAULT 'growth';
ALTER TABLE companies ADD COLUMN active_roles_json TEXT;

UPDATE companies
SET slug = 'hallmark-residences',
    status = 'active',
    plan_tier = 'enterprise',
    active_roles_json = '["executive","project_lead","project_manager","qc","safety","site_engineer","stores"]'
WHERE id = 'c-hallmark';

CREATE UNIQUE INDEX IF NOT EXISTS idx_companies_slug ON companies(slug) WHERE slug IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_company_active ON users(company_id, is_active) WHERE deleted_at IS NULL;

-- 2. Upgrade material_returns so site engineers & store keepers can trace extra materials returned from tasks/issues/units
ALTER TABLE material_returns ADD COLUMN linked_task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL;
ALTER TABLE material_returns ADD COLUMN linked_issue_id TEXT REFERENCES issues(id) ON DELETE SET NULL;
ALTER TABLE material_returns ADD COLUMN reason TEXT NOT NULL DEFAULT '';
ALTER TABLE material_returns ADD COLUMN condition_note TEXT;

CREATE INDEX IF NOT EXISTS idx_material_returns_project_status
  ON material_returns(project_id, status, at DESC) WHERE deleted_at IS NULL;

-- 3. Index report_snapshots (created in 0002) & add realx_imports audit table
CREATE INDEX IF NOT EXISTS idx_report_snapshots_project
  ON report_snapshots(project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS realx_imports (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  by_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  file_name TEXT NOT NULL,
  row_count INTEGER NOT NULL DEFAULT 0,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
