import {
  EMAIL_RE,
  authenticateWithGoogleProfile,
  bytesToBase64Url,
  createSessionForUser,
  futureIsoSeconds,
  generateSessionToken,
  hashSessionToken,
  nowIsoSeconds,
} from './auth.js';
import { ensureSchema } from './schema.js';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const DEFAULT_PROD_FRONTEND_ORIGIN = 'https://verdant-waste.vercel.app';
const DEFAULT_LOCAL_FRONTEND_ORIGIN = 'http://localhost:5173';
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OAUTH_TICKET_TTL_MS = 2 * 60 * 1000; // 2 minutes

const encoder = new TextEncoder();
const decoder = new TextDecoder();

let cachedJwks = {
  expiresAtMs: 0,
  keysByKid: new Map(),
};

export function isGoogleOAuthConfigured(env) {
  return Boolean(String(env?.GOOGLE_CLIENT_ID || '').trim() && String(env?.GOOGLE_CLIENT_SECRET || '').trim());
}

export function parseInternalRedirect(rawRedirect) {
  if (!rawRedirect || typeof rawRedirect !== 'string') return '/dashboard';
  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return '/dashboard';
  }
  try {
    const parsed = new URL(trimmed, 'https://verdant.local');
    if (parsed.origin !== 'https://verdant.local') return '/dashboard';
    if (parsed.pathname === '/login' || parsed.pathname === '/signup') return '/dashboard';
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/dashboard';
  }
}

function isLoopbackHost(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

function parseOrigin(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Resolve and validate the SPA origin to redirect back to after Google OAuth completes.
 * Returns null if an explicit candidate origin is not in the allowlist (prevents open redirects).
 */
export function resolveAllowedFrontendOrigin(request, env, candidateOrigin = null) {
  const reqUrl = new URL(request.url);
  const localWorker = isLoopbackHost(reqUrl.hostname);

  const allowed = new Set([reqUrl.origin, DEFAULT_PROD_FRONTEND_ORIGIN]);
  const envFrontend = parseOrigin(env?.FRONTEND_URL);
  if (envFrontend) allowed.add(envFrontend.origin);

  const extra = String(env?.ALLOWED_FRONTEND_ORIGINS || '')
    .split(',')
    .map((item) => parseOrigin(item)?.origin)
    .filter(Boolean);
  for (const origin of extra) allowed.add(origin);

  const isAllowedUrl = (parsed) => {
    if (!parsed) return false;
    if (allowed.has(parsed.origin)) return true;
    if (localWorker && parsed.protocol === 'http:' && isLoopbackHost(parsed.hostname)) {
      return true;
    }
    return false;
  };

  if (candidateOrigin) {
    const parsedCandidate = parseOrigin(candidateOrigin);
    return isAllowedUrl(parsedCandidate) ? parsedCandidate.origin : null;
  }

  const headerOrigin = parseOrigin(request.headers.get('Origin')) || parseOrigin(request.headers.get('Referer'));
  if (isAllowedUrl(headerOrigin)) return headerOrigin.origin;

  if (envFrontend) return envFrontend.origin;
  return localWorker ? DEFAULT_LOCAL_FRONTEND_ORIGIN : DEFAULT_PROD_FRONTEND_ORIGIN;
}

export function buildGoogleRedirectUri(request, env) {
  const explicit = String(env?.GOOGLE_REDIRECT_URI || '').trim();
  if (explicit) return explicit;
  const reqUrl = new URL(request.url);
  return `${reqUrl.origin}/api/auth/google/callback`;
}

function base64UrlToBytes(b64url) {
  const normalized = String(b64url || '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeJwtJsonPart(part) {
  const bytes = base64UrlToBytes(part);
  return JSON.parse(decoder.decode(bytes));
}

async function computePkceChallenge(verifier) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(verifier));
  return bytesToBase64Url(new Uint8Array(digest));
}

function parseMaxAgeSeconds(cacheControl) {
  const match = String(cacheControl || '').match(/max-age=(\d+)/i);
  const secs = match ? Number(match[1]) : 3600;
  return Number.isFinite(secs) && secs > 60 ? secs : 3600;
}

async function getGoogleJwk(kid, forceRefresh = false, fetchImpl = fetch) {
  const nowMs = Date.now();
  if (!forceRefresh && cachedJwks.expiresAtMs > nowMs && cachedJwks.keysByKid.has(kid)) {
    return cachedJwks.keysByKid.get(kid);
  }

  const res = await fetchImpl(GOOGLE_JWKS_URL, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch Google signing keys (${res.status}).`);
  }

  const body = await res.json();
  const keys = Array.isArray(body?.keys) ? body.keys : [];
  const nextMap = new Map();
  for (const key of keys) {
    if (key?.kid && key?.kty === 'RSA') {
      nextMap.set(key.kid, key);
    }
  }

  const ttlMs = parseMaxAgeSeconds(res.headers.get('Cache-Control')) * 1000;
  cachedJwks = {
    expiresAtMs: nowMs + ttlMs,
    keysByKid: nextMap,
  };

  return nextMap.get(kid) || null;
}

/**
 * Cryptographically verify a Google OpenID Connect ID token using Google's RS256 JWKS keys.
 */
export async function verifyGoogleIdToken(
  idToken,
  { clientId, expectedNonce = null, fetchImpl = fetch, nowSeconds = Math.floor(Date.now() / 1000) }
) {
  if (!idToken || typeof idToken !== 'string') {
    throw new Error('Missing Google ID token.');
  }
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Google ID token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header;
  let payload;
  try {
    header = decodeJwtJsonPart(headerB64);
    payload = decodeJwtJsonPart(payloadB64);
  } catch {
    throw new Error('Unable to decode Google ID token.');
  }

  if (header?.alg !== 'RS256' || !header?.kid) {
    throw new Error('Unsupported Google ID token algorithm.');
  }

  if (payload?.iss !== 'https://accounts.google.com' && payload?.iss !== 'accounts.google.com') {
    throw new Error('Invalid Google token issuer.');
  }
  if (payload?.aud !== clientId) {
    throw new Error('Google token audience mismatch.');
  }
  if (Number(payload?.exp || 0) <= nowSeconds - 30) {
    throw new Error('Google ID token has expired.');
  }
  if (Number(payload?.iat || 0) > nowSeconds + 300) {
    throw new Error('Google ID token issued-at time is invalid.');
  }
  if (expectedNonce && payload?.nonce !== expectedNonce) {
    throw new Error('Google sign-in nonce validation failed.');
  }

  const email = String(payload?.email || '').trim().toLowerCase();
  const emailVerified = payload?.email_verified === true || payload?.email_verified === 'true';
  if (!payload?.sub || !EMAIL_RE.test(email)) {
    throw new Error('Google account did not return a valid email.');
  }
  if (!emailVerified) {
    throw new Error('Google account email is not verified.');
  }

  let jwk = await getGoogleJwk(header.kid, false, fetchImpl);
  if (!jwk) {
    jwk = await getGoogleJwk(header.kid, true, fetchImpl);
  }
  if (!jwk) {
    throw new Error('Google signing key was not found.');
  }

  const publicKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );

  const signatureValid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    publicKey,
    base64UrlToBytes(signatureB64),
    encoder.encode(`${headerB64}.${payloadB64}`)
  );

  if (!signatureValid) {
    throw new Error('Google ID token signature verification failed.');
  }

  return {
    sub: String(payload.sub),
    email,
    email_verified: true,
    name: String(payload.name || ''),
    picture: String(payload.picture || ''),
  };
}

function buildFrontendRedirectUrl(frontendOrigin, authMode, paramsObj) {
  const path = authMode === 'signup' ? '/signup' : '/login';
  const target = new URL(path, frontendOrigin);
  for (const [k, v] of Object.entries(paramsObj)) {
    if (v !== undefined && v !== null && v !== '') {
      target.searchParams.set(k, String(v));
    }
  }
  return target.toString();
}

export async function startGoogleOAuth(request, env) {
  const url = new URL(request.url);
  const { searchParams } = url;
  const authMode = searchParams.get('mode') === 'signup' ? 'signup' : 'login';
  const redirectPath = parseInternalRedirect(searchParams.get('redirect'));
  const candidateOrigin = searchParams.get('frontend_origin');
  const frontendOrigin = resolveAllowedFrontendOrigin(request, env, candidateOrigin);

  if (!frontendOrigin) {
    return new Response(JSON.stringify({ detail: 'Untrusted frontend_origin parameter.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!env?.DB || !isGoogleOAuthConfigured(env)) {
    const errUrl = buildFrontendRedirectUrl(frontendOrigin, authMode, {
      oauth_error: 'Google Sign-In is not configured on the backend yet.',
      redirect: redirectPath,
    });
    return Response.redirect(errUrl, 302);
  }

  await ensureSchema(env.DB);

  const state = generateSessionToken();
  const stateHash = await hashSessionToken(state);
  const codeVerifier = generateSessionToken();
  const codeChallenge = await computePkceChallenge(codeVerifier);
  const nonce = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(16)));
  const now = nowIsoSeconds();
  const expiresAt = futureIsoSeconds(OAUTH_STATE_TTL_MS);

  await env.DB.batch([
    env.DB.prepare('DELETE FROM oauth_states WHERE expires_at <= ?1').bind(now),
    env.DB.prepare(
      `INSERT INTO oauth_states (state_hash, code_verifier, nonce, frontend_origin, redirect_path, auth_mode, expires_at, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
    ).bind(stateHash, codeVerifier, nonce, frontendOrigin, redirectPath, authMode, expiresAt, now),
  ]);

  const googleUrl = new URL(GOOGLE_AUTH_URL);
  googleUrl.searchParams.set('client_id', String(env.GOOGLE_CLIENT_ID).trim());
  googleUrl.searchParams.set('redirect_uri', buildGoogleRedirectUri(request, env));
  googleUrl.searchParams.set('response_type', 'code');
  googleUrl.searchParams.set('scope', 'openid email profile');
  googleUrl.searchParams.set('state', state);
  googleUrl.searchParams.set('code_challenge', codeChallenge);
  googleUrl.searchParams.set('code_challenge_method', 'S256');
  googleUrl.searchParams.set('nonce', nonce);
  googleUrl.searchParams.set('prompt', 'select_account');

  return Response.redirect(googleUrl.toString(), 302);
}

export async function handleGoogleOAuthCallback(request, env, deps = {}) {
  const fetchImpl = deps.fetchImpl || fetch;
  const fallbackOrigin = resolveAllowedFrontendOrigin(request, env, null);
  const url = new URL(request.url);
  const { searchParams } = url;

  const state = String(searchParams.get('state') || '').trim();
  const code = String(searchParams.get('code') || '').trim();
  const googleError = String(searchParams.get('error') || '').trim();

  const redirectWithError = (message, stateRow = null) => {
    const targetOrigin = stateRow?.frontend_origin || fallbackOrigin;
    const targetMode = stateRow?.auth_mode || 'login';
    const targetRedirect = stateRow?.redirect_path || '/dashboard';
    return Response.redirect(
      buildFrontendRedirectUrl(targetOrigin, targetMode, {
        oauth_error: message,
        redirect: targetRedirect,
      }),
      302
    );
  };

  if (!env?.DB || !isGoogleOAuthConfigured(env)) {
    return redirectWithError('Google Sign-In is not configured on the backend.');
  }

  await ensureSchema(env.DB);

  if (!state) {
    return redirectWithError('Missing Google OAuth state parameter.');
  }

  const stateHash = await hashSessionToken(state);
  const stateRow = await env.DB.prepare('SELECT * FROM oauth_states WHERE state_hash = ?1').bind(stateHash).first();
  if (!stateRow) {
    return redirectWithError('Google sign-in session expired. Please try again.');
  }

  const deleteResult = await env.DB.prepare('DELETE FROM oauth_states WHERE state_hash = ?1').bind(stateHash).run();
  if (!deleteResult?.meta?.changes) {
    return redirectWithError('Google sign-in session has already been used. Please try again.', stateRow);
  }

  const now = nowIsoSeconds();
  if (stateRow.expires_at <= now) {
    return redirectWithError('Google sign-in session expired. Please try again.', stateRow);
  }

  if (googleError) {
    const friendly =
      googleError === 'access_denied'
        ? 'Google sign-in was canceled.'
        : 'Google sign-in could not be completed. Please try again.';
    return redirectWithError(friendly, stateRow);
  }

  if (!code) {
    return redirectWithError('Missing authorization code from Google.', stateRow);
  }

  try {
    const tokenBody = new URLSearchParams({
      code,
      client_id: String(env.GOOGLE_CLIENT_ID).trim(),
      client_secret: String(env.GOOGLE_CLIENT_SECRET).trim(),
      redirect_uri: buildGoogleRedirectUri(request, env),
      grant_type: 'authorization_code',
      code_verifier: stateRow.code_verifier,
    });

    const tokenRes = await fetchImpl(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: tokenBody.toString(),
    });

    const tokenJson = await tokenRes.json().catch(() => null);
    if (!tokenRes.ok || !tokenJson?.id_token) {
      return redirectWithError('Failed to verify authorization code with Google.', stateRow);
    }

    const profile = await verifyGoogleIdToken(tokenJson.id_token, {
      clientId: String(env.GOOGLE_CLIENT_ID).trim(),
      expectedNonce: stateRow.nonce,
      fetchImpl,
    });

    const authResult = await authenticateWithGoogleProfile(env.DB, profile);
    if (authResult.error) {
      return redirectWithError(authResult.error, stateRow);
    }

    const ticket = generateSessionToken();
    const ticketHash = await hashSessionToken(ticket);
    const ticketExpiresAt = futureIsoSeconds(OAUTH_TICKET_TTL_MS);

    await env.DB.batch([
      env.DB.prepare('DELETE FROM oauth_tickets WHERE expires_at <= ?1').bind(now),
      env.DB.prepare(
        `INSERT INTO oauth_tickets (ticket_hash, user_id, is_new_user, expires_at, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5)`
      ).bind(ticketHash, authResult.data.user_id, authResult.data.is_new_user ? 1 : 0, ticketExpiresAt, now),
    ]);

    return Response.redirect(
      buildFrontendRedirectUrl(stateRow.frontend_origin, stateRow.auth_mode, {
        google_ticket: ticket,
        redirect: stateRow.redirect_path,
      }),
      302
    );
  } catch (err) {
    return redirectWithError(err?.message || 'Google sign-in verification failed.', stateRow);
  }
}

export async function exchangeGoogleOAuthTicket(db, ticketRaw) {
  if (!db) {
    return { status: 503, error: 'Cloudflare D1 binding (DB) is not configured.' };
  }
  await ensureSchema(db);

  const ticket = String(ticketRaw || '').trim();
  if (!ticket) {
    return { status: 422, error: 'Google sign-in ticket is required.' };
  }

  const ticketHash = await hashSessionToken(ticket);
  const row = await db.prepare('SELECT * FROM oauth_tickets WHERE ticket_hash = ?1').bind(ticketHash).first();
  if (!row) {
    return { status: 401, error: 'Google sign-in ticket is invalid or expired. Please sign in again.' };
  }

  const deleteRes = await db.prepare('DELETE FROM oauth_tickets WHERE ticket_hash = ?1').bind(ticketHash).run();
  if (!deleteRes?.meta?.changes) {
    return { status: 401, error: 'Google sign-in ticket has already been used. Please sign in again.' };
  }

  const now = nowIsoSeconds();
  if (row.expires_at <= now) {
    return { status: 401, error: 'Google sign-in ticket has expired. Please sign in again.' };
  }

  const sessionRes = await createSessionForUser(db, row.user_id);
  if (sessionRes.error) return sessionRes;

  return {
    status: 200,
    data: {
      ...sessionRes.data,
      is_new_user: Boolean(row.is_new_user),
    },
  };
}
