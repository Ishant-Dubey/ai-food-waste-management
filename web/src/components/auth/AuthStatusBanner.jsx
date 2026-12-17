import { AlertCircle, AlertTriangle, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';

export function AuthStatusBanner({
  apiStatus,
  retrying = false,
  onRetry,
  error = '',
  infoMessage = '',
  successMessage = '',
}) {
  return (
    <div className="space-y-3">
      {apiStatus === 'offline' && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-[#E8B931]/40 bg-[#15130A] px-4 py-3 text-xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#E8B931]" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="font-tech text-[11px] font-medium uppercase tracking-wider text-[#F2CB57]">
                Authentication service unavailable
              </div>
              <p className="leading-relaxed text-[#D8D3C0]">
                Verdant cannot currently reach its authentication service. Please check your connection and try again.
              </p>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  disabled={retrying}
                  className="mt-1.5 inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[#E8B931]/40 bg-[#E8B931]/12 px-3 py-1 font-tech text-[11px] text-[#F6E2A2] transition-colors hover:border-[#C6FA32]/55 hover:text-[#C6FA32] disabled:opacity-60"
                >
                  {retrying ? (
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  ) : (
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>{retrying ? 'Checking...' : 'Retry Connection'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[#E86A50]/45 bg-[#E86A50]/10 px-4 py-3 text-[12.5px] text-[#F4B4A6]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E86A50]" aria-hidden="true" />
          <span className="leading-relaxed">{error}</span>
        </div>
      )}

      {infoMessage && !error && !successMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2.5 rounded-xl border border-white/15 bg-[#11150C] px-4 py-3 text-[12.5px] text-[#E4E9DC]"
        >
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#C6FA32]" aria-hidden="true" />
          <span>{infoMessage}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2.5 rounded-xl border border-[#C6FA32]/40 bg-[#C6FA32]/10 px-4 py-3 text-[12.5px] text-[#C6FA32]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="font-medium">{successMessage}</span>
        </div>
      )}
    </div>
  );
}
