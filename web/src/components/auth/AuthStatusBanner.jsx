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
          className="rounded-xl border border-[#EAB308]/40 bg-[#17140A] px-4 py-3 text-xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#EAB308]" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="font-tech text-[11px] font-medium uppercase tracking-wider text-[#F5C842]">
                Authentication service unavailable
              </div>
              <p className="leading-relaxed text-[#DCD4BE]">
                Verdant cannot currently reach its authentication service. Please check your connection and try again.
              </p>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  disabled={retrying}
                  className="mt-1.5 inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[#EAB308]/40 bg-[#EAB308]/12 px-3 py-1 font-tech text-[11px] text-[#F6DF98] transition-colors hover:border-[#B4EE2B]/55 hover:text-[#B4EE2B] disabled:opacity-60"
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
          className="flex items-start gap-2.5 rounded-xl border border-[#E86F51]/45 bg-[#E86F51]/10 px-4 py-3 text-[12.5px] text-[#F6BEB0]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E86F51]" aria-hidden="true" />
          <span className="leading-relaxed">{error}</span>
        </div>
      )}

      {infoMessage && !error && !successMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2.5 rounded-xl border border-white/15 bg-[#12160f] px-4 py-3 text-[12.5px] text-[#E4E9DF]"
        >
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#B4EE2B]" aria-hidden="true" />
          <span>{infoMessage}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2.5 rounded-xl border border-[#B4EE2B]/40 bg-[#B4EE2B]/10 px-4 py-3 text-[12.5px] text-[#B4EE2B]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="font-medium">{successMessage}</span>
        </div>
      )}
    </div>
  );
}
