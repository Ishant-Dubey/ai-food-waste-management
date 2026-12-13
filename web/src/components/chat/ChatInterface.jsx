import { Fragment, useEffect, useRef, useState } from 'react';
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
import { useAppState } from '../../context/AppContext';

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
  const parts = String(text).split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#F5F7F1]">
          {part.slice(2, -2)}
        </strong>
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
        const isOrderedList = lines.length > 1 && lines.every((l) => /^\s*\d+\.\s+/.test(l));
        const isBulletList = lines.length > 1 && lines.every((l) => /^\s*[-*•]\s+/.test(l));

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
              className="rounded-lg border border-white/[0.07] bg-[#080A07]/85 p-2.5 text-[12px]"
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
  const {
    apiStatus,
    chatMessages,
    chatStatus,
    chatLoading,
    chatTopK,
    sendChatMessage,
    clearChatMessages,
  } = useAppState();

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

  const chunksCount = chatStatus?.vector_store_chunks ?? 1077;
  const embedModelName = chatStatus?.embedding_model ?? '@cf/baai/bge-small-en-v1.5';
  const activeModelName = chatStatus?.model ?? 'qwen/qwen3.8-27b';

  return (
    <div className={`flex flex-1 flex-col ${isDrawer ? 'h-full min-h-0' : ''}`}>
      {/* Message thread */}
      <div
        ref={threadRef}
        className={`flex-1 ${
          isDrawer
            ? 'space-y-3.5 overflow-y-auto overscroll-contain px-4 py-4'
            : 'space-y-4 px-5 py-5 sm:px-6'
        }`}
      >
        {chatMessages.length === 0 ? (
          <div className="flex h-full min-h-[260px] flex-col justify-between gap-5">
            <div className="rounded-xl border border-white/[0.08] bg-[#0C0F08] p-4 sm:p-5">
              <div className="flex items-center gap-2 font-tech text-[11px] uppercase tracking-[0.12em] text-[#C6FA32]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>RAG Knowledge Base Ready</span>
              </div>
              <p className="mt-2 font-editorial text-xl text-[#F5F7F1] sm:text-2xl">
                Ask about food safety, <em className="italic text-[#C6FA32]">cold-chain handling,</em> or waste reduction.
              </p>
              <p className="mt-2 text-[13px] leading-relaxed text-[#9CA590]">
                Answers are grounded across {chunksCount.toLocaleString('en-US')} indexed document chunks using{' '}
                <span className="font-tech text-[#D7DDD0]">{embedModelName}</span> retrieval and{' '}
                <span className="font-tech text-[#D7DDD0]">{activeModelName}</span> via Groq (top {chatTopK}).
              </p>

              {apiStatus === 'offline' && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#E8B931]/35 bg-[#E8B931]/[0.08] px-3 py-2 text-[12px] text-[#F2CB57]">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Backend API appears offline. Reconnect to the live Edge Worker or local backend to send RAG queries.
                  </span>
                </div>
              )}
            </div>

            <div>
              <div className="mb-2.5 font-tech text-[11px] uppercase tracking-[0.12em] text-[#8C9580]">
                Suggested Prompts
              </div>
              <div className={isDrawer ? 'flex flex-col gap-2' : 'grid grid-cols-1 gap-2.5 sm:grid-cols-2'}>
                {CHAT_STARTER_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={chatLoading}
                    onClick={() => handleStarterClick(q)}
                    className="group rounded-xl border border-white/[0.09] bg-[#11150C] px-3.5 py-2.5 text-left text-[12.5px] leading-snug text-[#D7DDD0] transition hover:border-[#C6FA32]/45 hover:bg-[#161C0F] hover:text-[#F5F7F1] disabled:opacity-50"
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
                <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[90%] rounded-2xl px-4 py-3 sm:max-w-[84%] ${
                      isUser
                        ? 'border border-[#C6FA32]/35 bg-[#C6FA32]/[0.12] text-[#F5F7F1]'
                        : msg.isError
                          ? 'border border-[#E86A50]/40 bg-[#E86A50]/[0.09] text-[#F4D0C8]'
                          : 'border border-white/[0.09] bg-[#0C0F08] text-[#E4E9DC]'
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-3">
                      <span
                        className={`font-tech text-[10.5px] uppercase tracking-[0.1em] ${
                          isUser ? 'text-[#C6FA32]' : msg.isError ? 'text-[#F08A75]' : 'text-[#9CA590]'
                        }`}
                      >
                        {isUser ? 'You' : msg.isError ? 'Assistant Error' : 'Verdant RAG'}
                      </span>
                      {!isUser && !msg.isError && msg.model && (
                        <span className="font-tech text-[10px] text-[#69725F]">{msg.model}</span>
                      )}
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
                </div>
              );
            })}

            {chatLoading && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2.5 rounded-2xl border border-[#C6FA32]/25 bg-[#0C0F08] px-4 py-3">
                  <Loader2 className="h-4 w-4 animate-spin text-[#C6FA32]" aria-hidden="true" />
                  <span className="font-tech text-xs text-[#C8D0BE]">
                    {chatStatus?.warming_up && !chatStatus?.embedding_loaded
                      ? 'Loading embedding model & retrieving chunks...'
                      : `Retrieving top ${chatTopK} chunks & querying Qwen...`}
                  </span>
                </div>
              </div>
            )}
          </>
        )}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className={`shrink-0 border-t border-white/[0.08] bg-[#0B0E08]/95 ${
          isDrawer
            ? 'p-3'
            : 'sticky bottom-0 z-10 rounded-b-2xl p-4 backdrop-blur-sm sm:px-6'
        }`}
      >
        <div className="flex items-end gap-2">
          <div className="relative flex-1">
            <label htmlFor={`chat-input-${variant}`} className="sr-only">
              Ask the food waste and safety knowledge base
            </label>
            <textarea
              id={`chat-input-${variant}`}
              ref={inputRef}
              rows={isDrawer ? 2 : 2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask any question about food waste, FSSAI, or safe handling..."
              disabled={chatLoading}
              className="w-full resize-none rounded-xl border border-white/[0.12] bg-[#11150C] px-3.5 py-2.5 text-[13.5px] text-[#F4F6EF] placeholder:text-[#69725F] focus:border-[#C6FA32]/60 focus:outline-none disabled:opacity-60"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <button
              type="submit"
              disabled={!input.trim() || chatLoading}
              aria-label="Send question"
              className="inline-flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#C6FA32] px-4 text-xs font-semibold text-[#080A07] transition hover:bg-[#D4FC65] disabled:cursor-not-allowed disabled:opacity-40"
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

            {!isDrawer && chatMessages.length > 0 && (
              <button
                type="button"
                onClick={clearChatMessages}
                disabled={chatLoading}
                aria-label="Clear chat history"
                title="Clear conversation"
                className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-white/12 bg-white/[0.03] px-2 font-tech text-[10.5px] text-[#9CA590] transition hover:border-white/25 hover:text-[#F4F6EF] disabled:opacity-40"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            )}
          </div>
        </div>
        <div className="mt-1.5 flex items-center justify-between px-0.5 font-tech text-[10.5px] text-[#69725F]">
          <span>Enter to send · Shift+Enter for new line</span>
          <span>Top {chatTopK} context chunks</span>
        </div>
      </form>
    </div>
  );
}
