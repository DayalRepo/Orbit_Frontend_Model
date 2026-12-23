-- Migration 0006: Composite Performance Indexes & Automatic Timestamp Triggers
PRAGMA foreign_keys = ON;

-- Auth & Organization lookups
CREATE INDEX IF NOT EXISTS idx_users_phone_active ON users(phone_e164, is_active) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_users_role_active ON users(role, is_active) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_otp_phone_created ON otp_challenges(phone_e164, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_user_active ON sessions(user_id, revoked_at);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_kind, entity_id, created_at DESC);

-- Projects, Units & Inspections
CREATE INDEX IF NOT EXISTS idx_units_project_zone ON units(project_id, zone_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_units_engineer ON units(engineer_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_unit_stages_project_status ON unit_stages(project_id, status);
CREATE INDEX IF NOT EXISTS idx_inspections_project_status ON inspections(project_id, status) WHERE deleted_at IS NULL;

-- Tasks, Issues, Delay Issues, NCRs & RFIs
CREATE INDEX IF NOT EXISTS idx_tasks_project_status ON tasks(project_id, status, due_date) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON tasks(assignee_id, status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_issues_project_status ON issues(project_id, status, is_delay_issue) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_ncrs_project_status ON ncrs(project_id, status, severity) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_ncrs_unit ON ncrs(unit_id, status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_rfis_project_status ON rfis(project_id, status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_approvals_approver_status ON approvals(approver_id, status) WHERE deleted_at IS NULL;

-- Stores, Material/Need Passes, Procurement & Invoices
CREATE INDEX IF NOT EXISTS idx_passes_project_status ON material_passes(project_id, status, pass_type) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_passes_delay_issue ON material_passes(linked_delay_issue_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_store_req_project_status ON store_requests(project_id, status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_po_project_status ON purchase_orders(project_id, status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_invoices_project_status ON invoices(project_id, status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_invoices_org ON invoices(org_id, status) WHERE deleted_at IS NULL;

-- Attachments, Chat & Notifications
CREATE INDEX IF NOT EXISTS idx_attachments_entity ON attachments(entity_kind, entity_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_attachments_project_type ON attachments(project_id, media_type) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_messages_conv_created ON messages(conversation_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_comments_entity ON comments(entity_kind, entity_id, created_at DESC) WHERE deleted_at IS NULL;

-- Automatic updated_at triggers for key mutable tables
CREATE TRIGGER IF NOT EXISTS trg_users_updated_at AFTER UPDATE ON users
WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE users SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id; END;

CREATE TRIGGER IF NOT EXISTS trg_tasks_updated_at AFTER UPDATE ON tasks
WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE tasks SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id; END;

CREATE TRIGGER IF NOT EXISTS trg_issues_updated_at AFTER UPDATE ON issues
WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE issues SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id; END;

CREATE TRIGGER IF NOT EXISTS trg_ncrs_updated_at AFTER UPDATE ON ncrs
WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE ncrs SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id; END;

CREATE TRIGGER IF NOT EXISTS trg_passes_updated_at AFTER UPDATE ON material_passes
WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE material_passes SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id; END;

CREATE TRIGGER IF NOT EXISTS trg_invoices_updated_at AFTER UPDATE ON invoices
WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE invoices SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id; END;
