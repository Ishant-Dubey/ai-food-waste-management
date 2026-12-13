-- Migration 0002: Users, persistent sessions, business profiles, many-to-many business_users, and tenant ownership columns

CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_email
  ON users (email);

CREATE TABLE IF NOT EXISTS businesses (
  business_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  business_type TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  invite_code TEXT NOT NULL UNIQUE,
  created_by_user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_businesses_invite_code
  ON businesses (invite_code);

CREATE TABLE IF NOT EXISTS business_users (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  created_at TEXT NOT NULL,
  UNIQUE (business_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_business_users_user
  ON business_users (user_id, business_id);

CREATE INDEX IF NOT EXISTS idx_business_users_business
  ON business_users (business_id, user_id);

CREATE TABLE IF NOT EXISTS sessions (
  session_id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  active_business_id TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user
  ON sessions (user_id, expires_at);

ALTER TABLE inventory_logs ADD COLUMN business_id TEXT NOT NULL DEFAULT '';
ALTER TABLE inventory_logs ADD COLUMN created_by_user_id TEXT NOT NULL DEFAULT '';
ALTER TABLE inventory_logs ADD COLUMN updated_by_user_id TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_inventory_logs_business
  ON inventory_logs (business_id, date DESC, created_at DESC);

ALTER TABLE predictions ADD COLUMN business_id TEXT NOT NULL DEFAULT '';
ALTER TABLE predictions ADD COLUMN created_by_user_id TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_predictions_business
  ON predictions (business_id, created_at DESC);

ALTER TABLE donation_handovers ADD COLUMN business_id TEXT NOT NULL DEFAULT '';
ALTER TABLE donation_handovers ADD COLUMN created_by_user_id TEXT NOT NULL DEFAULT '';
ALTER TABLE donation_handovers ADD COLUMN updated_by_user_id TEXT NOT NULL DEFAULT '';
ALTER TABLE donation_handovers ADD COLUMN verified_by_user_id TEXT;
ALTER TABLE donation_handovers ADD COLUMN verified_at TEXT;
ALTER TABLE donation_handovers ADD COLUMN dispatched_at TEXT;

CREATE INDEX IF NOT EXISTS idx_donation_handovers_business
  ON donation_handovers (business_id, updated_at DESC);
