import { BUSINESS_TYPES } from './predict.js';
import { ensureSchema } from './schema.js';

export const SESSION_COOKIE_NAME = 'verdant_session';
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const PBKDF2_ITERATIONS = 100000;
export const BUSINESS_ROLES = ['owner', 'manager', 'member'];
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const encoder = new TextEncoder();

export function nowIsoSeconds() {
  return new Date().toISOString().slice(0, 19);
}

export function futureIsoSeconds(offsetMs) {
  return new Date(Date.now() + offsetMs).toISOString().slice(0, 19);
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function timingSafeEqualBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), { name: 'PBKDF2' }, false, ['deriveBits']);
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256
  );
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(derived))}`;
}

async function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations <= 0 || iterations > 100000) return false;

  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), { name: 'PBKDF2' }, false, ['deriveBits']);
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    expected.length * 8
  );
  return timingSafeEqualBytes(new Uint8Array(derived), expected);
}

export function generateSessionToken() {
  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function hashSessionToken(token) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(token));
  return bytesToHex(new Uint8Array(digest));
}

function generateInviteCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = crypto.getRandomValues(new Uint8Array(8));
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += alphabet[rand[i] % alphabet.length];
  }
  return `VRD-${code.slice(0, 4)}-${code.slice(4)}`;
}

function parseCookies(cookieHeader) {
  const map = new Map();
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try {
        map.set(k, decodeURIComponent(v));
      } catch {
        map.set(k, v);
      }
    }
  }
  return map;
}

export function extractSessionToken(request) {
  const authHeader = request.headers.get('Authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(request.headers.get('Cookie'));
  return cookies.get(SESSION_COOKIE_NAME) || null;
}

export function buildSessionCookieHeader(token, request, maxAgeSeconds = Math.floor(SESSION_TTL_MS / 1000)) {
  const url = new URL(request.url);
  const isHttps = url.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.max(0, maxAgeSeconds)}`,
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

export function clearSessionCookieHeader(request) {
  return buildSessionCookieHeader('', request, 0);
}

function sanitizeUser(row) {
  return {
    user_id: row.user_id,
    email: row.email,
    full_name: row.full_name,
    avatar_url: row.avatar_url || '',
    auth_provider: row.auth_provider || 'password',
    created_at: row.created_at,
  };
}

function sanitizeBusiness(row) {
  const isAdmin = row.role === 'owner' || row.role === 'manager';
  return {
    business_id: row.business_id,
    name: row.name,
    business_type: row.business_type,
    location: row.location || '',
    role: row.role,
    invite_code: isAdmin ? row.invite_code : null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function listUserBusinesses(db, userId) {
  await ensureSchema(db);
  const { results } = await db
    .prepare(
      `SELECT b.business_id, b.name, b.business_type, b.location, b.invite_code,
              b.created_by_user_id, b.created_at, b.updated_at, bu.role
       FROM businesses b
       INNER JOIN business_users bu ON bu.business_id = b.business_id
       WHERE bu.user_id = ?1
       ORDER BY b.created_at ASC`
    )
    .bind(userId)
    .all();
  return (results || []).map(sanitizeBusiness);
}

async function createSessionRow(db, userId, activeBusinessId) {
  const sessionId = `SES-${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
  const rawToken = generateSessionToken();
  const tokenHash = await hashSessionToken(rawToken);
  const now = nowIsoSeconds();
  const expiresAt = futureIsoSeconds(SESSION_TTL_MS);

  await db
    .prepare(
      `INSERT INTO sessions (session_id, token_hash, user_id, active_business_id, expires_at, created_at, last_seen_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
    )
    .bind(sessionId, tokenHash, userId, activeBusinessId || null, expiresAt, now, now)
    .run();

  return { sessionId, rawToken, expiresAt };
}

export async function signupUser(db, payload) {
  await ensureSchema(db);

  const email = String(payload?.email || '').trim().toLowerCase();
  const fullName = String(payload?.full_name || '').trim();
  const password = String(payload?.password || '');
  const inviteCode = String(payload?.invite_code || '').trim().toUpperCase();
  const businessName = String(payload?.business_name || '').trim();
  const businessType = payload?.business_type;
  const location = String(payload?.location || '').trim().slice(0, 120);

  if (!EMAIL_RE.test(email) || email.length > 160) {
    return { status: 422, error: 'Enter a valid email address.' };
  }
  if (fullName.length < 2 || fullName.length > 100) {
    return { status: 422, error: 'Full name must be between 2 and 100 characters.' };
  }
  if (password.length < 8 || password.length > 128) {
    return { status: 422, error: 'Password must be between 8 and 128 characters.' };
  }

  const existingUser = await db.prepare('SELECT user_id, auth_provider FROM users WHERE email = ?1').bind(email).first();
  if (existingUser) {
    const errorMsg =
      existingUser.auth_provider === 'google'
        ? 'An account with this email already exists via Google Sign-In. Click "Continue with Google" to sign in.'
        : 'An account with this email already exists.';
    return { status: 409, error: errorMsg };
  }

  let targetBusinessId = null;
  let createNewBusiness = false;
  let newBusinessCode = null;

  if (inviteCode) {
    const biz = await db
      .prepare('SELECT business_id FROM businesses WHERE invite_code = ?1')
      .bind(inviteCode)
      .first();
    if (!biz) {
      return { status: 404, error: 'No business profile matches that invite code.' };
    }
    targetBusinessId = biz.business_id;
  } else {
    if (businessName.length < 2 || businessName.length > 120) {
      return { status: 422, error: 'Business name must be between 2 and 120 characters (or provide an invite code).' };
    }
    if (!BUSINESS_TYPES.includes(businessType)) {
      return { status: 422, error: 'Select a valid business_type.' };
    }
    createNewBusiness = true;
    targetBusinessId = `BIZ-${crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`;
    newBusinessCode = generateInviteCode();
  }

  const userId = `USR-${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
  const membershipId = `MEM-${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
  const passwordHash = await hashPassword(password);
  const now = nowIsoSeconds();
  const role = createNewBusiness ? 'owner' : 'member';

  const stmts = [
    db
      .prepare(
        `INSERT INTO users (user_id, email, full_name, password_hash, auth_provider, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, 'password', ?5, ?6)`
      )
      .bind(userId, email, fullName, passwordHash, now, now),
  ];

  if (createNewBusiness) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO businesses (business_id, name, business_type, location, invite_code, created_by_user_id, created_at, updated_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
        )
        .bind(targetBusinessId, businessName, businessType, location, newBusinessCode, userId, now, now)
    );
  }

  stmts.push(
    db
      .prepare(
        `INSERT INTO business_users (id, business_id, user_id, role, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5)`
      )
      .bind(membershipId, targetBusinessId, userId, role, now)
  );

  await db.batch(stmts);

  const session = await createSessionRow(db, userId, targetBusinessId);
  const businesses = await listUserBusinesses(db, userId);
  const userRow = await db
    .prepare('SELECT user_id, email, full_name, avatar_url, auth_provider, created_at FROM users WHERE user_id = ?1')
    .bind(userId)
    .first();

  return {
    status: 201,
    data: {
      user: sanitizeUser(userRow),
      businesses,
      active_business: businesses[0] || null,
      session_token: session.rawToken,
      expires_at: session.expiresAt,
    },
  };
}

export async function loginUser(db, payload) {
  await ensureSchema(db);
  const email = String(payload?.email || '').trim().toLowerCase();
  const password = String(payload?.password || '');

  if (!email || !password) {
    return { status: 422, error: 'Email and password are required.' };
  }

  const userRow = await db.prepare('SELECT * FROM users WHERE email = ?1').bind(email).first();
  if (!userRow) {
    return { status: 401, error: 'Invalid email or password.' };
  }

  if (!userRow.password_hash || userRow.password_hash === 'oauth:google') {
    return { status: 401, error: 'This account uses Google Sign-In. Please click "Continue with Google" to sign in.' };
  }

  const valid = await verifyPassword(password, userRow.password_hash);
  if (!valid) {
    return { status: 401, error: 'Invalid email or password.' };
  }

  const businesses = await listUserBusinesses(db, userRow.user_id);
  const activeBusiness = businesses[0] || null;
  const session = await createSessionRow(db, userRow.user_id, activeBusiness?.business_id || null);

  return {
    status: 200,
    data: {
      user: sanitizeUser(userRow),
      businesses,
      active_business: activeBusiness,
      session_token: session.rawToken,
      expires_at: session.expiresAt,
    },
  };
}

function sanitizeGoogleFullName(rawName, email) {
  const clean = String(rawName || '').replace(/\s+/g, ' ').trim().slice(0, 100);
  if (clean.length >= 2) return clean;
  const local = String(email || '').split('@')[0].replace(/[._-]+/g, ' ').trim().slice(0, 100);
  if (local.length >= 2) return local;
  return 'Verdant User';
}

function buildDefaultWorkspaceName(fullName) {
  const base = String(fullName || '').trim().slice(0, 104) || 'Personal';
  return `${base}'s Workspace`.slice(0, 120);
}

/**
 * Find or create a user from a verified Google OAuth identity and ensure they own at least one workspace.
 */
export async function authenticateWithGoogleProfile(db, profile) {
  await ensureSchema(db);

  const googleSub = String(profile?.sub || '').trim();
  const email = String(profile?.email || '').trim().toLowerCase();
  const emailVerified = profile?.email_verified === true || profile?.email_verified === 'true';
  const avatarUrl = String(profile?.picture || '').trim().slice(0, 500);

  if (!googleSub || !EMAIL_RE.test(email) || email.length > 160) {
    return { status: 422, error: 'Google account did not return a valid email identity.' };
  }
  if (!emailVerified) {
    return { status: 403, error: 'Your Google account email must be verified before signing in.' };
  }

  const fullName = sanitizeGoogleFullName(profile?.name, email);
  const now = nowIsoSeconds();

  let userRow = await db.prepare('SELECT * FROM users WHERE google_sub = ?1').bind(googleSub).first();
  let isNewUser = false;

  if (!userRow) {
    userRow = await db.prepare('SELECT * FROM users WHERE email = ?1').bind(email).first();
    if (userRow) {
      if (userRow.google_sub && userRow.google_sub !== googleSub) {
        return { status: 409, error: 'This email is already linked to a different Google account.' };
      }
      const nextProvider = String(userRow.password_hash || '').startsWith('pbkdf2_sha256$')
        ? 'password+google'
        : 'google';
      await db
        .prepare(
          `UPDATE users
           SET google_sub = ?1,
               avatar_url = CASE WHEN ?2 != '' THEN ?2 ELSE avatar_url END,
               auth_provider = ?3,
               updated_at = ?4
           WHERE user_id = ?5`
        )
        .bind(googleSub, avatarUrl, nextProvider, now, userRow.user_id)
        .run();
    } else {
      isNewUser = true;
      const userId = `USR-${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
      const businessId = `BIZ-${crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`;
      const membershipId = `MEM-${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
      const inviteCode = generateInviteCode();
      const workspaceName = buildDefaultWorkspaceName(fullName);

      await db.batch([
        db
          .prepare(
            `INSERT INTO users (user_id, email, full_name, password_hash, google_sub, avatar_url, auth_provider, created_at, updated_at)
             VALUES (?1, ?2, ?3, 'oauth:google', ?4, ?5, 'google', ?6, ?7)`
          )
          .bind(userId, email, fullName, googleSub, avatarUrl, now, now),
        db
          .prepare(
            `INSERT INTO businesses (business_id, name, business_type, location, invite_code, created_by_user_id, created_at, updated_at)
             VALUES (?1, ?2, 'Supermarket', '', ?3, ?4, ?5, ?6)`
          )
          .bind(businessId, workspaceName, inviteCode, userId, now, now),
        db
          .prepare(
            `INSERT INTO business_users (id, business_id, user_id, role, created_at)
             VALUES (?1, ?2, ?3, 'owner', ?4)`
          )
          .bind(membershipId, businessId, userId, now),
      ]);

      userRow = await db.prepare('SELECT * FROM users WHERE user_id = ?1').bind(userId).first();
    }
  } else if (avatarUrl && avatarUrl !== userRow.avatar_url) {
    await db
      .prepare('UPDATE users SET avatar_url = ?1, updated_at = ?2 WHERE user_id = ?3')
      .bind(avatarUrl, now, userRow.user_id)
      .run();
  }

  const businesses = await listUserBusinesses(db, userRow.user_id);
  if (businesses.length === 0) {
    await createBusinessProfile(db, userRow.user_id, null, {
      name: buildDefaultWorkspaceName(userRow.full_name || fullName),
      business_type: 'Supermarket',
      location: '',
    });
  }

  return {
    status: 200,
    data: {
      user_id: userRow.user_id,
      is_new_user: isNewUser,
    },
  };
}

export async function createSessionForUser(db, userId, preferredBusinessId = null) {
  await ensureSchema(db);
  const userRow = await db
    .prepare('SELECT user_id, email, full_name, avatar_url, auth_provider, created_at FROM users WHERE user_id = ?1')
    .bind(userId)
    .first();
  if (!userRow) {
    return { status: 404, error: 'User account not found.' };
  }

  let businesses = await listUserBusinesses(db, userId);
  if (businesses.length === 0) {
    await createBusinessProfile(db, userId, null, {
      name: buildDefaultWorkspaceName(userRow.full_name),
      business_type: 'Supermarket',
      location: '',
    });
    businesses = await listUserBusinesses(db, userId);
  }

  const activeBusiness =
    (preferredBusinessId && businesses.find((b) => b.business_id === preferredBusinessId)) || businesses[0] || null;
  const session = await createSessionRow(db, userId, activeBusiness?.business_id || null);

  return {
    status: 200,
    data: {
      user: sanitizeUser(userRow),
      businesses,
      active_business: activeBusiness,
      session_token: session.rawToken,
      expires_at: session.expiresAt,
    },
  };
}

export async function resolveSession(request, db) {
  if (!db) return null;
  await ensureSchema(db);

  const rawToken = extractSessionToken(request);
  if (!rawToken) return null;

  const tokenHash = await hashSessionToken(rawToken);
  const row = await db
    .prepare(
      `SELECT s.session_id, s.active_business_id, s.expires_at, s.last_seen_at,
              u.user_id, u.email, u.full_name, u.avatar_url, u.auth_provider, u.created_at
       FROM sessions s
       INNER JOIN users u ON u.user_id = s.user_id
       WHERE s.token_hash = ?1`
    )
    .bind(tokenHash)
    .first();

  if (!row) return null;

  const now = nowIsoSeconds();
  if (row.expires_at <= now) {
    await db.prepare('DELETE FROM sessions WHERE session_id = ?1').bind(row.session_id).run();
    return null;
  }

  const businesses = await listUserBusinesses(db, row.user_id);
  const authorizedIds = businesses.map((b) => b.business_id);
  let activeBusiness = businesses.find((b) => b.business_id === row.active_business_id) || businesses[0] || null;
  const activeBusinessId = activeBusiness?.business_id || null;

  if (activeBusinessId !== row.active_business_id) {
    await db
      .prepare('UPDATE sessions SET active_business_id = ?1, last_seen_at = ?2 WHERE session_id = ?3')
      .bind(activeBusinessId, now, row.session_id)
      .run();
  } else if (row.last_seen_at < now.slice(0, 16)) {
    await db.prepare('UPDATE sessions SET last_seen_at = ?1 WHERE session_id = ?2').bind(now, row.session_id).run();
  }

  return {
    sessionId: row.session_id,
    expiresAt: row.expires_at,
    user: sanitizeUser(row),
    businesses,
    authorizedBusinessIds: authorizedIds,
    activeBusinessId,
    activeBusiness,
  };
}

export async function logoutSession(request, db) {
  if (!db) return;
  await ensureSchema(db);
  const rawToken = extractSessionToken(request);
  if (!rawToken) return;
  const tokenHash = await hashSessionToken(rawToken);
  await db.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(tokenHash).run();
}

/**
 * Resolve authorized business scope strictly against D1 business_users memberships.
 */
export function resolveAuthorizedBusinessScope(auth, requestedBusinessId = null) {
  if (!auth || !Array.isArray(auth.authorizedBusinessIds) || auth.authorizedBusinessIds.length === 0) {
    return { status: 403, error: 'Your account is not associated with any business profile.' };
  }

  if (requestedBusinessId === 'all') {
    return {
      businessIds: auth.authorizedBusinessIds,
      activeBusiness: null,
      scopeMode: 'all',
    };
  }

  const targetId = requestedBusinessId || auth.activeBusinessId;
  const matched = auth.businesses.find((b) => b.business_id === targetId);
  if (!matched) {
    return { status: 403, error: 'You are not authorized to access records for this business.' };
  }

  return {
    businessIds: [matched.business_id],
    activeBusiness: matched,
    scopeMode: 'single',
  };
}

export async function getUserBusinessRole(db, userId, businessId) {
  if (!db || !userId || !businessId) return null;
  await ensureSchema(db);
  const row = await db
    .prepare('SELECT role FROM business_users WHERE business_id = ?1 AND user_id = ?2')
    .bind(businessId, userId)
    .first();
  return row?.role || null;
}

export async function setActiveBusinessForSession(db, sessionId, userId, businessId) {
  await ensureSchema(db);
  const role = await getUserBusinessRole(db, userId, businessId);
  if (!role) {
    return { status: 403, error: 'You are not a member of the selected business.' };
  }
  await db
    .prepare('UPDATE sessions SET active_business_id = ?1, last_seen_at = ?2 WHERE session_id = ?3 AND user_id = ?4')
    .bind(businessId, nowIsoSeconds(), sessionId, userId)
    .run();
  const businesses = await listUserBusinesses(db, userId);
  const activeBusiness = businesses.find((b) => b.business_id === businessId) || null;
  return { status: 200, data: { active_business: activeBusiness, businesses } };
}

export async function createBusinessProfile(db, userId, sessionId, payload) {
  await ensureSchema(db);
  const name = String(payload?.name || '').trim();
  const businessType = payload?.business_type;
  const location = String(payload?.location || '').trim().slice(0, 120);

  if (name.length < 2 || name.length > 120) {
    return { status: 422, error: 'Business name must be between 2 and 120 characters.' };
  }
  if (!BUSINESS_TYPES.includes(businessType)) {
    return { status: 422, error: 'Invalid business_type.' };
  }

  const businessId = `BIZ-${crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`;
  const membershipId = `MEM-${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
  const inviteCode = generateInviteCode();
  const now = nowIsoSeconds();

  const stmts = [
    db
      .prepare(
        `INSERT INTO businesses (business_id, name, business_type, location, invite_code, created_by_user_id, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
      )
      .bind(businessId, name, businessType, location, inviteCode, userId, now, now),
    db
      .prepare(
        `INSERT INTO business_users (id, business_id, user_id, role, created_at)
         VALUES (?1, ?2, ?3, 'owner', ?4)`
      )
      .bind(membershipId, businessId, userId, now),
  ];

  if (sessionId) {
    stmts.push(
      db
        .prepare('UPDATE sessions SET active_business_id = ?1, last_seen_at = ?2 WHERE session_id = ?3 AND user_id = ?4')
        .bind(businessId, now, sessionId, userId)
    );
  }

  await db.batch(stmts);
  const businesses = await listUserBusinesses(db, userId);
  const created = businesses.find((b) => b.business_id === businessId) || null;
  return { status: 201, data: { business: created, businesses, active_business: created } };
}

export async function joinBusinessByInviteCode(db, userId, sessionId, inviteCodeRaw) {
  await ensureSchema(db);
  const inviteCode = String(inviteCodeRaw || '').trim().toUpperCase();
  if (!inviteCode) {
    return { status: 422, error: 'Invite code is required.' };
  }

  const biz = await db
    .prepare('SELECT business_id FROM businesses WHERE invite_code = ?1')
    .bind(inviteCode)
    .first();
  if (!biz) {
    return { status: 404, error: 'Invalid business invite code.' };
  }

  const existingRole = await getUserBusinessRole(db, userId, biz.business_id);
  const now = nowIsoSeconds();
  if (!existingRole) {
    const membershipId = `MEM-${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
    await db
      .prepare(
        `INSERT INTO business_users (id, business_id, user_id, role, created_at)
         VALUES (?1, ?2, ?3, 'member', ?4)`
      )
      .bind(membershipId, biz.business_id, userId, now)
      .run();
  }

  if (sessionId) {
    await db
      .prepare('UPDATE sessions SET active_business_id = ?1, last_seen_at = ?2 WHERE session_id = ?3 AND user_id = ?4')
      .bind(biz.business_id, now, sessionId, userId)
      .run();
  }

  const businesses = await listUserBusinesses(db, userId);
  const joined = businesses.find((b) => b.business_id === biz.business_id) || null;
  return { status: 200, data: { business: joined, businesses, active_business: joined } };
}

export async function updateBusinessProfile(db, callerUserId, businessId, payload) {
  await ensureSchema(db);
  const role = await getUserBusinessRole(db, callerUserId, businessId);
  if (!role) return { status: 403, error: 'You are not a member of this business.' };
  if (role !== 'owner' && role !== 'manager') {
    return { status: 403, error: 'Only business owners or managers can update business settings.' };
  }

  const existing = await db.prepare('SELECT * FROM businesses WHERE business_id = ?1').bind(businessId).first();
  if (!existing) return { status: 404, error: 'Business profile not found.' };

  const name = payload?.name !== undefined ? String(payload.name).trim() : existing.name;
  const businessType = payload?.business_type !== undefined ? payload.business_type : existing.business_type;
  const location = payload?.location !== undefined ? String(payload.location).trim().slice(0, 120) : existing.location;
  const inviteCode = payload?.rotate_invite_code ? generateInviteCode() : existing.invite_code;

  if (name.length < 2 || name.length > 120) {
    return { status: 422, error: 'Business name must be between 2 and 120 characters.' };
  }
  if (!BUSINESS_TYPES.includes(businessType)) {
    return { status: 422, error: 'Invalid business_type.' };
  }

  await db
    .prepare(
      `UPDATE businesses
       SET name = ?1, business_type = ?2, location = ?3, invite_code = ?4, updated_at = ?5
       WHERE business_id = ?6`
    )
    .bind(name, businessType, location, inviteCode, nowIsoSeconds(), businessId)
    .run();

  const businesses = await listUserBusinesses(db, callerUserId);
  const updated = businesses.find((b) => b.business_id === businessId) || null;
  return { status: 200, data: { business: updated, businesses } };
}

export async function listBusinessMembers(db, callerUserId, businessId) {
  await ensureSchema(db);
  const callerRole = await getUserBusinessRole(db, callerUserId, businessId);
  if (!callerRole) {
    return { status: 403, error: 'You are not authorized to view members of this business.' };
  }

  const { results } = await db
    .prepare(
      `SELECT u.user_id, u.email, u.full_name, bu.role, bu.created_at AS joined_at
       FROM business_users bu
       INNER JOIN users u ON u.user_id = bu.user_id
       WHERE bu.business_id = ?1
       ORDER BY CASE bu.role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END, bu.created_at ASC`
    )
    .bind(businessId)
    .all();

  return { status: 200, data: { business_id: businessId, members: results || [] } };
}

export async function addBusinessMemberByEmail(db, callerUserId, businessId, payload) {
  await ensureSchema(db);
  const callerRole = await getUserBusinessRole(db, callerUserId, businessId);
  if (!callerRole) return { status: 403, error: 'You are not a member of this business.' };
  if (callerRole !== 'owner' && callerRole !== 'manager') {
    return { status: 403, error: 'Only business owners or managers can add team members.' };
  }

  const email = String(payload?.email || '').trim().toLowerCase();
  const targetRole = payload?.role || 'member';
  if (!EMAIL_RE.test(email)) return { status: 422, error: 'Enter a valid team member email.' };
  if (!BUSINESS_ROLES.includes(targetRole)) return { status: 422, error: 'Invalid role.' };
  if (targetRole === 'owner' && callerRole !== 'owner') {
    return { status: 403, error: 'Only an owner can grant owner permissions.' };
  }

  const user = await db.prepare('SELECT user_id, email, full_name FROM users WHERE email = ?1').bind(email).first();
  if (!user) {
    return {
      status: 404,
      error: 'No registered user found with that email. They can also sign up directly using the business invite code.',
    };
  }

  const existing = await getUserBusinessRole(db, user.user_id, businessId);
  if (existing) {
    if (existing === 'owner' && callerRole !== 'owner') {
      return { status: 403, error: 'Only an owner can modify another owner.' };
    }
    await db
      .prepare('UPDATE business_users SET role = ?1 WHERE business_id = ?2 AND user_id = ?3')
      .bind(targetRole, businessId, user.user_id)
      .run();
  } else {
    const membershipId = `MEM-${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
    await db
      .prepare(
        `INSERT INTO business_users (id, business_id, user_id, role, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5)`
      )
      .bind(membershipId, businessId, user.user_id, targetRole, nowIsoSeconds())
      .run();
  }

  return listBusinessMembers(db, callerUserId, businessId);
}

export async function removeBusinessMember(db, callerUserId, businessId, targetUserId) {
  await ensureSchema(db);
  const callerRole = await getUserBusinessRole(db, callerUserId, businessId);
  if (!callerRole) return { status: 403, error: 'You are not a member of this business.' };

  const isSelf = callerUserId === targetUserId;
  if (!isSelf && callerRole !== 'owner' && callerRole !== 'manager') {
    return { status: 403, error: 'Only owners or managers can remove other members.' };
  }

  const targetRole = await getUserBusinessRole(db, targetUserId, businessId);
  if (!targetRole) return { status: 404, error: 'User is not a member of this business.' };
  if (targetRole === 'owner' && callerRole !== 'owner') {
    return { status: 403, error: 'Only an owner can remove an owner.' };
  }

  if (targetRole === 'owner') {
    const owners = await db
      .prepare("SELECT COUNT(*) AS cnt FROM business_users WHERE business_id = ?1 AND role = 'owner'")
      .bind(businessId)
      .first();
    if (Number(owners?.cnt || 0) <= 1) {
      return { status: 422, error: 'A business must retain at least one owner.' };
    }
  }

  await db
    .prepare('DELETE FROM business_users WHERE business_id = ?1 AND user_id = ?2')
    .bind(businessId, targetUserId)
    .run();

  return listBusinessMembers(db, isSelf ? callerUserId : callerUserId, businessId).catch(() => ({
    status: 200,
    data: { removed: true, user_id: targetUserId },
  }));
}
