import { useState } from 'react';
import { BarChart2, Table2 } from 'lucide-react';
import { SurfaceCard } from './SurfaceCard';
import { EmptyState, ErrorState, LoadingState } from './StateBlocks';
import { RevealSection } from '../motion/MotionPrimitives';

/**
 * Standardized chart card featuring consistent header metadata (units, sample counts),
 * built-in loading/empty/error handling, and an accessible Table View toggle so no
 * visualization relies solely on hover or visual canvas inspection.
 */
export function ChartCard({
  title,
  subtitle,
  unit,
  sampleCount,
  headerRight,
  loading = false,
  error = '',
  onRetry,
  isEmpty = false,
  emptyTitle = 'No chart records in this slice',
  emptyDescription = 'Clear or broaden your active filters to display records.',
  emptyAction,
  tableColumns,
  tableRows,
  tableCaption,
  footer,
  className = '',
  children,
}) {
  const [viewMode, setViewMode] = useState('chart');
  const hasTable = Array.isArray(tableColumns) && Array.isArray(tableRows) && tableRows.length > 0;

  return (
    <RevealSection className="h-full" y={22}>
      <SurfaceCard className={`flex h-full flex-col justify-between p-5 ${className}`}>
      <div>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold tracking-tight text-[#F5F7F2]">{title}</h2>
              {unit && (
                <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-tech text-[11px] text-[#A2AD9B]">
                  {unit}
                </span>
              )}
              {typeof sampleCount === 'number' && (
                <span className="font-tech text-[11px] tabular-nums text-[#8E9886]">
                  n = {sampleCount.toLocaleString('en-US')}
                </span>
              )}
            </div>
            {subtitle && <p className="mt-1 text-[13px] leading-snug text-[#A2AD9B]">{subtitle}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {headerRight}
            {hasTable && !loading && !error && !isEmpty && (
              <div
                role="group"
                aria-label={`${title} display mode`}
                className="inline-flex rounded-full border border-white/12 bg-[#0A0D08]/55 p-0.5 font-tech text-[11px]"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('chart')}
                  aria-pressed={viewMode === 'chart'}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors ${
                    viewMode === 'chart'
                      ? 'bg-[#B4EE2B] font-semibold text-[#070907]'
                      : 'text-[#A2AD9B] hover:text-[#F5F7F2]'
                  }`}
                >
                  <BarChart2 className="h-3 w-3" aria-hidden="true" />
                  <span>Chart</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  aria-pressed={viewMode === 'table'}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors ${
                    viewMode === 'table'
                      ? 'bg-[#B4EE2B] font-semibold text-[#070907]'
                      : 'text-[#A2AD9B] hover:text-[#F5F7F2]'
                  }`}
                >
                  <Table2 className="h-3 w-3" aria-hidden="true" />
                  <span>Table</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {loading ? (
          <LoadingState message={`Updating ${title.toLowerCase()}...`} />
        ) : error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : isEmpty ? (
          <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
        ) : viewMode === 'table' && hasTable ? (
          <div
            tabIndex={0}
            role="region"
            aria-label={tableCaption || `${title} data table`}
            className="verdant-sub-surface max-h-72 overflow-auto overscroll-contain"
          >
            <table className="w-full text-left text-xs">
              {tableCaption && <caption className="sr-only">{tableCaption}</caption>}
              <thead className="sticky top-0 bg-[#11150E]">
                <tr className="border-b border-white/[0.08] font-tech text-[11px] uppercase tracking-wider text-[#A2AD9B]">
                  {tableColumns.map((col) => (
                    <th
                      key={col.key}
                      scope="col"
                      className={`px-3 py-2.5 font-medium ${col.align === 'right' ? 'text-right' : 'text-left'}`}
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {tableRows.map((row, rIdx) => (
                  <tr key={row.id || row.key || rIdx} className="hover:bg-white/[0.025]">
                    {tableColumns.map((col) => (
                      <td
                        key={col.key}
                        className={`px-3 py-2 ${
                          col.align === 'right'
                            ? 'text-right font-tech tabular-nums text-[#F5F7F2]'
                            : 'text-[#DCE2D6]'
                        }`}
                      >
                        {col.render ? col.render(row) : row[col.key]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div>{children}</div>
        )}
      </div>

      {footer && !loading && !error && !isEmpty && (
        <div className="mt-4 border-t border-white/[0.08] pt-3 text-[13px] text-[#A2AD9B]">{footer}</div>
      )}
      </SurfaceCard>
    </RevealSection>
  );
}
