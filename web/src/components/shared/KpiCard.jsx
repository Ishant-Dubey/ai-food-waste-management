import { SurfaceCard } from './SurfaceCard';
import { RevealSection } from '../motion/MotionPrimitives';

/**
 * Standardized operational KPI card using Plus Jakarta Sans with tabular numerals,
 * explicit measurement units, dataset scope, and transparent comparison context.
 */
export function KpiCard({
  label,
  value,
  unit,
  scope,
  detail,
  badge,
  accent = false,
  footer,
  action,
  className = '',
}) {
  return (
    <RevealSection className="h-full" y={18}>
      <SurfaceCard
        variant={accent ? 'accent' : 'primary'}
        className={`flex h-full flex-col justify-between p-5 ${className}`}
      >
      <div>
        <div className="flex min-h-[2.25rem] items-start justify-between gap-2">
          <span
            className={`font-tech text-[11px] uppercase tracking-[0.08em] ${
              accent ? 'text-[#B4EE2B]' : 'text-[#A2AD9B]'
            }`}
          >
            {label}
          </span>
          {badge && (
            <span
              className={`shrink-0 rounded-full border px-2.5 py-0.5 font-tech text-[11px] tabular-nums ${
                accent
                  ? 'border-[#B4EE2B]/35 bg-[#B4EE2B]/12 text-[#B4EE2B]'
                  : 'border-white/12 bg-white/[0.04] text-[#D5DCCF]'
              }`}
            >
              {badge}
            </span>
          )}
        </div>

        <div className="mt-3 flex items-baseline gap-1.5">
          <span
            className={`font-sans text-[30px] leading-tight font-semibold tracking-tight tabular-nums sm:text-[32px] ${
              accent ? 'text-[#B4EE2B]' : 'text-[#F5F7F2]'
            }`}
          >
            {value}
          </span>
          {unit && (
            <span className={`font-tech text-xs ${accent ? 'text-[#C8F75E]' : 'text-[#A2AD9B]'}`}>
              {unit}
            </span>
          )}
        </div>

        {scope && (
          <div className="mt-1.5 font-tech text-[12px] leading-snug text-[#A2AD9B]">{scope}</div>
        )}
        {detail && (
          <div className="mt-1 text-[13px] leading-snug text-[#B2BCAA]">{detail}</div>
        )}
      </div>

      {(footer || action) && (
        <div className="mt-4 border-t border-white/[0.08] pt-3">
          {footer}
          {action}
        </div>
      )}
      </SurfaceCard>
    </RevealSection>
  );
}
