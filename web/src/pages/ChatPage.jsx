import { ArrowUpRight, BookOpen, Cpu, Database, FileText, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppState } from '../context/AppContext';
import { OfflineBanner } from '../components/OfflineBanner';
import { PageHeader } from '../components/PageHeader';
import { StatusPill } from '../components/StatusPill';
import { SurfaceCard } from '../components/shared/SurfaceCard';
import {
  CHAT_STARTER_QUESTIONS,
  ChatInterface,
  KNOWLEDGE_BASE_DOCS,
} from '../components/chat/ChatInterface';

export function ChatPage() {
  const { apiStatus, chatStatus, chatTopK, setChatTopK, chatLoading, sendChatMessage } = useAppState();

  const indexedChunks = chatStatus?.vector_store_chunks ?? 1077;
  const activeModel = chatStatus?.model ?? 'qwen/qwen3.8-27b';
  const embedModel = chatStatus?.embedding_model ?? '@cf/baai/bge-small-en-v1.5';
  const vectorStoreName =
    chatStatus?.vector_store ?? (embedModel.includes('MiniLM') ? 'ChromaDB' : 'Cloudflare Vectorize');

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <OfflineBanner
        contextLabel="RAG Chatbot requires live Worker + Groq API connectivity"
        liveOnlyNote="Knowledge base retrieval and Qwen 3.8 answers require the live backend (/api/chat) and GROQ_API_KEY."
      />

      <PageHeader
        eyebrow="RAG Knowledge Copilot"
        title="Food Safety & Waste"
        accent="Assistant"
        description={`Query the indexed food waste, FSSAI surplus handling, and WHO food safety PDF knowledge base using semantic ${vectorStoreName} retrieval and Groq-hosted Qwen inference.`}
        rightSlot={
          <div className="flex flex-wrap items-center gap-2.5">
            <StatusPill status={apiStatus === 'online' ? 'limeOutline' : 'amber'}>
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  apiStatus === 'online' ? 'bg-[#C6FA32]' : 'bg-[#E8B931]'
                }`}
                aria-hidden="true"
              />
              {apiStatus === 'online' ? 'RAG Pipeline Live' : 'Backend Offline'}
            </StatusPill>
            <Link
              to="/predict"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-1.5 font-tech text-xs text-[#E4E9DC] transition hover:border-[#C6FA32]/45 hover:text-[#C6FA32]"
            >
              <span>SVR Predictor</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Main chat panel */}
        <div className="lg:col-span-8">
          <SurfaceCard variant="elevated" className="flex min-h-[520px] flex-col">
            <div className="flex shrink-0 items-center justify-between gap-3 rounded-t-2xl border-b border-white/[0.08] px-5 py-3.5 sm:px-6">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#C6FA32]" aria-hidden="true" />
                <span className="font-tech text-xs font-medium text-[#F4F6EF]">
                  Interactive Knowledge Thread
                </span>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="top-k-select" className="font-tech text-[11px] text-[#9CA590]">
                  Top-K chunks
                </label>
                <select
                  id="top-k-select"
                  value={chatTopK}
                  onChange={(e) => setChatTopK(Number(e.target.value))}
                  className="rounded-lg border border-white/12 bg-[#0C0F08] px-2.5 py-1 font-tech text-[11px] text-[#C6FA32] focus:border-[#C6FA32]/50 focus:outline-none"
                >
                  {[3, 5, 8].map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-1 flex-col">
              <ChatInterface variant="page" />
            </div>
          </SurfaceCard>
        </div>

        {/* Right telemetry & indexed sources */}
        <div className="space-y-5 lg:col-span-4">
          <SurfaceCard variant="accent" className="p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-tech text-[11px] uppercase tracking-[0.12em] text-[#C6FA32]">
                <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                RAG Configuration
              </span>
              <StatusPill status={chatStatus?.embedding_loaded ? 'lime' : 'neutral'}>
                {chatStatus?.embedding_loaded ? 'Model Warm' : chatStatus?.warming_up ? 'Warming' : 'Lazy Ready'}
              </StatusPill>
            </div>

            <div className="verdant-sub-surface mt-4 space-y-2.5 p-3.5 font-tech text-[12px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#9CA590]">Groq LLM</span>
                <span className="text-[#F4F6EF]">{activeModel}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#9CA590]">Embeddings</span>
                <span className="text-[#F4F6EF]">{embedModel}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#9CA590]">Vector Store</span>
                <span className="tabular-nums text-[#C6FA32]">
                  {vectorStoreName} · {indexedChunks.toLocaleString('en-US')} chunks
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#9CA590]">Chunking</span>
                <span className="tabular-nums text-[#D7DDD0]">1000 chars / 200 overlap</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#9CA590]">Temperature</span>
                <span className="tabular-nums text-[#D7DDD0]">0.7 · Top-{chatTopK}</span>
              </div>
            </div>
          </SurfaceCard>

          <SurfaceCard variant="primary" className="p-5">
            <div className="flex items-center gap-2 font-tech text-[11px] uppercase tracking-[0.12em] text-[#9CA590]">
              <Database className="h-3.5 w-3.5 text-[#C6FA32]" aria-hidden="true" />
              <span>Indexed Knowledge Base ({KNOWLEDGE_BASE_DOCS.length} PDFs)</span>
            </div>

            <ul className="mt-3.5 space-y-2.5">
              {KNOWLEDGE_BASE_DOCS.map((doc) => (
                <li
                  key={doc.filename}
                  className="rounded-xl border border-white/[0.07] bg-[#0C0F08] p-3 transition hover:border-white/15"
                >
                  <div className="flex items-start gap-2.5">
                    <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C6FA32]" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium text-[#F4F6EF]">{doc.title}</div>
                      <div className="mt-0.5 text-[11.5px] text-[#9CA590]">{doc.topic}</div>
                      <div className="mt-1 truncate font-tech text-[10px] text-[#69725F]" title={doc.filename}>
                        {doc.filename}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </SurfaceCard>

          <SurfaceCard variant="primary" className="p-5">
            <div className="flex items-center gap-2 font-tech text-[11px] uppercase tracking-[0.12em] text-[#9CA590]">
              <BookOpen className="h-3.5 w-3.5 text-[#C6FA32]" aria-hidden="true" />
              <span>Quick Questions</span>
            </div>
            <div className="mt-3 space-y-2">
              {CHAT_STARTER_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={chatLoading}
                  onClick={() => sendChatMessage(q)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#0C0F08] px-3 py-2 text-left text-[12px] leading-snug text-[#D7DDD0] transition hover:border-[#C6FA32]/40 hover:text-[#C6FA32] disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </SurfaceCard>
        </div>
      </div>
    </div>
  );
}
