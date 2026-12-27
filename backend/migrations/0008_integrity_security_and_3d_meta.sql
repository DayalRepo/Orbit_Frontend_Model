PRAGMA foreign_keys = ON;

-- 1. Remove redundant duplicate indexes created in 0007
DROP INDEX IF EXISTS idx_store_requests_project_status;
DROP INDEX IF EXISTS idx_purchase_orders_project_status;

-- 2. Add production metadata columns for avatars, NCR-Issue traceability, Pass-BOQ linkage, and 3D climate
ALTER TABLE users ADD COLUMN avatar_url TEXT;
ALTER TABLE ncrs ADD COLUMN linked_issue_id TEXT;
ALTER TABLE material_passes ADD COLUMN boq_item_ids_json TEXT;
ALTER TABLE projects ADD COLUMN site_climate_json TEXT;

-- 3. Additional composite indexes for low-latency project-scoped queries & delta sync
CREATE INDEX IF NOT EXISTS idx_units_project_updated ON units(project_id, updated_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_unit_stages_unit_stage ON unit_stages(unit_id, stage_id);
CREATE INDEX IF NOT EXISTS idx_rfis_project_status ON rfis(project_id, status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_dprs_project_date ON daily_reports(project_id, report_date DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_comments_entity ON comments(entity_kind, entity_id, created_at ASC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_reconciliations_project ON reconciliations(project_id, prepared_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, created_at DESC) WHERE is_read = 0;

-- 4. Auto-maintained updated_at triggers for mutable domain tables
CREATE TRIGGER IF NOT EXISTS trg_projects_updated_at AFTER UPDATE ON projects
BEGIN
  UPDATE projects SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_units_updated_at AFTER UPDATE ON units
BEGIN
  UPDATE units SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_rfis_updated_at AFTER UPDATE ON rfis
BEGIN
  UPDATE rfis SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_approvals_updated_at AFTER UPDATE ON approvals
BEGIN
  UPDATE approvals SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_daily_reports_updated_at AFTER UPDATE ON daily_reports
BEGIN
  UPDATE daily_reports SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_purchase_orders_updated_at AFTER UPDATE ON purchase_orders
BEGIN
  UPDATE purchase_orders SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_attachments_updated_at AFTER UPDATE ON attachments
BEGIN
  UPDATE attachments SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_conversations_updated_at AFTER UPDATE ON conversations
BEGIN
  UPDATE conversations SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_store_requests_updated_at AFTER UPDATE ON store_requests
BEGIN
  UPDATE store_requests SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_indents_updated_at AFTER UPDATE ON indents
BEGIN
  UPDATE indents SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_deliveries_updated_at AFTER UPDATE ON deliveries
BEGIN
  UPDATE deliveries SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = NEW.id;
END;
