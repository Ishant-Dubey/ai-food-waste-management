const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const DEFAULT_TIMEOUT_MS = 10000;
const CHAT_TIMEOUT_MS = 25000;
const SESSION_TOKEN_STORAGE_KEY = 'verdant_session_token';

export function getStoredSessionToken() {
  try {
    return window.localStorage.getItem(SESSION_TOKEN_STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

export function setStoredSessionToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function clearStoredSessionToken() {
  setStoredSessionToken(null);
}

async function request(path, options = {}) {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, headers, signal: externalSignal, ...fetchOptions } = options;
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timerId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const token = getStoredSessionToken();
  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
        ...(headers || {}),
      },
      signal: controller.signal,
      ...fetchOptions,
    });
  } catch (err) {
    if (timedOut) {
      const timeoutErr = new Error('Backend request timed out.');
      timeoutErr.status = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    window.clearTimeout(timerId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }

  const contentType = response.headers.get('content-type') || '';

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    if (contentType.includes('application/json')) {
      try {
        const payload = await response.json();
        if (payload?.detail) {
          detail = typeof payload.detail === 'string' ? payload.detail : JSON.stringify(payload.detail);
        }
      } catch {
        // ignore invalid JSON error body
      }
    }
    const err = new Error(detail);
    err.status = response.status;
    throw err;
  }

  if (!contentType.includes('application/json')) {
    const err = new Error('Live backend API is unavailable in static frontend mode.');
    err.status = 503;
    throw err;
  }

  return response.json();
}

export function buildGoogleAuthStartUrl({
  mode = 'login',
  redirect = '/dashboard',
  frontendOrigin = typeof window !== 'undefined' ? window.location.origin : '',
} = {}) {
  const params = new URLSearchParams();
  if (mode === 'signup') params.set('mode', 'signup');
  if (redirect) params.set('redirect', redirect);
  if (frontendOrigin) params.set('frontend_origin', frontendOrigin);
  return `${API_BASE}/api/auth/google/start?${params.toString()}`;
}

export const api = {
  // Authentication & sessions
  getAuthProviders: () => request('/api/auth/providers'),
  exchangeGoogleTicket: (ticket) =>
    request('/api/auth/google/exchange', {
      method: 'POST',
      body: JSON.stringify({ ticket }),
    }),
  signup: (payload) =>
    request('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () =>
    request('/api/auth/logout', {
      method: 'POST',
    }),
  getAuthMe: () => request('/api/auth/me'),

  // Businesses & team memberships
  getBusinesses: () => request('/api/businesses'),
  createBusiness: (payload) =>
    request('/api/businesses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  joinBusiness: (inviteCode) =>
    request('/api/businesses/join', {
      method: 'POST',
      body: JSON.stringify({ invite_code: inviteCode }),
    }),
  setActiveBusiness: (businessId) =>
    request('/api/businesses/active', {
      method: 'POST',
      body: JSON.stringify({ business_id: businessId }),
    }),
  updateBusiness: (businessId, patch) =>
    request(`/api/businesses/${encodeURIComponent(businessId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  getBusinessMembers: (businessId) =>
    request(`/api/businesses/${encodeURIComponent(businessId)}/members`),
  addBusinessMember: (businessId, payload) =>
    request(`/api/businesses/${encodeURIComponent(businessId)}/members`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  removeBusinessMember: (businessId, userId) =>
    request(`/api/businesses/${encodeURIComponent(businessId)}/members/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    }),

  // Core analytics, predictions, inventory, advisory, RAG
  getHealth: () => request('/api/health'),
  getMetadata: () => request('/api/metadata'),
  getDashboard: ({ business_id, scope } = {}) => {
    const params = new URLSearchParams();
    if (business_id) params.set('business_id', business_id);
    if (scope) params.set('scope', scope);
    const qs = params.toString();
    return request(`/api/dashboard${qs ? `?${qs}` : ''}`);
  },
  getAnalytics: (filters = {}, { business_id, scope } = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, val]) => {
      if (val && val !== 'All') params.set(key, val);
    });
    if (business_id) params.set('business_id', business_id);
    if (scope) params.set('scope', scope);
    const qs = params.toString();
    return request(`/api/analytics${qs ? `?${qs}` : ''}`);
  },
  predictWaste: (payload) =>
    request('/api/predict', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getPredictions: (limit = 25, businessId) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (businessId) params.set('business_id', businessId);
    return request(`/api/predictions?${params.toString()}`);
  },
  deletePrediction: (predictionId) =>
    request(`/api/predictions/${encodeURIComponent(predictionId)}`, {
      method: 'DELETE',
    }),
  getInventory: (source = 'live', limit = 250, businessId) => {
    const params = new URLSearchParams({ source, limit: String(limit) });
    if (businessId) params.set('business_id', businessId);
    return request(`/api/inventory?${params.toString()}`);
  },
  createInventoryLog: (payload) =>
    request('/api/inventory', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateInventoryLog: (id, patch) =>
    request(`/api/inventory/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteInventoryLog: (id) =>
    request(`/api/inventory/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  evaluateAdvisory: (payload) =>
    request('/api/advisory', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getHandovers: (limit = 50, businessId) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (businessId) params.set('business_id', businessId);
    return request(`/api/advisory/handovers?${params.toString()}`);
  },
  createHandover: (payload) =>
    request('/api/advisory/handovers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateHandover: (handoverId, patch) =>
    request(`/api/advisory/handovers/${encodeURIComponent(handoverId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteHandover: (handoverId) =>
    request(`/api/advisory/handovers/${encodeURIComponent(handoverId)}`, {
      method: 'DELETE',
    }),
  getNgoProviders: () => request('/api/ngos/providers'),
  discoverNgos: ({ location, lat, lon, radius_km = 25, query = '', food_category = 'All' } = {}, signal) => {
    const params = new URLSearchParams();
    if (location) params.set('location', location);
    if (lat !== undefined && lat !== null && lat !== '') params.set('lat', String(lat));
    if (lon !== undefined && lon !== null && lon !== '') params.set('lon', String(lon));
    if (radius_km) params.set('radius_km', String(radius_km));
    if (query) params.set('query', query);
    if (food_category && food_category !== 'All') params.set('food_category', food_category);
    return request(`/api/ngos/discover?${params.toString()}`, {
      timeoutMs: 22000,
      signal,
    });
  },
  getNgoContactLogs: (limit = 25, businessId) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (businessId) params.set('business_id', businessId);
    return request(`/api/ngos/contact-logs?${params.toString()}`);
  },
  logNgoContact: (payload) =>
    request('/api/ngos/contact-logs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getChatStatus: () => request('/api/chat/status'),
  sendChatMessage: (query, topK = 5) =>
    request('/api/chat', {
      method: 'POST',
      timeoutMs: CHAT_TIMEOUT_MS,
      body: JSON.stringify({ query, top_k: topK }),
    }),
};
