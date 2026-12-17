import { Fragment, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  RefreshCw,
  SendHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useChatState, useStatusState } from '../../context/AppContext';
import { EASE_EDITORIAL } from '../../lib/motion';

export const CHAT_STARTER_QUESTIONS = [
  'What are the five keys to safer food?',
  'How can small and medium food businesses reduce food loss during distribution and retail?',
  'What does the UNEP Food Waste Index Report 2024 highlight about household and retail waste?',
  'What food safety practices does FSSAI recommend for handling and preventing waste?',
];

export const KNOWLEDGE_BASE_DOCS = [
  {
    filename: 'five_keys_to_safer_food_manual.pdf',
    title: 'WHO Five Keys to Safer Food Manual',
    topic: 'Core hygiene, separation, cooking & safe temperature rules',
  },
  {
    filename: 'food_waste_index_report_2024.pdf',
    title: 'UNEP Food Waste Index Report 2024',
    topic: 'Global household, food service & retail waste benchmarks',
  },
  {
    filename: 'fssai.pdf',
    title: 'FSSAI Food Safety & Surplus Guidance',
    topic: 'Handling standards, storage compliance & safe redistribution',
  },
  {
    filename:
      'Reducing food loss and waste in the processing, distribution and retail operations of micro, small and medium-sized food processing enterprises.pdf',
    title: 'FAO MSME Food Loss & Waste Reduction Guide',
    topic: 'Processing, cold-chain, distribution & retail loss mitigation',
  },
];

function renderInlineFormatting(text) {
  const parts = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#F5F7F1]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded border border-white/10 bg-white/[0.06] px-1.5 py-0.5 font-tech text-[12px] text-[#C6FA32]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function FormattedAnswer({ content }) {
  const blocks = String(content || '')
    .trim()
    .split(/\n{2,}/);

  return (
    <div className="space-y-2.5 text-[13.5px] leading-relaxed text-[#E4E9DC]">
      {blocks.map((block, bIdx) => {
        const lines = block.split('\n').filter((l) => l.trim().length > 0);
        const headingMatch = lines.length === 1 && lines[0].match(/^#{1,4}\s+(.+)$/);
        if (headingMatch) {
          return (
            <h4 key={bIdx} className="pt-1 font-tech text-xs font-semibold uppercase tracking-wider text-[#C6FA32]">
              {renderInlineFormatting(headingMatch[1])}
            </h4>
          );
        }

        const isOrderedList = lines.length >= 1 && lines.every((l) => /^\s*\d+\.\s+/.test(l));
        const isBulletList = lines.length >= 1 && lines.every((l) => /^\s*[-*•]\s+/.test(l));

        if (isOrderedList) {
          return (
            <ol key={bIdx} className="list-decimal space-y-1.5 pl-5 text-[#E4E9DC]">
              {lines.map((line, lIdx) => (
                <li key={lIdx}>{renderInlineFormatting(line.replace(/^\s*\d+\.\s+/, ''))}</li>
              ))}
            </ol>
          );
        }

        if (isBulletList) {
          return (
            <ul key={bIdx} className="list-disc space-y-1.5 pl-5 text-[#E4E9DC]">
              {lines.map((line, lIdx) => (
                <li key={lIdx}>{renderInlineFormatting(line.replace(/^\s*[-*•]\s+/, ''))}</li>
              ))}
            </ul>
          );
        }

        return (
          <p key={bIdx} className="whitespace-pre-wrap">
            {renderInlineFormatting(block)}
          </p>
        );
      })}
    </div>
  );
}

function SourceCitations({ sources }) {
  const [expanded, setExpanded] = useState(false);
  if (!sources || sources.length === 0) return null;

  return (
    <div className="mt-3 border-t border-white/[0.08] pt-2.5">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.03] px-2.5 py-1 font-tech text-[11px] text-[#B4BCA9] transition hover:border-[#C6FA32]/40 hover:text-[#C6FA32]"
      >
        <BookOpen className="h-3 w-3 text-[#C6FA32]" aria-hidden="true" />
        <span>
          {sources.length} retrieved {sources.length === 1 ? 'source' : 'sources'}
        </span>
        {expanded ? (
          <ChevronUp className="h-3 w-3" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-3 w-3" aria-hidden="true" />
        )}
      </button>

      {expanded && (
        <div className="mt-2.5 space-y-2">
          {sources.map((src, idx) => (
            <div
              key={src.id || idx}
              className="rounded-lg border border-white/[0.08] bg-[#090D06]/45 p-2.5 text-[12px]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex min-w-0 items-center gap-1.5 font-tech text-[11px] text-[#C6FA32]">
                  <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{src.filename}</span>
                </span>
                <span className="font-tech text-[10.5px] tabular-nums text-[#8C9580]">
                  {src.page ? `p. ${src.page}${src.total_pages ? `/${src.total_pages}` : ''}` : 'Chunk'} · dist{' '}
                  {typeof src.distance === 'number' ? src.distance.toFixed(3) : '--'}
                </span>
              </div>
              {src.excerpt && <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#9CA590]">{src.excerpt}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ChatInterface({ variant = 'page', onFirstMessageSent }) {
  const prefersReduced = useReducedMotion();
  const { apiStatus } = useStatusState();
  const { chatMessages, chatLoading, sendChatMessage, clearChatMessages } = useChatState();

  const [input, setInput] = useState('');
  const threadRef = useRef(null);
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const prevMsgCountRef = useRef(chatMessages.length);
  const isDrawer = variant === 'drawer';

  useEffect(() => {
    const addedMessage = chatMessages.length > prevMsgCountRef.current;
    prevMsgCountRef.current = chatMessages.length;

    if (isDrawer) {
      if (threadRef.current) {
        threadRef.current.scrollTo({
          top: threadRef.current.scrollHeight,
          behavior: addedMessage || chatLoading ? 'smooth' : 'auto',
        });
      }
      return;
    }

    if (addedMessage || chatLoading) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [chatMessages, chatLoading, isDrawer]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    if (!input) {
      el.style.height = '44px';
      return;
    }
    el.style.height = '44px';
    const borderPx = Math.max(0, el.offsetHeight - el.clientHeight);
    const nextHeight = Math.min(Math.max(el.scrollHeight + borderPx, 44), 132);
    el.style.height = `${nextHeight}px`;
  }, [input]);

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    const trimmed = input.trim();
    if (!trimmed || chatLoading) return;
    setInput('');
    onFirstMessageSent?.();
    await sendChatMessage(trimmed);
    inputRef.current?.focus();
  };

  const handleStarterClick = async (question) => {
    if (chatLoading) return;
    onFirstMessageSent?.();
    await sendChatMessage(question);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const visibleStarterQuestions = isDrawer ? CHAT_STARTER_QUESTIONS.slice(0, 3) : CHAT_STARTER_QUESTIONS;

  return (
    <div className={`flex flex-1 flex-col ${isDrawer ? 'h-full min-h-0' : ''}`}>
      {/* Message thread */}
      <div
        ref={threadRef}
        className={`flex flex-1 flex-col ${
          isDrawer
            ? chatMessages.length === 0
              ? 'overflow-y-auto overscroll-contain px-3.5 py-3'
              : 'space-y-3.5 overflow-y-auto overscroll-contain px-4 py-4'
            : 'space-y-4 px-5 py-5 sm:px-6'
        }`}
      >
        {chatMessages.length === 0 ? (
          <div className={`flex flex-1 flex-col justify-between ${isDrawer ? 'gap-3' : 'min-h-[260px] gap-5'}`}>
            <div className={`verdant-sub-surface ${isDrawer ? 'p-3.5' : 'p-4 sm:p-5'}`}>
              <div className="flex items-center gap-2 font-tech text-[11px] uppercase tracking-[0.12em] text-[#C6FA32]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Knowledge Assistant Ready</span>
              </div>
              <p
                className={`font-editorial text-[#F5F7F1] ${
                  isDrawer ? 'mt-1.5 text-[19px] leading-snug' : 'mt-2 text-xl sm:text-2xl'
                }`}
              >
                Ask about food safety, <em className="italic text-[#C6FA32]">cold-chain handling,</em> or waste reduction.
              </p>
              <p
                className={`text-[#9CA590] ${
                  isDrawer ? 'mt-1.5 text-[12px] leading-snug' : 'mt-2 text-[13px] leading-relaxed'
                }`}
              >
                Answers are grounded in FSSAI surplus handling rules, WHO food safety manuals, and UNEP food waste guides.
              </p>

              {apiStatus === 'offline' && (
                <div
                  className={`flex items-start gap-2 rounded-lg border border-[#E8B931]/35 bg-[#E8B931]/[0.08] text-[#F2CB57] ${
                    isDrawer ? 'mt-2.5 px-2.5 py-1.5 text-[11.5px]' : 'mt-3 px-3 py-2 text-[12px]'
                  }`}
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    You appear to be offline. Reconnect to ask questions from the food safety guides.
                  </span>
                </div>
              )}
            </div>

            <div>
              <div className={`font-tech text-[11px] uppercase tracking-[0.12em] text-[#8C9580] ${isDrawer ? 'mb-1.5' : 'mb-2.5'}`}>
                Suggested Prompts
              </div>
              <div className={isDrawer ? 'flex flex-col gap-1.5' : 'grid grid-cols-1 gap-2.5 sm:grid-cols-2'}>
                {visibleStarterQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={chatLoading}
                    onClick={() => handleStarterClick(q)}
                    className={`group rounded-xl border border-white/[0.09] bg-[#090D06]/45 text-left leading-snug text-[#D7DDD0] transition hover:border-[#C6FA32]/45 hover:bg-[#161C0F] hover:text-[#F5F7F1] disabled:opacity-50 ${
                      isDrawer ? 'px-3 py-2 text-[12px]' : 'px-3.5 py-2.5 text-[12.5px]'
                    }`}
                  >
                    <span className="line-clamp-2">{q}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            {chatMessages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <motion.div
                  key={msg.id}
                  initial={prefersReduced ? false : { opacity: 0, y: 8, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-4 py-3 sm:max-w-[84%] ${
                      isUser
                        ? 'border border-[#C6FA32]/35 bg-[#C6FA32]/[0.12] text-[#F5F7F1]'
                        : msg.isError
                          ? 'border border-[#E86A50]/40 bg-[#E86A50]/[0.09] text-[#F4D0C8]'
                          : 'border border-white/[0.09] bg-[#090D06]/48 text-[#E4E9DC]'
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-3">
                      <span
                        className={`font-tech text-[10.5px] uppercase tracking-[0.1em] ${
                          isUser ? 'text-[#C6FA32]' : msg.isError ? 'text-[#F08A75]' : 'text-[#9CA590]'
                        }`}
                      >
                        {isUser ? 'You' : msg.isError ? 'Assistant Error' : 'Verdant Assistant'}
                      </span>
                    </div>

                    {isUser ? (
                      <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-[#F5F7F1]">{msg.content}</p>
                    ) : msg.isError ? (
                      <div className="space-y-2.5">
                        <p className="text-[13px] leading-relaxed text-[#F4D0C8]">{msg.content}</p>
                        {msg.retryQuery && (
                          <button
                            type="button"
                            disabled={chatLoading}
                            onClick={() => sendChatMessage(msg.retryQuery)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 font-tech text-[11px] text-[#F4F6EF] transition hover:border-[#C6FA32]/50 hover:text-[#C6FA32]"
                          >
                            <RefreshCw className="h-3 w-3" aria-hidden="true" />
                            <span>Retry</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <>
                        <FormattedAnswer content={msg.content} />
                        <SourceCitations sources={msg.sources} />
                      </>
                    )}
                  </div>
                </motion.div>
              );
            })}

            {chatLoading && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-3 rounded-2xl border border-[#C6FA32]/25 bg-[#090D06]/48 px-4 py-3">
                  <span className="inline-flex items-center gap-1" aria-hidden="true">
                    <span className="verdant-typing-dot h-1.5 w-1.5 rounded-full bg-[#C6FA32]" />
                    <span
                      className="verdant-typing-dot h-1.5 w-1.5 rounded-full bg-[#C6FA32]"
                      style={{ animationDelay: '0.18s' }}
                    />
                    <span
                      className="verdant-typing-dot h-1.5 w-1.5 rounded-full bg-[#C6FA32]"
                      style={{ animationDelay: '0.36s' }}
                    />
                  </span>
                  <span className="font-tech text-xs text-[#C8D0BE]">
                    Searching food safety guides &amp; preparing answer...
                  </span>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className={`shrink-0 border-t border-white/[0.08] bg-[#12170D]/95 ${
          isDrawer
            ? 'p-3'
            : 'sticky bottom-0 z-10 rounded-b-2xl p-4 backdrop-blur-sm sm:px-6'
        }`}
      >
        <div className="flex items-end gap-2">
          <div className="relative flex flex-1">
            <label htmlFor={`chat-input-${variant}`} className="sr-only">
              Ask the food waste and safety knowledge base
            </label>
            <textarea
              id={`chat-input-${variant}`}
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                isDrawer
                  ? 'Ask about food safety, FSSAI, or waste...'
                  : 'Ask about food waste, FSSAI, or safe handling...'
              }
              disabled={chatLoading}
              className="block max-h-[132px] min-h-[44px] w-full flex-1 resize-none overflow-y-auto rounded-xl border border-white/[0.12] bg-[#11150C] px-3.5 py-[11px] text-[13.5px] leading-5 text-[#F4F6EF] placeholder:text-[#848D78] focus:border-[#C6FA32]/60 focus:outline-none disabled:opacity-60"
            />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {!isDrawer && chatMessages.length > 0 && (
              <button
                type="button"
                onClick={clearChatMessages}
                disabled={chatLoading}
                aria-label="Clear chat history"
                title="Clear conversation"
                className="inline-flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.03] px-3 font-tech text-[11px] text-[#9CA590] transition hover:border-white/25 hover:text-[#F4F6EF] disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            )}

            <button
              type="submit"
              disabled={!input.trim() || chatLoading}
              aria-label="Send question"
              className={`inline-flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#C6FA32] px-4 text-xs font-semibold text-[#080A07] transition hover:bg-[#D4FC65] disabled:cursor-not-allowed disabled:opacity-40 ${
                isDrawer ? '' : 'sm:min-w-[82px]'
              }`}
            >
              {chatLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <>
                  <SendHorizontal className="h-4 w-4" aria-hidden="true" />
                  {!isDrawer && <span className="hidden sm:inline">Ask</span>}
                </>
              )}
            </button>
          </div>
        </div>
        <div className="mt-1.5 flex items-center justify-between px-0.5 font-tech text-[10.5px] text-[#848D78]">
          <span>Enter to send · Shift+Enter for new line</span>
          <span>Source-cited answers</span>
        </div>
      </form>
    </div>
  );
}
