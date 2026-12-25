import { motion, useReducedMotion } from 'motion/react';
import { EASE_EDITORIAL, VIEWPORT_ONCE } from '../../lib/motion';

const SEGMENT_TONES = [
  'bg-[#B4EE2B]',
  'bg-[#EAB308]',
  'bg-[#5f8716]',
  'bg-[#5F6E51]',
];

/**
 * Segmented composition bar with dominant lime segment, graded neutral tokens,
 * and an accessible monospace legend.
 */
export function CompositionBar({ segments = [], ariaLabel = 'Waste composition breakdown', className = '' }) {
  const prefersReduced = useReducedMotion();

  if (!segments.length) return null;

  const summaryLabel = segments.map((s) => `${s.label} ${s.pct}%`).join(', ');

  return (
    <div className={className}>
      <div
        role="img"
        aria-label={`${ariaLabel}: ${summaryLabel}`}
        className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/[0.06]"
      >
        {segments.map((seg, idx) => {
          const toneClass = SEGMENT_TONES[Math.min(idx, SEGMENT_TONES.length - 1)];
          const pct = Math.max(0, Number(seg.pct) || 0);
          return (
            <motion.div
              key={seg.id || seg.label}
              style={{ width: `${pct}%` }}
              initial={prefersReduced ? { scaleX: 1 } : { scaleX: 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={VIEWPORT_ONCE}
              transition={{ duration: 0.5, delay: idx * 0.05, ease: EASE_EDITORIAL }}
              className={`h-full origin-left ${toneClass} ${idx > 0 ? 'border-l border-[#070907]/75' : ''}`}
            />
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        {segments.map((seg, idx) => {
          const toneClass = SEGMENT_TONES[Math.min(idx, SEGMENT_TONES.length - 1)];
          return (
            <div key={seg.id || seg.label} className="inline-flex items-center gap-1.5 font-tech text-[12px]">
              <span className={`h-2 w-2 shrink-0 rounded-full ${toneClass}`} aria-hidden="true" />
              <span className={idx === 0 ? 'text-[#F5F7F2]' : 'text-[#A9B3A1]'}>{seg.label}</span>
              <span className={`tabular-nums ${idx === 0 ? 'font-medium text-[#B4EE2B]' : 'text-[#B2BCAA]'}`}>
                {seg.pct}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
