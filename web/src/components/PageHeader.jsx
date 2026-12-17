import { motion, useReducedMotion } from 'motion/react';
import { EASE_EDITORIAL } from '../lib/motion';

export function PageHeader({ eyebrow, title, accent, description, rightSlot, maxWidth = 'max-w-7xl' }) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.header
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: EASE_EDITORIAL }}
      className="verdant-surface-elevated relative mb-7 overflow-hidden px-6 py-6 sm:px-8 sm:py-7"
    >
      <div
        className="pointer-events-none absolute -top-16 right-0 h-44 w-72 bg-[radial-gradient(ellipse_at_top_right,rgba(198,250,50,0.08),transparent_72%)]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#C6FA32]/30 to-transparent"
        aria-hidden="true"
      />
      {!prefersReduced && (
        <div
          className="verdant-hairline-glide pointer-events-none absolute top-0 left-0 h-px w-40 bg-gradient-to-r from-transparent via-[#C6FA32]/80 to-transparent"
          aria-hidden="true"
        />
      )}

      <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className={maxWidth === 'max-w-5xl' ? 'min-w-0 max-w-2xl' : 'min-w-0 max-w-2xl flex-1'}>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#C6FA32]/25 bg-[#C6FA32]/[0.08] px-3 py-1 font-tech text-[11px] uppercase tracking-[0.12em] text-[#C6FA32]">
            <span className="verdant-live-dot h-1.5 w-1.5 bg-[#C6FA32] text-[#C6FA32]" aria-hidden="true" />
            <span>{eyebrow}</span>
          </div>

          <h1 className="mt-3 font-editorial text-3xl leading-[1.08] font-normal text-[#F5F7F1] sm:text-4xl lg:text-[44px]">
            {title} {accent && <em className="italic text-[#C6FA32]">{accent}</em>}
          </h1>

          {description && (
            <p className="mt-2.5 max-w-2xl text-[14px] leading-relaxed text-[#A3AC97]">{description}</p>
          )}
        </div>

        {rightSlot && <div className="flex flex-wrap items-center gap-2.5 lg:shrink-0 lg:justify-end">{rightSlot}</div>}
      </div>
    </motion.header>
  );
}
