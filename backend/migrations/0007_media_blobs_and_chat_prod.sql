-- Migration 0007: D1 Media Blob Fallback (when R2 bucket is pending dashboard activation) & Production Query Indexes
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS media_blobs (
  r2_key TEXT PRIMARY KEY,
  content_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  size_bytes INTEGER NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
  data_base64 TEXT NOT NULL,
  etag TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_messages_conv_created
  ON messages(conversation_id, created_at) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_conv_members_user
  ON conversation_members(user_id, conversation_id);

CREATE INDEX IF NOT EXISTS idx_units_project_zone
  ON units(project_id, zone_id) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_unit_stages_unit
  ON unit_stages(unit_id, stage_id);

CREATE INDEX IF NOT EXISTS idx_inspections_project_status
  ON inspections(project_id, status) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_boq_items_project
  ON boq_items(project_id, item_group) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_store_requests_project_status
  ON store_requests(project_id, status) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_purchase_orders_project_status
  ON purchase_orders(project_id, status) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_attachments_entity
  ON attachments(entity_kind, entity_id) WHERE deleted_at IS NULL;
