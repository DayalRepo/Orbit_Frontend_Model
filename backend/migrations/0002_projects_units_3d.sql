-- Migration 0002: Projects, Zones, Work Packages, Milestones, Stage Defs, Units (Villas & Floors), 3D Meta, Week Plans & Headcounts
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  location TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  project_type TEXT NOT NULL,
  floors INTEGER NOT NULL DEFAULT 1 CHECK (floors >= 0),
  form TEXT NOT NULL CHECK (form IN ('tower', 'midrise', 'villa')),
  stage TEXT NOT NULL DEFAULT 'Active',
  status TEXT NOT NULL DEFAULT 'on_track' CHECK (status IN ('on_track', 'at_risk', 'delayed')),
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  pm_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  site_manager_ids_json TEXT NOT NULL DEFAULT '[]',
  org_ids_json TEXT NOT NULL DEFAULT '[]',
  towers_json TEXT NOT NULL DEFAULT '[]',
  units_summary TEXT NOT NULL DEFAULT '',
  plan_start TEXT NOT NULL,
  plan_planned_finish TEXT NOT NULL,
  plan_likely_finish TEXT NOT NULL,
  money_budget INTEGER NOT NULL DEFAULT 0 CHECK (money_budget >= 0),
  money_spent INTEGER NOT NULL DEFAULT 0 CHECK (money_spent >= 0),
  money_committed INTEGER NOT NULL DEFAULT 0 CHECK (money_committed >= 0),
  money_likely_cost INTEGER NOT NULL DEFAULT 0 CHECK (money_likely_cost >= 0),
  money_bills_waiting INTEGER NOT NULL DEFAULT 0 CHECK (money_bills_waiting >= 0),
  homes_total INTEGER NOT NULL DEFAULT 0 CHECK (homes_total >= 0),
  homes_sold INTEGER NOT NULL DEFAULT 0 CHECK (homes_sold >= 0),
  safe_days INTEGER NOT NULL DEFAULT 0 CHECK (safe_days >= 0),
  photo_key TEXT,
  dpr_requested_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS zones (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('road', 'tower')),
  tower_id TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  layout_meta_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS work_packages (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  manager_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  contractor_id TEXT REFERENCES organizations(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('on_track', 'at_risk', 'blocked', 'delayed', 'not_started')),
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  due_date TEXT NOT NULL,
  tower_ids_json TEXT NOT NULL DEFAULT '[]',
  workforce INTEGER NOT NULL DEFAULT 0 CHECK (workforce >= 0),
  next_activity TEXT NOT NULL DEFAULT '',
  forecast_slip_days INTEGER,
  slip_source_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS milestones (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  work_package_id TEXT REFERENCES work_packages(id) ON DELETE SET NULL,
  tower_id TEXT,
  name TEXT NOT NULL,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('upcoming', 'delayed', 'done')),
  delay_days INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS stage_defs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  stage_order INTEGER NOT NULL,
  name TEXT NOT NULL,
  short_code TEXT NOT NULL,
  stage_group TEXT NOT NULL CHECK (stage_group IN ('Foundation', 'Structure', 'Walls and services', 'Finishes')),
  by_party TEXT NOT NULL CHECK (by_party IN ('contractor', 'survey')),
  check_before INTEGER NOT NULL DEFAULT 0 CHECK (check_before IN (0, 1)),
  checklist_json TEXT NOT NULL DEFAULT '[]',
  before_checklist_json TEXT,
  contractor_id TEXT REFERENCES organizations(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS units (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  zone_id TEXT NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  typology TEXT NOT NULL,
  engineer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  done_through INTEGER NOT NULL DEFAULT 0 CHECK (done_through >= 0),
  floor_num INTEGER,
  change_note TEXT,
  description TEXT NOT NULL DEFAULT '',
  model_meta_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS unit_stages (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  unit_id TEXT NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  stage_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('waiting', 'survey', 'check_before', 'in_progress', 'qc', 'rework', 'approved')),
  waiting_for TEXT,
  started_at TEXT,
  approved_at TEXT,
  photos_json TEXT NOT NULL DEFAULT '[]',
  inspection_ids_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS week_plans (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  engineer_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  week_of TEXT NOT NULL,
  posted_at TEXT NOT NULL,
  lines_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS headcounts (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  engineer_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  count_date TEXT NOT NULL,
  contractors_json TEXT NOT NULL DEFAULT '[]',
  note TEXT,
  logged_at TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS report_snapshots (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  by_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  metrics_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
