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
              accent ? 'text-[#C6FA32]' : 'text-[#9CA590]'
            }`}
          >
            {label}
          </span>
          {badge && (
            <span
              className={`shrink-0 rounded-full border px-2.5 py-0.5 font-tech text-[11px] tabular-nums ${
                accent
                  ? 'border-[#C6FA32]/35 bg-[#C6FA32]/12 text-[#C6FA32]'
                  : 'border-white/12 bg-white/[0.04] text-[#D7DDD0]'
              }`}
            >
              {badge}
            </span>
          )}
        </div>

        <div className="mt-3 flex items-baseline gap-1.5">
          <span
            className={`font-sans text-[30px] leading-tight font-semibold tracking-tight tabular-nums sm:text-[32px] ${
              accent ? 'text-[#C6FA32]' : 'text-[#F4F6EF]'
            }`}
          >
            {value}
          </span>
          {unit && (
            <span className={`font-tech text-xs ${accent ? 'text-[#D4FC65]' : 'text-[#9CA590]'}`}>
              {unit}
            </span>
          )}
        </div>

        {scope && (
          <div className="mt-1.5 font-tech text-[12px] leading-snug text-[#9CA590]">{scope}</div>
        )}
        {detail && (
          <div className="mt-1 text-[13px] leading-snug text-[#B4BCA9]">{detail}</div>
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
