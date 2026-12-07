import { AlertCircle, Inbox, Loader2, RefreshCw } from 'lucide-react';

export function LoadingState({ message = 'Loading dataset metrics...', className = '' }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex min-h-[180px] flex-col items-center justify-center gap-2.5 rounded-xl border border-white/[0.07] bg-[#0C0F08] p-6 text-center ${className}`}
    >
      <Loader2 className="h-5 w-5 animate-spin text-[#C6FA32]" aria-hidden="true" />
      <p className="font-tech text-xs text-[#A3AC97]">{message}</p>
    </div>
  );
}

export function EmptyState({
  title = 'No matching data available',
  description = 'Adjust your search or active filters to inspect records.',
  action,
  className = '',
}) {
  return (
    <div
      className={`flex min-h-[180px] flex-col items-center justify-center gap-2 rounded-xl border border-white/[0.07] bg-[#0C0F08] p-6 text-center ${className}`}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-[#9CA590]">
        <Inbox className="h-4 w-4" aria-hidden="true" />
      </span>
      <p className="text-sm font-medium text-[#F4F6EF]">{title}</p>
      <p className="max-w-md text-[13px] leading-relaxed text-[#9CA590]">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load data',
  message = 'An unexpected error occurred while retrieving this section.',
  onRetry,
  retryLabel = 'Retry',
  className = '',
}) {
  return (
    <div
      role="alert"
      className={`flex min-h-[160px] flex-col items-center justify-center gap-2.5 rounded-xl border border-[#E86A50]/35 bg-[#E86A50]/[0.08] p-6 text-center ${className}`}
    >
      <AlertCircle className="h-5 w-5 text-[#F08A75]" aria-hidden="true" />
      <p className="text-sm font-medium text-[#F4F6EF]">{title}</p>
      <p className="max-w-md text-[13px] leading-relaxed text-[#E6B8AE]">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 font-tech text-xs text-[#F4F6EF] transition hover:border-[#C6FA32]/50 hover:text-[#C6FA32]"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          {retryLabel}
        </button>
      )}
    </div>
  );
}
