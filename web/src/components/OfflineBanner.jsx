import { AlertTriangle, CheckCircle2, CloudOff, Loader2, RefreshCw } from 'lucide-react';
import { useDataState, useStatusState } from '../context/AppContext';

export function OfflineBanner({
  contextLabel = 'Live workspace sync is currently unavailable',
  liveOnlyNote = 'Live forecasts, saving inventory batches, and donation checklists require an online connection.',
}) {
  const { apiStatus, loadingDashboard } = useStatusState();
  const { dashboardData, refreshAll } = useDataState();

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
      className="mb-6 rounded-2xl border border-[#EAB308]/35 bg-[#17140A] p-4 sm:px-5 sm:py-4"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#EAB308]/35 bg-[#EAB308]/12 text-[#EAB308]">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-tech text-xs font-medium uppercase tracking-wider text-[#F5C842]">
                Offline Snapshot Mode
              </span>
              <span className="rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-0.5 font-tech text-[11px] text-[#D5DCCF]">
                {contextLabel}
              </span>
              <span className="font-tech text-[11px] text-[#ADA48D]">
                Snapshot: {snapshotTime} · Records: {dateWindow}
              </span>
            </div>

            <p className="text-[13px] leading-relaxed text-[#DCD4BE]">
              Displaying static historical records ({(meta?.total_records ?? 8000).toLocaleString('en-US')}{' '}
              entries), not live business updates.
            </p>

            <div className="flex flex-wrap gap-x-5 gap-y-1.5 pt-1 text-[12px]">
              <span className="inline-flex items-center gap-1.5 text-[#C7D0C0]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#B4EE2B]" aria-hidden="true" />
                <span>
                  <strong className="font-medium text-[#F5F7F2]">Available offline:</strong> Dashboard KPIs &amp;
                  charts, table search/CSV export, full 8,000-row Analysis filters &amp; comparisons, Methodology.
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#E9C96B]">
                <CloudOff className="h-3.5 w-3.5 shrink-0 text-[#EAB308]" aria-hidden="true" />
                <span>
                  <strong className="font-medium text-[#F5F7F2]">Requires connection:</strong> {liveOnlyNote}
                </span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5 sm:pl-11 lg:pl-0">
          <button
            type="button"
            onClick={refreshAll}
            disabled={loadingDashboard}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#EAB308]/40 bg-[#EAB308]/12 px-4 py-1.5 font-tech text-xs font-medium text-[#F6DF98] transition hover:border-[#B4EE2B]/60 hover:bg-[#B4EE2B]/15 hover:text-[#B4EE2B] disabled:opacity-60"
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
