-- Verdant Cloudflare D1 Schema (Operational Inventory Logs, SVR Predictions & Donation Handovers)

CREATE TABLE IF NOT EXISTS inventory_logs (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  business_type TEXT NOT NULL,
  food_category TEXT NOT NULL,
  purchase_quantity REAL NOT NULL,
  daily_demand REAL,
  waste_quantity REAL NOT NULL,
  shelf_life_days INTEGER,
  storage_temperature REAL,
  promotion TEXT NOT NULL DEFAULT 'No',
  weather TEXT NOT NULL DEFAULT 'Sunny',
  waste_level TEXT NOT NULL,
  waste_reason TEXT NOT NULL DEFAULT 'Overproduction',
  donation_made TEXT NOT NULL DEFAULT 'No',
  notes TEXT NOT NULL DEFAULT '',
  prediction_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_inventory_logs_date
  ON inventory_logs (date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inventory_logs_filters
  ON inventory_logs (business_type, food_category, waste_level, donation_made);

CREATE TABLE IF NOT EXISTS predictions (
  prediction_id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  prediction_date TEXT NOT NULL,
  weekday_name TEXT NOT NULL,
  business_type TEXT NOT NULL,
  food_category TEXT NOT NULL,
  purchase_quantity REAL NOT NULL,
  daily_demand REAL NOT NULL,
  shelf_life_days INTEGER NOT NULL,
  storage_temperature REAL NOT NULL,
  promotion TEXT NOT NULL,
  weather TEXT NOT NULL,
  predicted_waste_kg REAL NOT NULL,
  raw_prediction_kg REAL NOT NULL,
  waste_percentage REAL NOT NULL,
  waste_level TEXT NOT NULL,
  peer_avg_waste_kg REAL NOT NULL,
  peer_sample_count INTEGER NOT NULL,
  cyclical_features_json TEXT NOT NULL,
  recommendations_json TEXT NOT NULL,
  donation_advisory_json TEXT NOT NULL,
  logged_inventory_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_predictions_created
  ON predictions (created_at DESC);

CREATE TABLE IF NOT EXISTS donation_handovers (
  handover_id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  prediction_id TEXT,
  inventory_id TEXT,
  business_type TEXT NOT NULL,
  food_category TEXT NOT NULL,
  predicted_waste_kg REAL NOT NULL,
  estimated_recoverable_kg REAL NOT NULL,
  estimated_meal_range TEXT NOT NULL,
  purchase_quantity REAL NOT NULL,
  daily_demand REAL NOT NULL,
  shelf_life_days INTEGER NOT NULL,
  storage_temperature REAL NOT NULL,
  readiness_tier TEXT NOT NULL,
  eligible_for_review INTEGER NOT NULL,
  in_safe_temp_band INTEGER NOT NULL,
  suggested_channel TEXT NOT NULL,
  responsible_person TEXT NOT NULL DEFAULT '',
  recipient_org TEXT NOT NULL DEFAULT '',
  handover_notes TEXT NOT NULL DEFAULT '',
  checklist_json TEXT NOT NULL,
  verified_count INTEGER NOT NULL DEFAULT 0,
  total_steps INTEGER NOT NULL DEFAULT 4,
  status TEXT NOT NULL DEFAULT 'pending'
);

CREATE INDEX IF NOT EXISTS idx_donation_handovers_created
  ON donation_handovers (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_donation_handovers_status
  ON donation_handovers (status, updated_at DESC);
