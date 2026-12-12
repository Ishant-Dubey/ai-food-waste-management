import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import fallbackSnapshot from '../data/fallbackSnapshot.json';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [apiStatus, setApiStatus] = useState('checking'); // 'online' | 'offline' | 'checking'
  const [health, setHealth] = useState(fallbackSnapshot.health);
  const [metadata, setMetadata] = useState(fallbackSnapshot.metadata);
  const [dashboardData, setDashboardData] = useState(fallbackSnapshot.dashboard);
  const [recentPredictions, setRecentPredictions] = useState([]);
  const [latestPrediction, setLatestPrediction] = useState(null);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [lastConnectionCheck, setLastConnectionCheck] = useState(null);

  // Shared RAG chatbot state (persists across floating drawer and /chat page)
  const [chatMessages, setChatMessages] = useState([]);
  const [chatStatus, setChatStatus] = useState(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [chatTopK, setChatTopK] = useState(5);

  const refreshAll = useCallback(async () => {
    setLoadingDashboard(true);
    setApiStatus((prev) => (prev === 'online' ? 'online' : 'checking'));
    try {
      const [healthRes, metaRes, dashRes, chatRes] = await Promise.all([
        api.getHealth(),
        api.getMetadata(),
        api.getDashboard(),
        api.getChatStatus().catch(() => null),
      ]);
      setHealth({
        ...fallbackSnapshot.health,
        ...healthRes,
        dataset_meta: healthRes.dataset_meta || fallbackSnapshot.health.dataset_meta,
      });
      if (chatRes) {
        setChatStatus(chatRes);
      }
      setMetadata(metaRes);
      setDashboardData({
        ...fallbackSnapshot.dashboard,
        ...dashRes,
        dataset_meta: dashRes.dataset_meta || fallbackSnapshot.dashboard.dataset_meta,
        test_error_distribution:
          dashRes.test_error_distribution || fallbackSnapshot.dashboard.test_error_distribution,
        tier_donation_stats: dashRes.tier_donation_stats || fallbackSnapshot.dashboard.tier_donation_stats,
        category_reasons: dashRes.category_reasons || fallbackSnapshot.dashboard.category_reasons,
      });
      if (Array.isArray(dashRes.recent_predictions) && dashRes.recent_predictions.length > 0) {
        setRecentPredictions(dashRes.recent_predictions);
        setLatestPrediction((prev) => prev || dashRes.recent_predictions[0]);
      }
      setApiStatus('online');
      setLastConnectionCheck(new Date().toISOString());
    } catch {
      setApiStatus('offline');
      setHealth(fallbackSnapshot.health);
      setMetadata(fallbackSnapshot.metadata);
      setDashboardData(fallbackSnapshot.dashboard);
      setLastConnectionCheck(new Date().toISOString());
    } finally {
      setLoadingDashboard(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const recordPrediction = useCallback((prediction) => {
    setLatestPrediction(prediction);
    setRecentPredictions((prev) =>
      [prediction, ...prev.filter((p) => p.prediction_id !== prediction.prediction_id)].slice(0, 15)
    );
  }, []);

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
          err?.message || 'Unable to reach the RAG chatbot backend. Ensure FastAPI is running on port 8000.';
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

  const contextValue = useMemo(
    () => ({
      apiStatus,
      health,
      metadata,
      dashboardData,
      loadingDashboard,
      recentPredictions,
      latestPrediction,
      lastConnectionCheck,
      recordPrediction,
      refreshAll,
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
    [
      apiStatus,
      health,
      metadata,
      dashboardData,
      loadingDashboard,
      recentPredictions,
      latestPrediction,
      lastConnectionCheck,
      recordPrediction,
      refreshAll,
      chatMessages,
      chatStatus,
      chatLoading,
      chatDrawerOpen,
      chatTopK,
      sendChatMessage,
      clearChatMessages,
      refreshChatStatus,
    ]
  );

  return <AppContext.Provider value={contextValue}>{children}</AppContext.Provider>;
}

export function useAppState() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppState must be used within AppProvider');
  return ctx;
}
