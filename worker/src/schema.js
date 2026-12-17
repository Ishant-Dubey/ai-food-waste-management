const CREATE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    user_id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    google_sub TEXT,
    avatar_url TEXT NOT NULL DEFAULT '',
    auth_provider TEXT NOT NULL DEFAULT 'password',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_users_email ON users (email)`,
  `CREATE TABLE IF NOT EXISTS oauth_states (
    state_hash TEXT PRIMARY KEY,
    code_verifier TEXT NOT NULL,
    nonce TEXT NOT NULL,
    frontend_origin TEXT NOT NULL,
    redirect_path TEXT NOT NULL DEFAULT '/dashboard',
    auth_mode TEXT NOT NULL DEFAULT 'login',
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_oauth_states_expires ON oauth_states (expires_at)`,
  `CREATE TABLE IF NOT EXISTS oauth_tickets (
    ticket_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    is_new_user INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_oauth_tickets_expires ON oauth_tickets (expires_at)`,
  `CREATE TABLE IF NOT EXISTS businesses (
    business_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    business_type TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT '',
    invite_code TEXT NOT NULL UNIQUE,
    created_by_user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_businesses_invite_code ON businesses (invite_code)`,
  `CREATE TABLE IF NOT EXISTS business_users (
    id TEXT PRIMARY KEY,
    business_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    created_at TEXT NOT NULL,
    UNIQUE (business_id, user_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_business_users_user ON business_users (user_id, business_id)`,
  `CREATE INDEX IF NOT EXISTS idx_business_users_business ON business_users (business_id, user_id)`,
  `CREATE TABLE IF NOT EXISTS sessions (
    session_id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL,
    active_business_id TEXT,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id, expires_at)`,
  `CREATE TABLE IF NOT EXISTS inventory_logs (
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
    business_id TEXT NOT NULL DEFAULT '',
    created_by_user_id TEXT NOT NULL DEFAULT '',
    updated_by_user_id TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_inventory_logs_date ON inventory_logs (date DESC, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_inventory_logs_filters ON inventory_logs (business_type, food_category, waste_level, donation_made)`,
  `CREATE TABLE IF NOT EXISTS predictions (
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
    logged_inventory_id TEXT,
    business_id TEXT NOT NULL DEFAULT '',
    created_by_user_id TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS idx_predictions_created ON predictions (created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS donation_handovers (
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
    status TEXT NOT NULL DEFAULT 'pending',
    business_id TEXT NOT NULL DEFAULT '',
    created_by_user_id TEXT NOT NULL DEFAULT '',
    updated_by_user_id TEXT NOT NULL DEFAULT '',
    verified_by_user_id TEXT,
    verified_at TEXT,
    dispatched_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_donation_handovers_created ON donation_handovers (created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_donation_handovers_status ON donation_handovers (status, updated_at DESC)`,
  `CREATE TABLE IF NOT EXISTS ngo_contact_logs (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_ngo_contact_logs_business ON ngo_contact_logs (business_id, created_at DESC)`,
];

const COLUMN_PATCHES = [
  ['users', 'google_sub', `ALTER TABLE users ADD COLUMN google_sub TEXT`],
  ['users', 'avatar_url', `ALTER TABLE users ADD COLUMN avatar_url TEXT NOT NULL DEFAULT ''`],
  ['users', 'auth_provider', `ALTER TABLE users ADD COLUMN auth_provider TEXT NOT NULL DEFAULT 'password'`],
  ['inventory_logs', 'business_id', `ALTER TABLE inventory_logs ADD COLUMN business_id TEXT NOT NULL DEFAULT ''`],
  ['inventory_logs', 'created_by_user_id', `ALTER TABLE inventory_logs ADD COLUMN created_by_user_id TEXT NOT NULL DEFAULT ''`],
  ['inventory_logs', 'updated_by_user_id', `ALTER TABLE inventory_logs ADD COLUMN updated_by_user_id TEXT NOT NULL DEFAULT ''`],
  ['predictions', 'business_id', `ALTER TABLE predictions ADD COLUMN business_id TEXT NOT NULL DEFAULT ''`],
  ['predictions', 'created_by_user_id', `ALTER TABLE predictions ADD COLUMN created_by_user_id TEXT NOT NULL DEFAULT ''`],
  ['donation_handovers', 'business_id', `ALTER TABLE donation_handovers ADD COLUMN business_id TEXT NOT NULL DEFAULT ''`],
  ['donation_handovers', 'created_by_user_id', `ALTER TABLE donation_handovers ADD COLUMN created_by_user_id TEXT NOT NULL DEFAULT ''`],
  ['donation_handovers', 'updated_by_user_id', `ALTER TABLE donation_handovers ADD COLUMN updated_by_user_id TEXT NOT NULL DEFAULT ''`],
  ['donation_handovers', 'verified_by_user_id', `ALTER TABLE donation_handovers ADD COLUMN verified_by_user_id TEXT`],
  ['donation_handovers', 'verified_at', `ALTER TABLE donation_handovers ADD COLUMN verified_at TEXT`],
  ['donation_handovers', 'dispatched_at', `ALTER TABLE donation_handovers ADD COLUMN dispatched_at TEXT`],
];

const POST_ALTER_INDEXES = [
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users (google_sub) WHERE google_sub IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS idx_inventory_logs_business ON inventory_logs (business_id, date DESC, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_predictions_business ON predictions (business_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_donation_handovers_business ON donation_handovers (business_id, updated_at DESC)`,
];

let schemaInitPromise = null;

async function ensureColumnsExist(db) {
  for (const table of ['users', 'inventory_logs', 'predictions', 'donation_handovers']) {
    const info = await db.prepare(`PRAGMA table_info(${table})`).all();
    const existing = new Set((info.results || []).map((c) => c.name));
    const missingStmts = COLUMN_PATCHES.filter(([t, col]) => t === table && !existing.has(col)).map(([, , sql]) =>
      db.prepare(sql)
    );
    if (missingStmts.length > 0) {
      await db.batch(missingStmts);
    }
  }
  await db.batch(POST_ALTER_INDEXES.map((sql) => db.prepare(sql)));
}

/**
 * Ensure all auth, business, and operational D1 tables/columns exist once per Worker isolate.
 */
export async function ensureSchema(db) {
  if (!db) return false;
  if (!schemaInitPromise) {
    schemaInitPromise = (async () => {
      await db.batch(CREATE_STATEMENTS.map((sql) => db.prepare(sql)));
      await ensureColumnsExist(db);
    })().catch((err) => {
      schemaInitPromise = null;
      throw err;
    });
  }
  await schemaInitPromise;
  return true;
}
