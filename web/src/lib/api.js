const API_BASE = import.meta.env.VITE_API_URL || '';
const DEFAULT_TIMEOUT_MS = 10000;
const CHAT_TIMEOUT_MS = 25000;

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

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      headers: {
        'Content-Type': 'application/json',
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

export const api = {
  getHealth: () => request('/api/health'),
  getMetadata: () => request('/api/metadata'),
  getDashboard: () => request('/api/dashboard'),
  getAnalytics: (filters = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, val]) => {
      if (val && val !== 'All') params.set(key, val);
    });
    const qs = params.toString();
    return request(`/api/analytics${qs ? `?${qs}` : ''}`);
  },
  predictWaste: (payload) =>
    request('/api/predict', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  evaluateAdvisory: (payload) =>
    request('/api/advisory', {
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
