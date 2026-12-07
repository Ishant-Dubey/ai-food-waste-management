import { AlertTriangle, CheckCircle2, CloudOff, Loader2, RefreshCw } from 'lucide-react';
import { useAppState } from '../context/AppContext';

export function OfflineBanner({
  contextLabel = 'Live FastAPI backend is unavailable',
  liveOnlyNote = 'Live SVR predictions and custom advisory re-evaluation require backend connectivity.',
}) {
  const { apiStatus, loadingDashboard, dashboardData, refreshAll } = useAppState();

  if (apiStatus !== 'offline') return null;

  const meta = dashboardData?.dataset_meta;
  const dateWindow =
    meta?.min_date && meta?.max_date ? `${meta.min_date} to ${meta.max_date}` : 'Jan–Dec 2025';
  const snapshotTime = meta?.dataset_updated_at
    ? new Date(meta.dataset_updated_at).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : 'Verified 2025 historical archive';

  return (
    <section
      role="status"
      aria-live="polite"
      aria-label="Offline Snapshot Mode notice"
      className="mb-6 rounded-2xl border border-[#E8B931]/35 bg-[#15130A] p-4 sm:px-5 sm:py-4"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E8B931]/35 bg-[#E8B931]/12 text-[#E8B931]">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-tech text-xs font-medium uppercase tracking-wider text-[#F2CB57]">
                Offline Snapshot Mode
              </span>
              <span className="rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-0.5 font-tech text-[11px] text-[#D7DDD0]">
                {contextLabel}
              </span>
              <span className="font-tech text-[11px] text-[#A8A38E]">
                Snapshot: {snapshotTime} · Records: {dateWindow}
              </span>
            </div>

            <p className="text-[13px] leading-relaxed text-[#D8D3C0]">
              Displaying static historical records ({(meta?.total_records ?? 8000).toLocaleString('en-US')}{' '}
              entries), not live server telemetry.
            </p>

            <div className="flex flex-wrap gap-x-5 gap-y-1.5 pt-1 text-[12px]">
              <span className="inline-flex items-center gap-1.5 text-[#C8D0BE]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#C6FA32]" aria-hidden="true" />
                <span>
                  <strong className="font-medium text-[#F4F6EF]">Available offline:</strong> Dashboard KPIs &amp;
                  charts, table search/CSV export, full 8,000-row Analysis filters &amp; comparisons, Methodology.
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#E6C77A]">
                <CloudOff className="h-3.5 w-3.5 shrink-0 text-[#E8B931]" aria-hidden="true" />
                <span>
                  <strong className="font-medium text-[#F4F6EF]">Requires live API:</strong> {liveOnlyNote}
                </span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5 sm:pl-11 lg:pl-0">
          <code className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 font-tech text-[11.5px] text-[#C6FA32]">
            uvicorn backend.main:app --port 8000
          </code>
          <button
            type="button"
            onClick={refreshAll}
            disabled={loadingDashboard}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#E8B931]/40 bg-[#E8B931]/12 px-4 py-1.5 font-tech text-xs font-medium text-[#F6E2A2] transition hover:border-[#C6FA32]/60 hover:bg-[#C6FA32]/15 hover:text-[#C6FA32] disabled:opacity-60"
          >
            {loadingDashboard ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{loadingDashboard ? 'Checking...' : 'Retry Connection'}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
