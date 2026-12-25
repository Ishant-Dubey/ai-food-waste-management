import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useDataState, useStatusState } from '../context/AppContext';

const SCOPE_OPTIONS = [
  { key: 'combined', label: 'With 2025 Baseline' },
  { key: 'live', label: 'My Business Only' },
];

export function DatasetScopeToggle({
  ariaLabel = 'Dataset scope',
  fullWidth = false,
  onError,
  className = '',
}) {
  const { dashboardDataScope, changeDashboardDataScope } = useDataState();
  const { loadingDashboard } = useStatusState();
  const [pendingScope, setPendingScope] = useState(null);

  const handleSelect = async (nextScope) => {
    if (nextScope === dashboardDataScope) return;
    setPendingScope(nextScope);
    onError?.('');
    try {
      await changeDashboardDataScope(nextScope);
    } catch (err) {
      onError?.(err?.message || 'Unable to switch dataset scope. Please retry.');
    } finally {
      setPendingScope((curr) => (curr === nextScope ? null : curr));
    }
  };

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex items-center rounded-full border border-white/12 bg-[#0A0D08]/70 p-0.5 font-tech text-[11px] ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
    >
      {SCOPE_OPTIONS.map((opt) => {
        const isActive = dashboardDataScope === opt.key;
        const isLoading = isActive && (pendingScope === opt.key || loadingDashboard);
        return (
          <button
            key={opt.key}
            type="button"
            aria-pressed={isActive}
            aria-busy={isLoading || undefined}
            onClick={() => handleSelect(opt.key)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1 whitespace-nowrap transition-colors ${
              fullWidth ? 'min-h-[36px] flex-1' : 'min-h-[28px]'
            } ${
              isActive
                ? 'bg-[#B4EE2B] font-semibold text-[#070907]'
                : 'text-[#A2AD9B] hover:text-[#F5F7F2]'
            }`}
          >
            {isLoading && <Loader2 className="h-3 w-3 shrink-0 animate-spin" aria-hidden="true" />}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
