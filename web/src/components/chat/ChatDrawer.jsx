import { lazy, Suspense, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Loader2, Maximize2, MessageSquareText, Trash2, X } from 'lucide-react';
import { useChatState, useStatusState } from '../../context/AppContext';
import { EASE_GENTLE } from '../../lib/motion';

const loadChatInterface = () => import('./ChatInterface');
const ChatInterface = lazy(() => loadChatInterface().then((m) => ({ default: m.ChatInterface })));

export function ChatDrawer() {
  const { pathname } = useLocation();
  const prefersReduced = useReducedMotion();
  const { apiStatus } = useStatusState();
  const { chatDrawerOpen, setChatDrawerOpen, chatMessages, chatLoading, clearChatMessages } = useChatState();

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
    <div className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom,0px))] z-50 sm:right-6 sm:bottom-6">
      <AnimatePresence initial={false}>
        {chatDrawerOpen && (
          <motion.section
            key="chat-drawer-panel"
            role="dialog"
            aria-label="Verdant Knowledge Assistant"
            style={{ transformOrigin: 'bottom right' }}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.92 }}
            animate={
              prefersReduced
                ? { opacity: 1, transition: { duration: 0.15 } }
                : { opacity: 1, y: 0, scale: 1, transition: { duration: 0.32, ease: EASE_GENTLE } }
            }
            exit={
              prefersReduced
                ? { opacity: 0, transition: { duration: 0.12 } }
                : { opacity: 0, y: 16, scale: 0.93, transition: { duration: 0.24, ease: [0.4, 0, 0.2, 1] } }
            }
            className="mb-3 flex h-[min(640px,calc(100dvh-6rem))] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-[#C6FA32]/28 bg-[#0E120A] shadow-[0_24px_64px_rgba(0,0,0,0.75)] will-change-transform sm:w-[430px]"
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
                          apiStatus === 'online'
                            ? 'verdant-live-dot bg-[#C6FA32] text-[#C6FA32]'
                            : 'bg-[#E8B931]'
                        }`}
                        aria-hidden="true"
                      />
                      {apiStatus === 'online' ? 'Online' : 'Offline'}
                    </span>
                  </div>
                  <p className="truncate font-tech text-[10.5px] text-[#8C9580]">
                    Food Safety &amp; Waste Guide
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
          onMouseEnter={() => { loadChatInterface(); }}
          onFocus={() => { loadChatInterface(); }}
          onTouchStart={() => { loadChatInterface(); }}
          aria-expanded={chatDrawerOpen}
          aria-label={chatDrawerOpen ? 'Minimize knowledge assistant' : 'Open knowledge assistant'}
          className="verdant-cta-glow group inline-flex h-12 w-12 transform-gpu items-center justify-center gap-2.5 rounded-full border border-[#C6FA32]/45 bg-[#11150C]/95 p-0 text-[12.5px] font-semibold text-[#F4F6EF] shadow-[0_14px_34px_rgba(0,0,0,0.65)] backdrop-blur-md transition-[transform,border-color,background-color,color] duration-200 hover:border-[#C6FA32] hover:bg-[#161C0F] hover:text-[#C6FA32] active:scale-[0.97] sm:h-auto sm:min-h-[46px] sm:w-auto sm:px-4 sm:py-2.5"
        >
          <span className="relative flex h-7 w-7 items-center justify-center rounded-full bg-[#C6FA32] text-[#080A07] transition-transform duration-200 group-hover:scale-105 sm:h-6 sm:w-6">
            {!chatDrawerOpen && !prefersReduced && (
              <span aria-hidden="true" className="pointer-events-none hidden sm:contents">
                <span className="verdant-live-dot absolute inset-0 text-[#C6FA32]" />
              </span>
            )}
            {chatDrawerOpen ? (
              <X className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <MessageSquareText className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
            )}
          </span>
          <span className="hidden sm:inline">{chatDrawerOpen ? 'Close Assistant' : 'Ask Verdant AI'}</span>
          {chatMessages.length > 0 && !chatDrawerOpen && (
            <span className="hidden rounded-full bg-[#C6FA32]/15 px-2 py-0.5 font-tech text-[10.5px] text-[#C6FA32] tabular-nums sm:inline">
              {chatMessages.filter((m) => m.role === 'user').length}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
