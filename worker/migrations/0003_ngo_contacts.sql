-- Migration 0003: NGO contact & donation outreach log scoped to authorized businesses

CREATE TABLE IF NOT EXISTS ngo_contact_logs (
  contact_id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  business_id TEXT NOT NULL,
  created_by_user_id TEXT NOT NULL,
  handover_id TEXT,
  ngo_id TEXT NOT NULL,
  ngo_name TEXT NOT NULL,
  ngo_source TEXT NOT NULL DEFAULT '',
  contact_channel TEXT NOT NULL,
  food_category TEXT NOT NULL DEFAULT '',
  quantity_kg REAL,
  pickup_location TEXT NOT NULL DEFAULT '',
  message_text TEXT NOT NULL DEFAULT '',
  consent_confirmed INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_ngo_contact_logs_business
  ON ngo_contact_logs (business_id, created_at DESC);
