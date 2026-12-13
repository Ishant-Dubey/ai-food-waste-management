import { lazy, Suspense, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Loader2, Maximize2, MessageSquareText, Trash2, X } from 'lucide-react';
import { useAppState } from '../../context/AppContext';
import { EASE_EDITORIAL } from '../../lib/motion';

const ChatInterface = lazy(() => import('./ChatInterface').then((m) => ({ default: m.ChatInterface })));

export function ChatDrawer() {
  const { pathname } = useLocation();
  const prefersReduced = useReducedMotion();
  const {
    apiStatus,
    chatDrawerOpen,
    setChatDrawerOpen,
    chatMessages,
    chatLoading,
    clearChatMessages,
  } = useAppState();

  const isChatPage = pathname === '/chat';
  const isAuthRoute = pathname === '/login' || pathname === '/signup';

  useEffect(() => {
    if (!chatDrawerOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setChatDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chatDrawerOpen, setChatDrawerOpen]);

  if (isChatPage || isAuthRoute) return null;

  return (
    <div className="fixed right-4 bottom-4 z-50 sm:right-6 sm:bottom-6">
      <AnimatePresence>
        {chatDrawerOpen && (
          <motion.section
            role="dialog"
            aria-label="Verdant RAG Knowledge Assistant"
            initial={prefersReduced ? false : { opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
            className="mb-3 flex h-[min(600px,calc(100vh-6.5rem))] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-[#C6FA32]/28 bg-[#0E120A] shadow-[0_24px_64px_rgba(0,0,0,0.75)] sm:w-[430px]"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] bg-[#11150C] px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#C6FA32]/35 bg-[#C6FA32]/12 text-[#C6FA32]">
                  <MessageSquareText className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate text-[13.5px] font-semibold text-[#F5F7F1]">Knowledge Assistant</h2>
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-2 py-0.5 font-tech text-[10px] text-[#C8D0BE]">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          apiStatus === 'online' ? 'bg-[#C6FA32]' : 'bg-[#E8B931]'
                        }`}
                        aria-hidden="true"
                      />
                      {apiStatus === 'online' ? 'RAG Live' : 'Offline'}
                    </span>
                  </div>
                  <p className="truncate font-tech text-[10.5px] text-[#8C9580]">
                    Food Safety &amp; Waste Docs · Qwen 3.8
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {chatMessages.length > 0 && (
                  <button
                    type="button"
                    onClick={clearChatMessages}
                    disabled={chatLoading}
                    title="Clear conversation"
                    aria-label="Clear conversation"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#9CA590] transition hover:bg-white/[0.06] hover:text-[#F4F6EF] disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}

                <Link
                  to="/chat"
                  onClick={() => setChatDrawerOpen(false)}
                  title="Open full chat workspace"
                  aria-label="Open full chat workspace"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#9CA590] transition hover:bg-white/[0.06] hover:text-[#C6FA32]"
                >
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>

                <button
                  type="button"
                  onClick={() => setChatDrawerOpen(false)}
                  aria-label="Close assistant drawer"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#9CA590] transition hover:bg-white/[0.06] hover:text-[#F4F6EF]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1">
              <Suspense
                fallback={
                  <div className="flex h-full items-center justify-center gap-2 font-tech text-xs text-[#9CA590]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#C6FA32]" aria-hidden="true" />
                    <span>Loading assistant...</span>
                  </div>
                }
              >
                <ChatInterface variant="drawer" />
              </Suspense>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Floating launcher pill */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setChatDrawerOpen((prev) => !prev)}
          aria-expanded={chatDrawerOpen}
          aria-label={chatDrawerOpen ? 'Minimize knowledge assistant' : 'Open knowledge assistant'}
          className="group inline-flex min-h-[46px] transform-gpu items-center gap-2.5 rounded-full border border-[#C6FA32]/45 bg-[#11150C]/95 px-4 py-2.5 text-[12.5px] font-semibold text-[#F4F6EF] shadow-[0_14px_34px_rgba(0,0,0,0.65)] backdrop-blur-md transition hover:border-[#C6FA32] hover:bg-[#161C0F] hover:text-[#C6FA32]"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#C6FA32] text-[#080A07] transition-transform duration-200 group-hover:scale-105">
            {chatDrawerOpen ? (
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </span>
          <span>{chatDrawerOpen ? 'Close Assistant' : 'Ask Verdant AI'}</span>
          {chatMessages.length > 0 && !chatDrawerOpen && (
            <span className="rounded-full bg-[#C6FA32]/15 px-2 py-0.5 font-tech text-[10.5px] text-[#C6FA32] tabular-nums">
              {chatMessages.filter((m) => m.role === 'user').length}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
