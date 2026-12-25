import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, clearStoredSessionToken, setStoredSessionToken } from '../lib/api';
import fallbackSnapshot from '../data/fallbackSnapshot.json';

// Slice contexts so a change in one domain (e.g. chat drawer open/close,
// a silent dashboard refresh) does not re-render every subscribed page.
const AuthContext = createContext(null);
const DataContext = createContext(null);
const ChatContext = createContext(null);
const StatusContext = createContext(null);
const googleTicketExchangeCache = new Map();

export function AppProvider({ children }) {
  const [apiStatus, setApiStatus] = useState('checking'); // 'online' | 'offline' | 'checking'
  const [authStatus, setAuthStatus] = useState('checking'); // 'checking' | 'authenticated' | 'unauthenticated'
  const [googleAuthEnabled, setGoogleAuthEnabled] = useState(null); // null | boolean
  const [user, setUser] = useState(null);
  const [businesses, setBusinesses] = useState([]);
  const [activeBusiness, setActiveBusiness] = useState(null);
  const [businessScopeFilter, setBusinessScopeFilter] = useState(null); // null => activeBusiness, or 'all', or BIZ-xxx
  const [dashboardDataScope, setDashboardDataScope] = useState('combined'); // 'combined' | 'live'

  const [health, setHealth] = useState(fallbackSnapshot.health);
  const [metadata, setMetadata] = useState(fallbackSnapshot.metadata);
  const [dashboardData, setDashboardData] = useState(fallbackSnapshot.dashboard);
  const [recentPredictions, setRecentPredictions] = useState([]);
  const [recentHandovers, setRecentHandovers] = useState([]);
  const [liveMetrics, setLiveMetrics] = useState(null);
  const [dbStatus, setDbStatus] = useState(null);
  const [latestPrediction, setLatestPrediction] = useState(null);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [lastConnectionCheck, setLastConnectionCheck] = useState(null);

  // Shared RAG chatbot state (persists across floating drawer and /chat page)
  const [chatMessages, setChatMessages] = useState([]);
  const [chatStatus, setChatStatus] = useState(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [chatTopK, setChatTopK] = useState(5);

  const authEpochRef = useRef(0);
  const scopeFetchSeqRef = useRef(0);
  const scopeRef = useRef({ businessId: null, dataScope: 'combined' });
  scopeRef.current = {
    businessId: businessScopeFilter || activeBusiness?.business_id || null,
    dataScope: dashboardDataScope,
  };

  const resetPrivateState = useCallback(() => {
    scopeFetchSeqRef.current += 1;
    setUser(null);
    setBusinesses([]);
    setActiveBusiness(null);
    setBusinessScopeFilter(null);
    setDashboardDataScope('combined');
    scopeRef.current = { businessId: null, dataScope: 'combined' };
    setRecentPredictions([]);
    setRecentHandovers([]);
    setLatestPrediction(null);
    setLiveMetrics(null);
    setDbStatus(null);
    setDashboardData(fallbackSnapshot.dashboard);
  }, []);

  const applyDashboardPayload = useCallback((dashRes, healthRes = null) => {
    if (healthRes) {
      setHealth({
        ...fallbackSnapshot.health,
        ...healthRes,
        dataset_meta: dashRes?.dataset_meta || healthRes.dataset_meta || fallbackSnapshot.health.dataset_meta,
      });
    }
    if (!dashRes) return;

    setDashboardData({
      ...fallbackSnapshot.dashboard,
      ...dashRes,
      dataset_meta: dashRes.dataset_meta || fallbackSnapshot.dashboard.dataset_meta,
      test_error_distribution:
        dashRes.test_error_distribution || fallbackSnapshot.dashboard.test_error_distribution,
      tier_donation_stats: dashRes.tier_donation_stats || fallbackSnapshot.dashboard.tier_donation_stats,
      category_reasons: dashRes.category_reasons || fallbackSnapshot.dashboard.category_reasons,
    });

    const preds = Array.isArray(dashRes.recent_predictions) ? dashRes.recent_predictions : [];
    setRecentPredictions(preds);
    setLatestPrediction((prev) =>
      prev && preds.some((p) => p.prediction_id === prev.prediction_id) ? prev : preds[0] || null
    );
    setRecentHandovers(Array.isArray(dashRes.recent_handovers) ? dashRes.recent_handovers : []);
    setLiveMetrics(dashRes.live_metrics || null);
    if (dashRes.db_status || dashRes.live_metrics) {
      setDbStatus(dashRes.db_status || dashRes.live_metrics);
    }
  }, []);

  const fetchScopedDashboard = useCallback(
    async ({ businessId, dataScope, silent = false } = {}) => {
      const seq = (scopeFetchSeqRef.current += 1);
      const startEpoch = authEpochRef.current;
      const targetBiz = businessId ?? scopeRef.current.businessId;
      const targetScope = dataScope ?? scopeRef.current.dataScope;
      if (!silent) setLoadingDashboard(true);
      try {
        const dashRes = await api.getDashboard({
          business_id: targetBiz || undefined,
          scope: targetScope,
        });
        if (authEpochRef.current !== startEpoch || scopeFetchSeqRef.current !== seq) {
          return dashRes;
        }
        applyDashboardPayload(dashRes);
        return dashRes;
      } catch (err) {
        if (err?.status === 401 && authEpochRef.current === startEpoch) {
          clearStoredSessionToken();
          setAuthStatus('unauthenticated');
          resetPrivateState();
        }
        throw err;
      } finally {
        if (!silent && authEpochRef.current === startEpoch && scopeFetchSeqRef.current === seq) {
          setLoadingDashboard(false);
        }
      }
    },
    [applyDashboardPayload, resetPrivateState]
  );

  const refreshAll = useCallback(
    async ({ silent = false } = {}) => {
      const startEpoch = authEpochRef.current;
      if (!silent) {
        setLoadingDashboard(true);
        setApiStatus((prev) => (prev === 'online' ? 'online' : 'checking'));
      }
      try {
        let meAppliedEarly = false;
        const applyMeAuth = (meRes) => {
          if (authEpochRef.current !== startEpoch) return;
          if (meRes?.authenticated && meRes.user) {
            setAuthStatus('authenticated');
            setUser(meRes.user);
            const bizList = Array.isArray(meRes.businesses) ? meRes.businesses : [];
            setBusinesses(bizList);
            const nextActive = meRes.active_business || bizList[0] || null;
            setActiveBusiness(nextActive);
            const effectiveBizId =
              scopeRef.current.businessId === 'all'
                ? 'all'
                : bizList.some((b) => b.business_id === scopeRef.current.businessId)
                  ? scopeRef.current.businessId
                  : nextActive?.business_id || null;
            if (!scopeRef.current.businessId && nextActive) {
              setBusinessScopeFilter(nextActive.business_id);
              scopeRef.current = { ...scopeRef.current, businessId: nextActive.business_id };
            }
            return effectiveBizId;
          }
          if (meRes && meRes.authenticated === false) {
            clearStoredSessionToken();
            setAuthStatus('unauthenticated');
            resetPrivateState();
          }
          return null;
        };

        // Resolve auth status as soon as /api/auth/me answers instead of blocking
        // navbar/route transitions behind health, metadata, and chat status checks.
        const mePromise = api
          .getAuthMe()
          .catch((err) => (err?.status === 401 ? { authenticated: false } : null))
          .then((meRes) => {
            if (meRes?.authenticated && meRes.user) {
              applyMeAuth(meRes);
              meAppliedEarly = true;
            } else if (meRes && meRes.authenticated === false) {
              applyMeAuth(meRes);
              meAppliedEarly = true;
            }
            return meRes;
          });

        const [healthRes, metaRes, chatRes, meRes] = await Promise.all([
          api.getHealth(),
          api.getMetadata(),
          api.getChatStatus().catch(() => null),
          mePromise,
        ]);

        setHealth({
          ...fallbackSnapshot.health,
          ...healthRes,
          dataset_meta: healthRes.dataset_meta || fallbackSnapshot.health.dataset_meta,
        });
        if (typeof healthRes?.google_auth_enabled === 'boolean') {
          setGoogleAuthEnabled(healthRes.google_auth_enabled);
        }
        if (chatRes) setChatStatus(chatRes);
        setMetadata({
          ...fallbackSnapshot.metadata,
          ...metaRes,
        });
        setApiStatus('online');
        setLastConnectionCheck(new Date().toISOString());

        if (authEpochRef.current !== startEpoch) {
          return;
        }

        if (meRes?.authenticated && meRes.user) {
          const effectiveBizId = meAppliedEarly
            ? scopeRef.current.businessId || meRes.active_business?.business_id || meRes.businesses?.[0]?.business_id || null
            : applyMeAuth(meRes);
          const refreshScopeSeq = scopeFetchSeqRef.current;
          const dashRes = await api.getDashboard({
            business_id: effectiveBizId || undefined,
            scope: scopeRef.current.dataScope,
          });
          if (authEpochRef.current !== startEpoch || scopeFetchSeqRef.current !== refreshScopeSeq) {
            return;
          }
          applyDashboardPayload(dashRes, healthRes);
        } else if (!meAppliedEarly) {
          if (meRes && meRes.authenticated === false) {
            clearStoredSessionToken();
          }
          setAuthStatus('unauthenticated');
          resetPrivateState();
        }
      } catch {
        if (!silent) {
          setApiStatus('offline');
          setGoogleAuthEnabled(false);
          if (authEpochRef.current === startEpoch) {
            setAuthStatus('unauthenticated');
            resetPrivateState();
          }
          setHealth(fallbackSnapshot.health);
          setMetadata(fallbackSnapshot.metadata);
          setLastConnectionCheck(new Date().toISOString());
        }
      } finally {
        if (!silent) {
          setLoadingDashboard(false);
        }
      }
    },
    [applyDashboardPayload, resetPrivateState]
  );

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const establishAuthenticatedSession = useCallback(
    async (authPayload) => {
      authEpochRef.current += 1;
      if (authPayload.session_token) {
        setStoredSessionToken(authPayload.session_token);
      }
      const bizList = Array.isArray(authPayload.businesses) ? authPayload.businesses : [];
      const nextActive = authPayload.active_business || bizList[0] || null;
      setUser(authPayload.user);
      setBusinesses(bizList);
      setActiveBusiness(nextActive);
      setBusinessScopeFilter(nextActive?.business_id || null);
      setDashboardDataScope('combined');
      scopeRef.current = { businessId: nextActive?.business_id || null, dataScope: 'combined' };
      setAuthStatus('authenticated');
      setApiStatus('online');
      if (nextActive?.business_id) {
        await fetchScopedDashboard({
          businessId: nextActive.business_id,
          dataScope: 'combined',
          silent: false,
        }).catch(() => {});
      }
      return authPayload;
    },
    [fetchScopedDashboard]
  );

  const signup = useCallback(
    async (payload) => {
      const res = await api.signup(payload);
      return establishAuthenticatedSession(res);
    },
    [establishAuthenticatedSession]
  );

  const login = useCallback(
    async (payload) => {
      const res = await api.login(payload);
      return establishAuthenticatedSession(res);
    },
    [establishAuthenticatedSession]
  );

  const loginWithGoogleTicket = useCallback(
    async (ticket) => {
      const cleanTicket = String(ticket || '').trim();
      if (!cleanTicket) {
        throw new Error('Missing Google sign-in ticket.');
      }
      authEpochRef.current += 1;
      let pending = googleTicketExchangeCache.get(cleanTicket);
      if (!pending) {
        pending = api.exchangeGoogleTicket(cleanTicket).finally(() => {
          window.setTimeout(() => {
            googleTicketExchangeCache.delete(cleanTicket);
          }, 30000);
        });
        googleTicketExchangeCache.set(cleanTicket, pending);
      }
      const res = await pending;
      return establishAuthenticatedSession(res);
    },
    [establishAuthenticatedSession]
  );

  const logout = useCallback(async () => {
    authEpochRef.current += 1;
    try {
      await api.logout();
    } catch {
      // Clear client state even if network call fails
    } finally {
      clearStoredSessionToken();
      setAuthStatus('unauthenticated');
      resetPrivateState();
    }
  }, [resetPrivateState]);

  const switchBusiness = useCallback(
    async (businessId) => {
      if (businessId === 'all') {
        setBusinessScopeFilter('all');
        await fetchScopedDashboard({ businessId: 'all', dataScope: scopeRef.current.dataScope });
        return null;
      }
      const res = await api.setActiveBusiness(businessId);
      setBusinesses(res.businesses || []);
      setActiveBusiness(res.active_business || null);
      setBusinessScopeFilter(businessId);
      await fetchScopedDashboard({ businessId, dataScope: scopeRef.current.dataScope });
      return res;
    },
    [fetchScopedDashboard]
  );

  const changeDashboardDataScope = useCallback(
    async (nextScope) => {
      if (nextScope !== 'combined' && nextScope !== 'live') return;
      const prevScope = scopeRef.current.dataScope;
      if (nextScope === prevScope) return;
      const startEpoch = authEpochRef.current;
      setDashboardDataScope(nextScope);
      scopeRef.current = { ...scopeRef.current, dataScope: nextScope };
      if (authStatus === 'authenticated') {
        const expectedSeq = scopeFetchSeqRef.current + 1;
        try {
          await fetchScopedDashboard({
            businessId: scopeRef.current.businessId,
            dataScope: nextScope,
          });
        } catch (err) {
          if (
            err?.status !== 401 &&
            authEpochRef.current === startEpoch &&
            scopeFetchSeqRef.current === expectedSeq
          ) {
            setDashboardDataScope(prevScope);
            scopeRef.current = { ...scopeRef.current, dataScope: prevScope };
            throw err;
          }
        }
      }
    },
    [authStatus, fetchScopedDashboard]
  );

  const createBusiness = useCallback(
    async (payload) => {
      const res = await api.createBusiness(payload);
      setBusinesses(res.businesses || []);
      setActiveBusiness(res.active_business || res.business || null);
      const nextId = res.active_business?.business_id || res.business?.business_id || null;
      setBusinessScopeFilter(nextId);
      await fetchScopedDashboard({ businessId: nextId, dataScope: scopeRef.current.dataScope });
      return res;
    },
    [fetchScopedDashboard]
  );

  const joinBusiness = useCallback(
    async (inviteCode) => {
      const res = await api.joinBusiness(inviteCode);
      setBusinesses(res.businesses || []);
      setActiveBusiness(res.active_business || res.business || null);
      const nextId = res.active_business?.business_id || res.business?.business_id || null;
      setBusinessScopeFilter(nextId);
      await fetchScopedDashboard({ businessId: nextId, dataScope: scopeRef.current.dataScope });
      return res;
    },
    [fetchScopedDashboard]
  );

  const updateBusiness = useCallback(
    async (businessId, patch) => {
      const res = await api.updateBusiness(businessId, patch);
      const bizList = res.businesses || [];
      setBusinesses(bizList);
      setActiveBusiness((prev) =>
        prev?.business_id === businessId ? res.business || bizList.find((b) => b.business_id === businessId) : prev
      );
      return res;
    },
    []
  );

  const recordPrediction = useCallback(
    (prediction) => {
      setLatestPrediction(prediction);
      setRecentPredictions((prev) =>
        [prediction, ...prev.filter((p) => p.prediction_id !== prediction.prediction_id)].slice(0, 25)
      );
      if (authStatus === 'authenticated') {
        fetchScopedDashboard({ silent: true }).catch(() => {});
      }
    },
    [authStatus, fetchScopedDashboard]
  );

  const createInventoryLog = useCallback(
    async (payload) => {
      const created = await api.createInventoryLog({
        ...payload,
        business_id: payload.business_id || activeBusiness?.business_id,
      });
      await fetchScopedDashboard({ silent: true });
      return created;
    },
    [activeBusiness, fetchScopedDashboard]
  );

  const updateInventoryLog = useCallback(
    async (id, patch) => {
      const updated = await api.updateInventoryLog(id, patch);
      await fetchScopedDashboard({ silent: true });
      return updated;
    },
    [fetchScopedDashboard]
  );

  const deleteInventoryLog = useCallback(
    async (id) => {
      const res = await api.deleteInventoryLog(id);
      await fetchScopedDashboard({ silent: true });
      return res;
    },
    [fetchScopedDashboard]
  );

  const deletePrediction = useCallback(
    async (predictionId) => {
      const res = await api.deletePrediction(predictionId);
      setRecentPredictions((prev) => prev.filter((p) => p.prediction_id !== predictionId));
      await fetchScopedDashboard({ silent: true });
      return res;
    },
    [fetchScopedDashboard]
  );

  const saveHandover = useCallback(
    async (payload, handoverId = null) => {
      const saved = handoverId
        ? await api.updateHandover(handoverId, payload)
        : await api.createHandover({
            ...payload,
            business_id: payload.business_id || activeBusiness?.business_id,
          });
      setRecentHandovers((prev) =>
        [saved, ...prev.filter((h) => h.handover_id !== saved.handover_id)].slice(0, 50)
      );
      await fetchScopedDashboard({ silent: true });
      return saved;
    },
    [activeBusiness, fetchScopedDashboard]
  );

  const deleteHandover = useCallback(
    async (handoverId) => {
      const res = await api.deleteHandover(handoverId);
      setRecentHandovers((prev) => prev.filter((h) => h.handover_id !== handoverId));
      await fetchScopedDashboard({ silent: true });
      return res;
    },
    [fetchScopedDashboard]
  );

  const refreshChatStatus = useCallback(async () => {
    try {
      const status = await api.getChatStatus();
      setChatStatus(status);
      return status;
    } catch {
      return null;
    }
  }, []);

  const sendChatMessage = useCallback(
    async (rawQuery, overrideTopK) => {
      const query = String(rawQuery || '').trim();
      if (!query || chatLoading) return null;

      const userEntry = {
        id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        content: query,
        createdAt: new Date().toISOString(),
      };

      setChatMessages((prev) => [...prev, userEntry]);
      setChatLoading(true);

      const effectiveTopK = overrideTopK ?? chatTopK;
      try {
        const res = await api.sendChatMessage(query, effectiveTopK);
        const assistantEntry = {
          id: `ast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          role: 'assistant',
          content: res.answer || 'No response returned.',
          sources: Array.isArray(res.sources) ? res.sources : [],
          model: res.model,
          topK: res.top_k ?? effectiveTopK,
          createdAt: res.created_at || new Date().toISOString(),
        };
        setChatMessages((prev) => [...prev, assistantEntry]);
        setApiStatus('online');
        refreshChatStatus();
        return assistantEntry;
      } catch (err) {
        const errMsg =
          err?.message || 'Unable to reach the assistant right now. Please retry once your connection is restored.';
        const errorEntry = {
          id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          role: 'assistant',
          isError: true,
          retryQuery: query,
          content: errMsg,
          sources: [],
          createdAt: new Date().toISOString(),
        };
        setChatMessages((prev) => [...prev, errorEntry]);
        return null;
      } finally {
        setChatLoading(false);
      }
    },
    [chatLoading, chatTopK, refreshChatStatus]
  );

  const clearChatMessages = useCallback(() => {
    setChatMessages([]);
  }, []);

  const statusValue = useMemo(
    () => ({
      apiStatus,
      loadingDashboard,
      lastConnectionCheck,
    }),
    [apiStatus, loadingDashboard, lastConnectionCheck]
  );

  const authValue = useMemo(
    () => ({
      authStatus,
      googleAuthEnabled,
      user,
      businesses,
      activeBusiness,
      businessScopeFilter: businessScopeFilter || activeBusiness?.business_id || null,
      signup,
      login,
      loginWithGoogleTicket,
      logout,
      switchBusiness,
      createBusiness,
      joinBusiness,
      updateBusiness,
    }),
    [
      authStatus,
      googleAuthEnabled,
      user,
      businesses,
      activeBusiness,
      businessScopeFilter,
      signup,
      login,
      loginWithGoogleTicket,
      logout,
      switchBusiness,
      createBusiness,
      joinBusiness,
      updateBusiness,
    ]
  );

  const dataValue = useMemo(
    () => ({
      dashboardDataScope,
      health,
      metadata,
      dashboardData,
      recentPredictions,
      recentHandovers,
      liveMetrics,
      dbStatus,
      latestPrediction,
      changeDashboardDataScope,
      fetchScopedDashboard,
      recordPrediction,
      createInventoryLog,
      updateInventoryLog,
      deleteInventoryLog,
      deletePrediction,
      saveHandover,
      deleteHandover,
      refreshAll,
    }),
    [
      dashboardDataScope,
      health,
      metadata,
      dashboardData,
      recentPredictions,
      recentHandovers,
      liveMetrics,
      dbStatus,
      latestPrediction,
      changeDashboardDataScope,
      fetchScopedDashboard,
      recordPrediction,
      createInventoryLog,
      updateInventoryLog,
      deleteInventoryLog,
      deletePrediction,
      saveHandover,
      deleteHandover,
      refreshAll,
    ]
  );

  const chatValue = useMemo(
    () => ({
      chatMessages,
      chatStatus,
      chatLoading,
      chatDrawerOpen,
      setChatDrawerOpen,
      chatTopK,
      setChatTopK,
      sendChatMessage,
      clearChatMessages,
      refreshChatStatus,
    }),
    [chatMessages, chatStatus, chatLoading, chatDrawerOpen, chatTopK, sendChatMessage, clearChatMessages, refreshChatStatus]
  );

  return (
    <AuthContext.Provider value={authValue}>
      <DataContext.Provider value={dataValue}>
        <ChatContext.Provider value={chatValue}>
          <StatusContext.Provider value={statusValue}>{children}</StatusContext.Provider>
        </ChatContext.Provider>
      </DataContext.Provider>
    </AuthContext.Provider>
  );
}

function useScopedContext(ctx, hookName) {
  const value = useContext(ctx);
  if (!value) throw new Error(`${hookName} must be used within AppProvider`);
  return value;
}

export function useAuthState() {
  return useScopedContext(AuthContext, 'useAuthState');
}

export function useDataState() {
  return useScopedContext(DataContext, 'useDataState');
}

export function useChatState() {
  return useScopedContext(ChatContext, 'useChatState');
}

export function useStatusState() {
  return useScopedContext(StatusContext, 'useStatusState');
}

/** Full merged state (backwards compatible) — subscribes to every slice. */
export function useAppState() {
  const auth = useContext(AuthContext);
  const data = useContext(DataContext);
  const chat = useContext(ChatContext);
  const status = useContext(StatusContext);
  const merged = useMemo(
    () => ({ ...status, ...auth, ...data, ...chat }),
    [status, auth, data, chat]
  );
  if (!auth || !data || !chat || !status) throw new Error('useAppState must be used within AppProvider');
  return merged;
}
