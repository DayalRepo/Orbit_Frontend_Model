-- Migration 0004: Warehouse/Stores, BOQ, Material/Need/Gate Passes, Procurement, POs, GRNs, Reconciliations & Invoices (RA Bills)
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS boq_items (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  item_group TEXT NOT NULL,
  unit TEXT NOT NULL,
  boq_qty REAL NOT NULL DEFAULT 0 CHECK (boq_qty >= 0),
  rate REAL NOT NULL DEFAULT 0 CHECK (rate >= 0),
  per_unit_json TEXT,
  stage_ids_json TEXT,
  carried_json TEXT NOT NULL DEFAULT '{"ordered":0,"received":0,"issued":0}',
  wastage_pct REAL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS material_stock (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  tower_id TEXT,
  work_package_id TEXT REFERENCES work_packages(id) ON DELETE SET NULL,
  material TEXT NOT NULL,
  spec TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL,
  on_hand REAL NOT NULL DEFAULT 0 CHECK (on_hand >= 0),
  daily_burn REAL NOT NULL DEFAULT 0 CHECK (daily_burn >= 0),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS store_requests (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES boq_items(id) ON DELETE RESTRICT,
  qty REAL NOT NULL CHECK (qty > 0),
  unit_id TEXT REFERENCES units(id) ON DELETE SET NULL,
  stage_id TEXT,
  zone_id TEXT REFERENCES zones(id) ON DELETE SET NULL,
  requested_by_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  requested_at TEXT NOT NULL,
  needed_by TEXT NOT NULL,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'part_issued', 'issued', 'rejected', 'cancelled')),
  issued_qty REAL NOT NULL DEFAULT 0 CHECK (issued_qty >= 0),
  reject_note TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT
);

-- First-class Material / Need / Gate Passes with full edit, void & stock rollback support
CREATE TABLE IF NOT EXISTS material_passes (
  id TEXT PRIMARY KEY,
  pass_code TEXT NOT NULL UNIQUE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  unit_id TEXT REFERENCES units(id) ON DELETE SET NULL,
  zone_id TEXT REFERENCES zones(id) ON DELETE SET NULL,
  pass_type TEXT NOT NULL CHECK (pass_type IN ('need_pass', 'material_issue', 'gate_out', 'gate_in', 'transfer', 'return')),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  urgency TEXT NOT NULL DEFAULT 'normal' CHECK (urgency IN ('normal', 'urgent', 'critical')),
  status TEXT NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('draft', 'pending_approval', 'approved', 'issued', 'gate_verified', 'completed', 'void')),
  linked_delay_issue_id TEXT REFERENCES issues(id) ON DELETE SET NULL,
  linked_store_request_id TEXT REFERENCES store_requests(id) ON DELETE SET NULL,
  items_json TEXT NOT NULL DEFAULT '[]',
  requested_by_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  approved_by_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  issued_by_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  needed_by TEXT NOT NULL,
  taken_by_name TEXT NOT NULL DEFAULT '',
  taken_by_phone TEXT,
  vehicle_number TEXT,
  security_gate_note TEXT,
  void_reason TEXT,
  issued_at TEXT,
  gate_verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS issue_notes (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  request_id TEXT REFERENCES store_requests(id) ON DELETE SET NULL,
  pass_id TEXT REFERENCES material_passes(id) ON DELETE SET NULL,
  item_id TEXT NOT NULL REFERENCES boq_items(id) ON DELETE RESTRICT,
  qty REAL NOT NULL CHECK (qty > 0),
  unit_id TEXT REFERENCES units(id) ON DELETE SET NULL,
  stage_id TEXT,
  contractor_id TEXT REFERENCES organizations(id) ON DELETE SET NULL,
  engineer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  issued_by_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  taken_by TEXT NOT NULL,
  at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS material_uses (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES boq_items(id) ON DELETE RESTRICT,
  unit_id TEXT NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  stage_id TEXT,
  engineer_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  used_qty REAL NOT NULL DEFAULT 0 CHECK (used_qty >= 0),
  rework_qty REAL NOT NULL DEFAULT 0 CHECK (rework_qty >= 0),
  wasted_qty REAL NOT NULL DEFAULT 0 CHECK (wasted_qty >= 0),
  returned_qty REAL NOT NULL DEFAULT 0 CHECK (returned_qty >= 0),
  moved_qty REAL NOT NULL DEFAULT 0 CHECK (moved_qty >= 0),
  moved_to_unit_id TEXT REFERENCES units(id) ON DELETE SET NULL,
  rework_inspection_id TEXT REFERENCES inspections(id) ON DELETE SET NULL,
  return_id TEXT,
  note TEXT,
  at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS material_returns (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES boq_items(id) ON DELETE RESTRICT,
  unit_id TEXT REFERENCES units(id) ON DELETE SET NULL,
  engineer_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  qty REAL NOT NULL CHECK (qty > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'received', 'cancelled')),
  received_qty REAL,
  received_by_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  received_at TEXT,
  at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS indents (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES boq_items(id) ON DELETE RESTRICT,
  qty REAL NOT NULL CHECK (qty > 0),
  raised_by_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  raised_at TEXT NOT NULL,
  needed_by TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ordered', 'rejected', 'cancelled')),
  po_id TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS material_requests (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  tower_id TEXT,
  work_package_id TEXT REFERENCES work_packages(id) ON DELETE SET NULL,
  material TEXT NOT NULL,
  spec TEXT NOT NULL DEFAULT '',
  qty REAL NOT NULL CHECK (qty > 0),
  unit TEXT NOT NULL,
  required_by TEXT NOT NULL,
  urgency TEXT NOT NULL DEFAULT 'normal' CHECK (urgency IN ('normal', 'urgent', 'critical')),
  reason TEXT NOT NULL DEFAULT '',
  stage TEXT NOT NULL DEFAULT 'pm_review' CHECK (stage IN (
    'pm_review', 'procurement', 'vendor_confirmed', 'po_created',
    'delivery', 'fulfilled', 'changes_requested', 'rejected'
  )),
  created_by_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  procurement_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  vendor_id TEXT REFERENCES organizations(id) ON DELETE SET NULL,
  expected_delivery TEXT,
  po_ids_json TEXT NOT NULL DEFAULT '[]',
  delivery_ids_json TEXT NOT NULL DEFAULT '[]',
  received_qty REAL NOT NULL DEFAULT 0 CHECK (received_qty >= 0),
  stage_times_json TEXT NOT NULL DEFAULT '{}',
  related_json TEXT NOT NULL DEFAULT '[]',
  source_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  po_scope TEXT NOT NULL DEFAULT 'project' CHECK (po_scope IN ('project', 'store')),
  vendor_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  tower_id TEXT,
  description TEXT NOT NULL DEFAULT '',
  lines_json TEXT NOT NULL DEFAULT '[]',
  total_inr INTEGER NOT NULL DEFAULT 0 CHECK (total_inr >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'changes_requested', 'part_received', 'received', 'cancelled')),
  delivery_date TEXT NOT NULL,
  mr_ids_json TEXT NOT NULL DEFAULT '[]',
  indent_ids_json TEXT NOT NULL DEFAULT '[]',
  delivery_ids_json TEXT NOT NULL DEFAULT '[]',
  approval_id TEXT,
  created_by_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  decided_by_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  decided_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS deliveries (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  tower_id TEXT,
  po_id TEXT REFERENCES purchase_orders(id) ON DELETE SET NULL,
  mr_id TEXT REFERENCES material_requests(id) ON DELETE SET NULL,
  vendor_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  material TEXT NOT NULL,
  qty REAL NOT NULL CHECK (qty > 0),
  unit TEXT NOT NULL,
  received_qty REAL NOT NULL DEFAULT 0 CHECK (received_qty >= 0),
  expected_date TEXT NOT NULL,
  original_expected TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('expected', 'delayed', 'received', 'partial', 'discrepancy')),
  note TEXT,
  logged_by_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  logged_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS goods_receipts (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  po_id TEXT NOT NULL REFERENCES purchase_orders(id) ON DELETE RESTRICT,
  lines_json TEXT NOT NULL DEFAULT '[]',
  challan TEXT NOT NULL,
  vehicle TEXT,
  note TEXT,
  received_by_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS reconciliations (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  contractor_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  as_of TEXT NOT NULL,
  prepared_by_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  prepared_at TEXT NOT NULL,
  lines_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'shared', 'agreed', 'disputed', 'to_billing')),
  note TEXT,
  history_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT
);

-- First-class Invoices & Contractor RA Bills (finance role gated)
CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  invoice_code TEXT NOT NULL UNIQUE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  po_id TEXT REFERENCES purchase_orders(id) ON DELETE SET NULL,
  reconciliation_id TEXT REFERENCES reconciliations(id) ON DELETE SET NULL,
  invoice_type TEXT NOT NULL DEFAULT 'ra_bill' CHECK (invoice_type IN ('ra_bill', 'vendor_invoice', 'advance', 'retention_release')),
  invoice_number TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  invoice_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  line_items_json TEXT NOT NULL DEFAULT '[]',
  subtotal_inr INTEGER NOT NULL DEFAULT 0 CHECK (subtotal_inr >= 0),
  gst_inr INTEGER NOT NULL DEFAULT 0 CHECK (gst_inr >= 0),
  retention_inr INTEGER NOT NULL DEFAULT 0 CHECK (retention_inr >= 0),
  recovery_deduction_inr INTEGER NOT NULL DEFAULT 0 CHECK (recovery_deduction_inr >= 0),
  net_payable_inr INTEGER NOT NULL DEFAULT 0 CHECK (net_payable_inr >= 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft', 'submitted', 'pm_verified', 'commercial_checked',
    'approved', 'rework_requested', 'rejected', 'paid', 'void'
  )),
  submitted_by_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  verified_by_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  approved_by_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  decision_note TEXT,
  paid_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT
);
