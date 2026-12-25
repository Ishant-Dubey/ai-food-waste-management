import { ArrowUpRight, BookOpen, Database, FileText, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useChatState, useStatusState } from '../context/AppContext';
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
  const { apiStatus } = useStatusState();
  const { chatLoading, sendChatMessage } = useChatState();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <OfflineBanner
        contextLabel="Food Safety Assistant is unavailable offline"
        liveOnlyNote="Answering questions from the food safety guides requires an active online connection."
      />

      <PageHeader
        eyebrow="Food Safety & Waste Copilot"
        title="Food Safety & Waste"
        accent="Assistant"
        description="Ask questions grounded in FSSAI surplus handling, WHO food safety manuals, and UNEP food waste guides."
        rightSlot={
          <div className="flex flex-wrap items-center gap-2.5">
            <StatusPill
              status={apiStatus === 'online' ? 'limeOutline' : 'amber'}
              className="min-h-[38px] whitespace-nowrap"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  apiStatus === 'online' ? 'verdant-live-dot bg-[#B4EE2B] text-[#B4EE2B]' : 'bg-[#EAB308]'
                }`}
                aria-hidden="true"
              />
              {apiStatus === 'online' ? 'Assistant Online' : 'Offline'}
            </StatusPill>
            <Link
              to="/predict"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-1.5 font-tech text-xs whitespace-nowrap text-[#E4E9DF] transition hover:border-[#B4EE2B]/45 hover:text-[#B4EE2B]"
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
                <Sparkles className="h-4 w-4 text-[#B4EE2B]" aria-hidden="true" />
                <span className="font-tech text-xs font-medium text-[#F5F7F2]">
                  Interactive Knowledge Thread
                </span>
              </div>
              <span className="font-tech text-[11px] text-[#A2AD9B]">Source-cited answers</span>
            </div>

            <div className="flex flex-1 flex-col">
              <ChatInterface variant="page" />
            </div>
          </SurfaceCard>
        </div>

        {/* Right indexed sources & quick questions */}
        <div className="space-y-5 lg:sticky lg:top-24 lg:col-span-4 lg:self-start">
          <SurfaceCard variant="primary" className="p-5">
            <div className="flex items-center gap-2 font-tech text-[11px] uppercase tracking-[0.12em] text-[#A2AD9B]">
              <Database className="h-3.5 w-3.5 text-[#B4EE2B]" aria-hidden="true" />
              <span>Reference Documents ({KNOWLEDGE_BASE_DOCS.length} Guides)</span>
            </div>

            <ul className="mt-3.5 space-y-2.5">
              {KNOWLEDGE_BASE_DOCS.map((doc) => {
                const orgBadge = doc.title.split(' ')[0];
                return (
                  <li
                    key={doc.filename}
                    className="verdant-sub-surface p-3 transition hover:border-white/15"
                  >
                    <div className="flex items-start gap-2.5">
                      <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B4EE2B]" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-[12.5px] font-medium text-[#F5F7F2]">{doc.title}</div>
                          <span className="shrink-0 rounded-full border border-[#B4EE2B]/25 bg-[#B4EE2B]/[0.08] px-2 py-0.5 font-tech text-[9.5px] uppercase text-[#B4EE2B]">
                            {orgBadge}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11.5px] text-[#A2AD9B]">{doc.topic}</div>
                        <div className="mt-1 truncate font-tech text-[10px] text-[#858F7D]" title={doc.filename}>
                          {doc.filename}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </SurfaceCard>

          <SurfaceCard variant="primary" className="p-5">
            <div className="flex items-center gap-2 font-tech text-[11px] uppercase tracking-[0.12em] text-[#A2AD9B]">
              <BookOpen className="h-3.5 w-3.5 text-[#B4EE2B]" aria-hidden="true" />
              <span>Quick Questions</span>
            </div>
            <div className="mt-3 space-y-2">
              {CHAT_STARTER_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={chatLoading}
                  onClick={() => sendChatMessage(q)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#0A0D08]/45 px-3 py-2 text-left text-[12px] leading-snug text-[#D5DCCF] transition hover:border-[#B4EE2B]/40 hover:bg-[#151B10] hover:text-[#B4EE2B] disabled:opacity-50"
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
