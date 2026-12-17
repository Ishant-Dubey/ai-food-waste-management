import snapshot from './data/snapshot.json';
import { computeAnalytics } from './analytics.js';
import {
  DONATION_OPTIONS,
  WASTE_REASONS,
  buildDonationAdvisory,
  runPrediction,
} from './predict.js';
import { getChatStatus, getVectorCount, handleChat } from './chat.js';
import {
  addBusinessMemberByEmail,
  buildSessionCookieHeader,
  clearSessionCookieHeader,
  createBusinessProfile,
  joinBusinessByInviteCode,
  listBusinessMembers,
  loginUser,
  logoutSession,
  removeBusinessMember,
  resolveAuthorizedBusinessScope,
  resolveSession,
  setActiveBusinessForSession,
  signupUser,
  updateBusinessProfile,
} from './auth.js';
import {
  createHandoverForBusiness,
  createInventoryLogForBusiness,
  createNgoContactLogForBusiness,
  deleteHandoverForUser,
  deleteInventoryLogForUser,
  deletePredictionForUser,
  listHandoversForBusinesses,
  listLiveInventoryForBusinesses,
  listNgoContactLogsForBusinesses,
  listPredictionsForBusinesses,
  queryLiveDashboardMetrics,
  savePredictionForBusiness,
  updateHandoverForUser,
  updateInventoryLogForUser,
} from './db.js';
import {
  exchangeGoogleOAuthTicket,
  handleGoogleOAuthCallback,
  isGoogleOAuthConfigured,
  startGoogleOAuth,
} from './googleOAuth.js';
import { discoverNgos, getNgoProviderCapabilities } from './ngos.js';
import { ensureSchema } from './schema.js';

function buildCorsHeaders(request) {
  const origin = request.headers.get('Origin');
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
    headers.Vary = 'Origin';
  } else {
    headers['Access-Control-Allow-Origin'] = '*';
  }
  return headers;
}

function jsonResponse(request, data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...buildCorsHeaders(request),
      ...extraHeaders,
    },
  });
}

async function readJsonBody(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

async function requireAuth(request, env) {
  if (!env.DB) {
    return {
      errorResponse: jsonResponse(request, { detail: 'Cloudflare D1 binding (DB) is not configured.' }, 503),
    };
  }
  const auth = await resolveSession(request, env.DB);
  if (!auth) {
    return {
      errorResponse: jsonResponse(request, { detail: 'Authentication required. Please log in.' }, 401),
    };
  }
  return { auth };
}

function resolveWriteBusinessId(auth, requestedBusinessId) {
  if (requestedBusinessId === 'all') {
    return { status: 422, error: 'Select a specific business profile before creating records.' };
  }
  const scope = resolveAuthorizedBusinessScope(auth, requestedBusinessId || null);
  if (scope.error) return scope;
  return { businessId: scope.businessIds[0], business: scope.activeBusiness };
}

function buildBaselineRecentInventory() {
  return (snapshot.dashboard?.recent_inventory || []).map((row) => ({
    ...row,
    source: 'baseline',
    read_only: true,
  }));
}

function computeCombinedDatasetMeta(liveLogs, includeBaseline = true) {
  const baseMeta = snapshot.dashboard?.dataset_meta || snapshot.health?.dataset_meta || {};
  const baselineCount = includeBaseline ? Number(baseMeta.total_records || 8000) : 0;

  if (!liveLogs || liveLogs.length === 0) {
    return {
      ...baseMeta,
      baseline_records: baselineCount,
      live_records: 0,
      total_records: baselineCount,
      min_date: includeBaseline ? baseMeta.min_date || '2025-01-01' : null,
      max_date: includeBaseline ? baseMeta.max_date || '2025-12-31' : null,
    };
  }

  let minDate = includeBaseline ? baseMeta.min_date || '2025-01-01' : liveLogs[0].date;
  let maxDate = includeBaseline ? baseMeta.max_date || '2025-12-31' : liveLogs[0].date;
  let latestUpdated = baseMeta.dataset_updated_at || null;

  for (const row of liveLogs) {
    if (row.date && (!minDate || row.date < minDate)) minDate = row.date;
    if (row.date && (!maxDate || row.date > maxDate)) maxDate = row.date;
    if (row.updated_at && (!latestUpdated || row.updated_at > latestUpdated)) {
      latestUpdated = row.updated_at;
    }
  }

  return {
    ...baseMeta,
    baseline_records: baselineCount,
    live_records: liveLogs.length,
    total_records: baselineCount + liveLogs.length,
    min_date: minDate,
    max_date: maxDate,
    dataset_updated_at: latestUpdated || baseMeta.dataset_updated_at,
  };
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: buildCorsHeaders(request) });
    }

    const url = new URL(request.url);
    const { pathname, searchParams } = url;

    // -------------------------------------------------------------------------
    // Authentication Routes
    // -------------------------------------------------------------------------
    if (request.method === 'POST' && pathname === '/api/auth/signup') {
      if (!env.DB) return jsonResponse(request, { detail: 'Cloudflare D1 binding (DB) is not configured.' }, 503);
      const body = await readJsonBody(request);
      if (!body) return jsonResponse(request, { detail: 'Invalid JSON request body.' }, 400);
      const res = await signupUser(env.DB, body);
      if (res.error) return jsonResponse(request, { detail: res.error }, res.status);
      return jsonResponse(request, res.data, res.status, {
        'Set-Cookie': buildSessionCookieHeader(res.data.session_token, request),
      });
    }

    if (request.method === 'POST' && pathname === '/api/auth/login') {
      if (!env.DB) return jsonResponse(request, { detail: 'Cloudflare D1 binding (DB) is not configured.' }, 503);
      const body = await readJsonBody(request);
      if (!body) return jsonResponse(request, { detail: 'Invalid JSON request body.' }, 400);
      const res = await loginUser(env.DB, body);
      if (res.error) return jsonResponse(request, { detail: res.error }, res.status);
      return jsonResponse(request, res.data, res.status, {
        'Set-Cookie': buildSessionCookieHeader(res.data.session_token, request),
      });
    }

    if (request.method === 'POST' && pathname === '/api/auth/logout') {
      if (env.DB) {
        await logoutSession(request, env.DB).catch(() => {});
      }
      return jsonResponse(
        request,
        { ok: true },
        200,
        { 'Set-Cookie': clearSessionCookieHeader(request) }
      );
    }

    if (request.method === 'GET' && pathname === '/api/auth/providers') {
      return jsonResponse(request, {
        google: { enabled: isGoogleOAuthConfigured(env) },
        password: { enabled: true },
      });
    }

    if (request.method === 'GET' && pathname === '/api/auth/google/start') {
      return startGoogleOAuth(request, env);
    }

    if (request.method === 'GET' && pathname === '/api/auth/google/callback') {
      return handleGoogleOAuthCallback(request, env);
    }

    if (request.method === 'POST' && pathname === '/api/auth/google/exchange') {
      if (!env.DB) return jsonResponse(request, { detail: 'Cloudflare D1 binding (DB) is not configured.' }, 503);
      const body = await readJsonBody(request);
      if (!body) return jsonResponse(request, { detail: 'Invalid JSON request body.' }, 400);
      const res = await exchangeGoogleOAuthTicket(env.DB, body.ticket);
      if (res.error) return jsonResponse(request, { detail: res.error }, res.status);
      return jsonResponse(request, res.data, res.status, {
        'Set-Cookie': buildSessionCookieHeader(res.data.session_token, request),
      });
    }

    if (request.method === 'GET' && pathname === '/api/auth/me') {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      const { auth } = authCheck;
      return jsonResponse(request, {
        authenticated: true,
        user: auth.user,
        businesses: auth.businesses,
        active_business: auth.activeBusiness,
        expires_at: auth.expiresAt,
      });
    }

    // -------------------------------------------------------------------------
    // Public Health, Metadata, Baseline Analytics, and Knowledge Base RAG
    // -------------------------------------------------------------------------
    if (request.method === 'GET' && pathname === '/api/health') {
      const [chatChunks, session] = await Promise.all([
        getVectorCount(env),
        env.DB ? resolveSession(request, env.DB).catch(() => null) : Promise.resolve(null),
      ]);

      let dbConnected = false;
      if (env.DB) {
        try {
          await ensureSchema(env.DB);
          await env.DB.prepare('SELECT 1').first();
          dbConnected = true;
        } catch {
          dbConnected = false;
        }
      }

      return jsonResponse(request, {
        ...snapshot.health,
        authenticated: Boolean(session),
        db_connected: dbConnected,
        db_provider: 'Cloudflare D1',
        runtime: 'Cloudflare Worker',
        vector_store: 'Cloudflare Vectorize',
        chat_available: Boolean(env.GROQ_API_KEY) && Boolean(env.VECTORIZE) && Boolean(env.AI),
        chat_chunks: chatChunks,
        google_auth_enabled: isGoogleOAuthConfigured(env),
      });
    }

    if (request.method === 'GET' && pathname === '/api/metadata') {
      return jsonResponse(request, {
        ...snapshot.metadata,
        waste_reasons: WASTE_REASONS,
        donation_options: DONATION_OPTIONS,
      });
    }

    if (request.method === 'GET' && pathname === '/api/analytics') {
      const filters = {
        business_type: searchParams.get('business_type') || undefined,
        food_category: searchParams.get('food_category') || undefined,
        weather: searchParams.get('weather') || undefined,
        promotion: searchParams.get('promotion') || undefined,
        waste_level: searchParams.get('waste_level') || undefined,
      };
      const scopeMode = searchParams.get('scope') === 'live' ? 'live' : 'combined';
      const requestedBizId = searchParams.get('business_id') || null;
      const session = env.DB ? await resolveSession(request, env.DB).catch(() => null) : null;

      if (!session) {
        if (scopeMode === 'live' || requestedBizId) {
          return jsonResponse(request, { detail: 'Authentication required to filter live business records.' }, 401);
        }
        return jsonResponse(request, computeAnalytics(filters, [], { includeBaseline: true }));
      }

      const scope = resolveAuthorizedBusinessScope(session, requestedBizId);
      if (scope.error) return jsonResponse(request, { detail: scope.error }, scope.status);

      const liveLogs = await listLiveInventoryForBusinesses(env.DB, scope.businessIds, 500);
      return jsonResponse(
        request,
        computeAnalytics(filters, liveLogs, { includeBaseline: scopeMode !== 'live' })
      );
    }

    if (request.method === 'GET' && pathname === '/api/chat/status') {
      const status = await getChatStatus(env);
      return jsonResponse(request, status);
    }

    if (request.method === 'POST' && pathname === '/api/chat') {
      const body = await readJsonBody(request);
      if (!body) return jsonResponse(request, { detail: 'Invalid JSON request body.' }, 400);
      const result = await handleChat(body, env);
      return jsonResponse(request, result.body, result.status);
    }

    // -------------------------------------------------------------------------
    // Protected Business Profile & Team Association Routes
    // -------------------------------------------------------------------------
    if (request.method === 'GET' && pathname === '/api/businesses') {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      const { auth } = authCheck;
      return jsonResponse(request, {
        businesses: auth.businesses,
        active_business: auth.activeBusiness,
      });
    }

    if (request.method === 'POST' && pathname === '/api/businesses') {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      const body = await readJsonBody(request);
      if (!body) return jsonResponse(request, { detail: 'Invalid JSON request body.' }, 400);
      const res = await createBusinessProfile(env.DB, authCheck.auth.user.user_id, authCheck.auth.sessionId, body);
      if (res.error) return jsonResponse(request, { detail: res.error }, res.status);
      return jsonResponse(request, res.data, res.status);
    }

    if (request.method === 'POST' && pathname === '/api/businesses/active') {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      const body = await readJsonBody(request);
      if (!body?.business_id) return jsonResponse(request, { detail: 'business_id is required.' }, 422);
      const res = await setActiveBusinessForSession(
        env.DB,
        authCheck.auth.sessionId,
        authCheck.auth.user.user_id,
        body.business_id
      );
      if (res.error) return jsonResponse(request, { detail: res.error }, res.status);
      return jsonResponse(request, res.data, res.status);
    }

    if (request.method === 'POST' && pathname === '/api/businesses/join') {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      const body = await readJsonBody(request);
      if (!body?.invite_code) return jsonResponse(request, { detail: 'invite_code is required.' }, 422);
      const res = await joinBusinessByInviteCode(
        env.DB,
        authCheck.auth.user.user_id,
        authCheck.auth.sessionId,
        body.invite_code
      );
      if (res.error) return jsonResponse(request, { detail: res.error }, res.status);
      return jsonResponse(request, res.data, res.status);
    }

    if (pathname.startsWith('/api/businesses/')) {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      const { auth } = authCheck;

      const rest = pathname.slice('/api/businesses/'.length).split('/').filter(Boolean);
      const businessId = rest[0] ? decodeURIComponent(rest[0]) : '';
      if (!businessId) return jsonResponse(request, { detail: 'business_id is required.' }, 400);

      if (rest.length === 1 && request.method === 'PATCH') {
        const body = await readJsonBody(request);
        if (!body) return jsonResponse(request, { detail: 'Invalid JSON request body.' }, 400);
        const res = await updateBusinessProfile(env.DB, auth.user.user_id, businessId, body);
        if (res.error) return jsonResponse(request, { detail: res.error }, res.status);
        return jsonResponse(request, res.data, res.status);
      }

      if (rest.length === 2 && rest[1] === 'members') {
        if (request.method === 'GET') {
          const res = await listBusinessMembers(env.DB, auth.user.user_id, businessId);
          if (res.error) return jsonResponse(request, { detail: res.error }, res.status);
          return jsonResponse(request, res.data, res.status);
        }
        if (request.method === 'POST') {
          const body = await readJsonBody(request);
          if (!body) return jsonResponse(request, { detail: 'Invalid JSON request body.' }, 400);
          const res = await addBusinessMemberByEmail(env.DB, auth.user.user_id, businessId, body);
          if (res.error) return jsonResponse(request, { detail: res.error }, res.status);
          return jsonResponse(request, res.data, res.status);
        }
      }

      if (rest.length === 3 && rest[1] === 'members' && request.method === 'DELETE') {
        const targetUserId = decodeURIComponent(rest[2]);
        const res = await removeBusinessMember(env.DB, auth.user.user_id, businessId, targetUserId);
        if (res.error) return jsonResponse(request, { detail: res.error }, res.status);
        return jsonResponse(request, res.data, res.status);
      }
    }

    // -------------------------------------------------------------------------
    // Protected Dashboard Route (Live D1 SQL + Authorized Business Scope)
    // -------------------------------------------------------------------------
    if (request.method === 'GET' && pathname === '/api/dashboard') {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      const { auth } = authCheck;

      const requestedBizId = searchParams.get('business_id') || null;
      const scopeMode = searchParams.get('scope') === 'live' ? 'live' : 'combined';
      const scope = resolveAuthorizedBusinessScope(auth, requestedBizId);
      if (scope.error) return jsonResponse(request, { detail: scope.error }, scope.status);

      const [liveLogs, recentPredictions, recentHandovers, liveMetrics] = await Promise.all([
        listLiveInventoryForBusinesses(env.DB, scope.businessIds, 500),
        listPredictionsForBusinesses(env.DB, scope.businessIds, 25),
        listHandoversForBusinesses(env.DB, scope.businessIds, 30),
        queryLiveDashboardMetrics(env.DB, scope.businessIds),
      ]);

      const includeBaseline = scopeMode !== 'live';
      const baselineInventory = includeBaseline ? buildBaselineRecentInventory() : [];
      const aggregated =
        includeBaseline && liveLogs.length === 0
          ? snapshot.dashboard
          : computeAnalytics({}, liveLogs, { includeBaseline });

      return jsonResponse(request, {
        ...snapshot.dashboard,
        ...aggregated,
        recent_inventory: [...liveLogs, ...baselineInventory],
        dataset_meta: computeCombinedDatasetMeta(liveLogs, includeBaseline),
        recent_predictions: recentPredictions,
        recent_handovers: recentHandovers,
        live_metrics: liveMetrics,
        db_status: liveMetrics,
        business_scope: {
          mode: scope.scopeMode,
          data_scope: scopeMode,
          business_ids: scope.businessIds,
          active_business: scope.activeBusiness,
        },
      });
    }

    // -------------------------------------------------------------------------
    // Protected Inventory CRUD (Authorized Business Ownership Enforced)
    // -------------------------------------------------------------------------
    if (request.method === 'GET' && pathname === '/api/inventory') {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      const { auth } = authCheck;

      const requestedBizId = searchParams.get('business_id') || null;
      const scope = resolveAuthorizedBusinessScope(auth, requestedBizId);
      if (scope.error) return jsonResponse(request, { detail: scope.error }, scope.status);

      const source = searchParams.get('source') || 'live';
      const limit = Math.min(500, Math.max(1, Number(searchParams.get('limit') || 250)));
      const liveLogs = await listLiveInventoryForBusinesses(env.DB, scope.businessIds, limit);

      if (source === 'all') {
        return jsonResponse(request, {
          logs: [...liveLogs, ...buildBaselineRecentInventory()],
          total_live: liveLogs.length,
        });
      }
      return jsonResponse(request, {
        logs: liveLogs,
        total_live: liveLogs.length,
      });
    }

    if (request.method === 'POST' && pathname === '/api/inventory') {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      const body = await readJsonBody(request);
      if (!body) return jsonResponse(request, { detail: 'Invalid JSON request body.' }, 400);

      const bizCheck = resolveWriteBusinessId(authCheck.auth, body.business_id);
      if (bizCheck.error) return jsonResponse(request, { detail: bizCheck.error }, bizCheck.status);

      const res = await createInventoryLogForBusiness(env.DB, authCheck.auth, bizCheck.businessId, body);
      if (res.error) return jsonResponse(request, { detail: res.error }, res.status);
      return jsonResponse(request, res.data, res.status);
    }

    if (pathname.startsWith('/api/inventory/')) {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      const id = decodeURIComponent(pathname.slice('/api/inventory/'.length)).trim();
      if (!id) return jsonResponse(request, { detail: 'Inventory record ID is required.' }, 400);

      if (request.method === 'PATCH') {
        const body = await readJsonBody(request);
        if (!body) return jsonResponse(request, { detail: 'Invalid JSON request body.' }, 400);
        const res = await updateInventoryLogForUser(env.DB, authCheck.auth, id, body);
        if (res.error) return jsonResponse(request, { detail: res.error }, res.status);
        return jsonResponse(request, res.data, res.status);
      }

      if (request.method === 'DELETE') {
        const res = await deleteInventoryLogForUser(env.DB, authCheck.auth, id);
        if (res.error) return jsonResponse(request, { detail: res.error }, res.status);
        return jsonResponse(request, res.data, res.status);
      }
    }

    // -------------------------------------------------------------------------
    // Protected SVR Predictions (Persisted per Authorized Business)
    // -------------------------------------------------------------------------
    if (request.method === 'POST' && pathname === '/api/predict') {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      const body = await readJsonBody(request);
      if (!body) return jsonResponse(request, { detail: 'Invalid JSON request body.' }, 400);

      const bizCheck = resolveWriteBusinessId(authCheck.auth, body.business_id);
      if (bizCheck.error) return jsonResponse(request, { detail: bizCheck.error }, bizCheck.status);

      const result = runPrediction(body);
      if (result.error) return jsonResponse(request, { detail: result.error }, 422);

      const saved = await savePredictionForBusiness(env.DB, authCheck.auth, bizCheck.businessId, result.data);
      if (saved.error) return jsonResponse(request, { detail: saved.error }, saved.status);
      return jsonResponse(request, saved.data, 200);
    }

    if (request.method === 'GET' && pathname === '/api/predictions') {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      const scope = resolveAuthorizedBusinessScope(authCheck.auth, searchParams.get('business_id') || null);
      if (scope.error) return jsonResponse(request, { detail: scope.error }, scope.status);

      const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 25)));
      const predictions = await listPredictionsForBusinesses(env.DB, scope.businessIds, limit);
      return jsonResponse(request, { predictions });
    }

    if (request.method === 'DELETE' && pathname.startsWith('/api/predictions/')) {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      const predictionId = decodeURIComponent(pathname.slice('/api/predictions/'.length)).trim();
      if (!predictionId) return jsonResponse(request, { detail: 'Prediction ID is required.' }, 400);

      const res = await deletePredictionForUser(env.DB, authCheck.auth, predictionId);
      if (res.error) return jsonResponse(request, { detail: res.error }, res.status);
      return jsonResponse(request, res.data, res.status);
    }

    // -------------------------------------------------------------------------
    // Protected Donation Advisory & Persisted Handovers
    // -------------------------------------------------------------------------
    if (request.method === 'POST' && pathname === '/api/advisory') {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      const body = await readJsonBody(request);
      if (!body) return jsonResponse(request, { detail: 'Invalid JSON request body.' }, 400);
      const result = buildDonationAdvisory(body);
      if (result.error) return jsonResponse(request, { detail: result.error }, 422);
      return jsonResponse(request, result.data);
    }

    if (request.method === 'GET' && pathname === '/api/advisory/handovers') {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      const scope = resolveAuthorizedBusinessScope(authCheck.auth, searchParams.get('business_id') || null);
      if (scope.error) return jsonResponse(request, { detail: scope.error }, scope.status);

      const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 50)));
      const handovers = await listHandoversForBusinesses(env.DB, scope.businessIds, limit);
      return jsonResponse(request, { handovers });
    }

    if (request.method === 'POST' && pathname === '/api/advisory/handovers') {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      const body = await readJsonBody(request);
      if (!body) return jsonResponse(request, { detail: 'Invalid JSON request body.' }, 400);

      const bizCheck = resolveWriteBusinessId(authCheck.auth, body.business_id);
      if (bizCheck.error) return jsonResponse(request, { detail: bizCheck.error }, bizCheck.status);

      const res = await createHandoverForBusiness(env.DB, authCheck.auth, bizCheck.businessId, body);
      if (res.error) return jsonResponse(request, { detail: res.error }, res.status);
      return jsonResponse(request, res.data, res.status);
    }

    if (pathname.startsWith('/api/advisory/handovers/')) {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      const handoverId = decodeURIComponent(pathname.slice('/api/advisory/handovers/'.length)).trim();
      if (!handoverId) return jsonResponse(request, { detail: 'Handover ID is required.' }, 400);

      if (request.method === 'PATCH') {
        const body = await readJsonBody(request);
        if (!body) return jsonResponse(request, { detail: 'Invalid JSON request body.' }, 400);
        const res = await updateHandoverForUser(env.DB, authCheck.auth, handoverId, body);
        if (res.error) return jsonResponse(request, { detail: res.error }, res.status);
        return jsonResponse(request, res.data, res.status);
      }

      if (request.method === 'DELETE') {
        const res = await deleteHandoverForUser(env.DB, authCheck.auth, handoverId);
        if (res.error) return jsonResponse(request, { detail: res.error }, res.status);
        return jsonResponse(request, res.data, res.status);
      }
    }

    // -------------------------------------------------------------------------
    // Protected NGO Discovery & Donation Outreach Log Routes
    // -------------------------------------------------------------------------
    if (request.method === 'GET' && pathname === '/api/ngos/providers') {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      return jsonResponse(request, getNgoProviderCapabilities(env));
    }

    if (request.method === 'GET' && pathname === '/api/ngos/discover') {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;

      const res = await discoverNgos({
        location: searchParams.get('location') || '',
        lat: searchParams.get('lat'),
        lon: searchParams.get('lon'),
        radiusKm: searchParams.get('radius_km') || 25,
        query: searchParams.get('query') || '',
        foodCategory: searchParams.get('food_category') || 'All',
        env,
      });
      if (res.error) return jsonResponse(request, { detail: res.error }, res.status || 422);
      return jsonResponse(request, res.data, 200);
    }

    if (request.method === 'GET' && pathname === '/api/ngos/contact-logs') {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      const scope = resolveAuthorizedBusinessScope(authCheck.auth, searchParams.get('business_id') || null);
      if (scope.error) return jsonResponse(request, { detail: scope.error }, scope.status);

      const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 30)));
      const logs = await listNgoContactLogsForBusinesses(env.DB, scope.businessIds, limit);
      return jsonResponse(request, { logs });
    }

    if (request.method === 'POST' && pathname === '/api/ngos/contact-logs') {
      const authCheck = await requireAuth(request, env);
      if (authCheck.errorResponse) return authCheck.errorResponse;
      const body = await readJsonBody(request);
      if (!body) return jsonResponse(request, { detail: 'Invalid JSON request body.' }, 400);

      const bizCheck = resolveWriteBusinessId(authCheck.auth, body.business_id);
      if (bizCheck.error) return jsonResponse(request, { detail: bizCheck.error }, bizCheck.status);

      const res = await createNgoContactLogForBusiness(env.DB, authCheck.auth, bizCheck.businessId, body);
      if (res.error) return jsonResponse(request, { detail: res.error }, res.status);
      return jsonResponse(request, res.data, res.status);
    }

    return jsonResponse(request, { detail: `Route not found: ${request.method} ${pathname}` }, 404);
  },
};
