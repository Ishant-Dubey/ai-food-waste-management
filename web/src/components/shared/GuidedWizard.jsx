import { memo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, ChevronRight, Loader2 } from 'lucide-react';
import { EASE_EDITORIAL, SPRING_PILL } from '../../lib/motion';
import { CATEGORY_STORAGE_GUIDELINES, isTemperatureWithinRuleBand } from '../../lib/workflow';

/**
 * Interactive step indicator + linear progress track for guided multi-step workflows.
 */
export const WizardStepHeader = memo(function WizardStepHeader({
  steps,
  currentStep,
  highestUnlockedStep,
  onSelectStep,
  summaryChips = [],
  layoutId = 'wizard-step-pill',
}) {
  const prefersReduced = useReducedMotion();
  const progressRatio = steps.length > 1 ? (currentStep + 1) / steps.length : 1;

  return (
    <div className="mb-6 space-y-4">
      {/* Progress bar */}
      <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
        <motion.div
          className="h-full origin-left rounded-full bg-gradient-to-r from-[#5f8716] via-[#B4EE2B] to-[#C8F75E]"
          initial={false}
          animate={{ scaleX: progressRatio }}
          transition={prefersReduced ? { duration: 0 } : { duration: 0.42, ease: EASE_EDITORIAL }}
        />
      </div>

      {/* Step pills */}
      <nav aria-label="Workflow steps" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {steps.map((step, idx) => {
          const isCurrent = idx === currentStep;
          const isCompleted = idx < currentStep || (idx === steps.length - 1 && idx <= highestUnlockedStep && !isCurrent && step.isResult && step.hasResult);
          const isUnlocked = idx <= highestUnlockedStep;

          return (
            <button
              key={step.id}
              type="button"
              disabled={!isUnlocked}
              onClick={() => isUnlocked && onSelectStep(idx)}
              aria-current={isCurrent ? 'step' : undefined}
              className={`relative flex min-h-[48px] items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors ${
                isCurrent
                  ? 'border-[#B4EE2B]/60 bg-[#1A2314] text-[#F5F7F2] shadow-[0_8px_24px_rgba(0,0,0,0.35)]'
                  : isUnlocked
                    ? 'border-white/12 bg-[#0E120C] text-[#B2BCAA] hover:border-white/25 hover:text-[#F5F7F2]'
                    : 'cursor-not-allowed border-white/[0.06] bg-[#090C08]/60 text-[#858F7D]'
              }`}
            >
              {isCurrent && (
                <motion.span
                  layoutId={layoutId}
                  transition={prefersReduced ? { duration: 0 } : SPRING_PILL}
                  className="pointer-events-none absolute inset-0 rounded-xl border border-[#B4EE2B]/45 bg-[#B4EE2B]/[0.07]"
                  aria-hidden="true"
                />
              )}
              <span
                className={`relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-tech text-[11px] transition-colors ${
                  isCurrent
                    ? 'bg-[#B4EE2B] font-semibold text-[#070907]'
                    : isCompleted
                      ? 'border border-[#B4EE2B]/50 bg-[#B4EE2B]/15 text-[#B4EE2B]'
                      : 'border border-white/15 text-current'
                }`}
              >
                {isCompleted && !isCurrent ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : `0${idx + 1}`}
              </span>
              <span className="relative z-10 min-w-0 flex-1">
                <span className="block truncate font-tech text-[10.5px] uppercase tracking-wider opacity-75">
                  {step.eyebrow}
                </span>
                <span className="block truncate text-xs font-medium">{step.title}</span>
              </span>
            </button>
          );
        })}
      </nav>

      {/* Clickable live context summary chips from previous/other steps */}
      {summaryChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="mr-1 font-tech text-[11px] uppercase tracking-wider text-[#8E9886]">Current input:</span>
          {summaryChips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => onSelectStep(chip.stepIndex)}
              title={`Jump to ${steps[chip.stepIndex]?.title || 'step'}`}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-tech text-[11.5px] transition-colors ${
                chip.stepIndex === currentStep
                  ? 'border-[#B4EE2B]/40 bg-[#B4EE2B]/12 text-[#B4EE2B]'
                  : 'border-white/10 bg-white/[0.03] text-[#C7D0C0] hover:border-[#B4EE2B]/35 hover:text-[#F5F7F2]'
              }`}
            >
              <span className="text-[#8E9886]">{chip.label}:</span>
              <span className="font-medium text-current">{chip.value}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
});

/**
 * Directional slide + fade container for wizard step transitions.
 */
export function WizardStepSlide({ stepKey, direction = 1, children }) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div key={stepKey}>{children}</div>;
  }

  return (
    <AnimatePresence mode="wait" custom={direction}>
      <motion.div
        key={stepKey}
        custom={direction}
        initial={{ opacity: 0, x: direction >= 0 ? 22 : -22 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: direction >= 0 ? -22 : 22 }}
        transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/**
 * Standardized step footer navigation (Back / Next or Submit action).
 */
export const WizardStepFooter = memo(function WizardStepFooter({
  onBack,
  backLabel = 'Back',
  onNext,
  nextLabel = 'Next Step',
  nextType = 'button',
  nextDisabled = false,
  leftStatus = null,
  nextIcon = null,
}) {
  return (
    <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-5">
      <div className="flex items-center gap-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.03] px-4 py-2 font-tech text-xs text-[#D5DCCF] transition-colors hover:border-white/30 hover:text-[#F5F7F2]"
          >
            <span>← {backLabel}</span>
          </button>
        )}
        {leftStatus}
      </div>

      <button
        key={`${nextType}-${nextLabel}`}
        type={nextType}
        onClick={
          nextType === 'button'
            ? (e) => {
                e.preventDefault();
                onNext?.();
              }
            : undefined
        }
        disabled={nextDisabled}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#B4EE2B] px-6 py-2.5 text-sm font-semibold text-[#070907] transition-colors hover:bg-[#C8F75E] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span>{nextLabel}</span>
        {nextIcon || <ChevronRight className="h-4 w-4" aria-hidden="true" />}
      </button>
    </div>
  );
});

/**
 * Animated SVG radial gauge used to visualize waste share or recoverable yield.
 */
export const AnimatedRadialGauge = memo(function AnimatedRadialGauge({
  percentage,
  color = '#B4EE2B',
  size = 164,
  strokeWidth = 11,
  animationKey,
  children,
}) {
  const prefersReduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, Number(percentage) || 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference * (1 - clamped / 100);

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90 overflow-visible"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={strokeWidth}
        />
        <motion.circle
          key={animationKey}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={prefersReduced ? { strokeDashoffset: targetOffset } : { strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: targetOffset }}
          transition={prefersReduced ? { duration: 0 } : { duration: 0.95, ease: EASE_EDITORIAL }}
          style={{ filter: `drop-shadow(0 0 10px ${color}40)` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
});

/**
 * Animated cold-chain storage spectrum highlighting the category's safe reference window
 * and smoothly sliding the observed temperature marker.
 */
export const AnimatedColdChainSpectrum = memo(function AnimatedColdChainSpectrum({ foodCategory, temperature }) {
  const prefersReduced = useReducedMotion();
  const guide = CATEGORY_STORAGE_GUIDELINES[foodCategory];
  const numericTemp = Number(temperature);
  const scaleMin = -25;
  const scaleMax = foodCategory === 'Prepared Food' && numericTemp > 50 ? 75 : 50;
  const span = scaleMax - scaleMin;

  const tempMin = guide?.tempMin ?? 0;
  const tempMax = guide?.tempMax ?? 8;
  const isSafe = isTemperatureWithinRuleBand(foodCategory, numericTemp);

  const safeLeftPct = Math.max(0, Math.min(100, ((tempMin - scaleMin) / span) * 100));
  const safeWidthPct = Math.max(4, Math.min(100 - safeLeftPct, ((tempMax - tempMin) / span) * 100));
  const needlePct = Number.isNaN(numericTemp)
    ? 50
    : Math.max(2, Math.min(98, ((numericTemp - scaleMin) / span) * 100));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 font-tech text-xs">
        <span className="text-[#D5DCCF]">Cold-Chain Window ({foodCategory})</span>
        <span className={isSafe ? 'text-[#B4EE2B]' : 'text-[#F5C842]'}>{guide?.idealTempRange || 'Standard'}</span>
      </div>
      <div
        role="img"
        aria-label={`Storage temperature ${Number.isNaN(numericTemp) ? 'unset' : `${numericTemp} degrees Celsius`} on ${scaleMin} to ${scaleMax} degrees scale. Reference safe window is ${guide?.idealTempRange}.`}
        style={{ contain: 'layout style' }}
        className="relative mt-3 h-3 w-full rounded-full bg-white/[0.08]"
      >
        <motion.div
          initial={false}
          animate={{ left: `${safeLeftPct}%`, width: `${safeWidthPct}%` }}
          transition={prefersReduced ? { duration: 0 } : { duration: 0.35, ease: EASE_EDITORIAL }}
          className="absolute top-0 bottom-0 rounded-full bg-[#B4EE2B]/40"
          title={`Reference band: ${guide?.idealTempRange}`}
        />
        <motion.span
          initial={false}
          animate={{ left: `${needlePct}%` }}
          transition={prefersReduced ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 28 }}
          className={`absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#070907] shadow-md ${
            isSafe ? 'bg-[#B4EE2B]' : 'bg-[#EAB308]'
          }`}
        />
      </div>
      <div className="mt-1.5 flex justify-between font-tech text-[11px] text-[#A2AD9B]">
        <span>{scaleMin}°C</span>
        <span className={isSafe ? 'text-[#B4EE2B]' : 'text-[#F5C842]'}>
          {Number.isNaN(numericTemp) ? '--' : `${numericTemp}°C`} ·{' '}
          {isSafe ? 'Within reference band' : 'Outside reference band'}
        </span>
        <span>+{scaleMax}°C</span>
      </div>
    </div>
  );
});

/**
 * Animated processing overlay card shown while inference or rule evaluation runs.
 */
export function EvaluatingScannerCard({ title, subtitle, stages = [] }) {
  const prefersReduced = useReducedMotion();

  return (
    <div
      role="status"
      aria-live="polite"
      className="verdant-surface-accent relative overflow-hidden p-8 text-center"
    >
      {!prefersReduced && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[#B4EE2B]/[0.08] to-transparent"
          initial={{ x: '-100%' }}
          animate={{ x: '400%' }}
          transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
        />
      )}
      <div className="relative z-10 mx-auto flex max-w-md flex-col items-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#B4EE2B]/40 bg-[#B4EE2B]/12 text-[#B4EE2B]">
          <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
        </div>
        <h3 className="mt-4 font-editorial text-2xl text-[#F5F7F2]">{title}</h3>
        <p className="mt-1.5 text-sm text-[#A9B3A1]">{subtitle}</p>
        {stages.length > 0 && (
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {stages.map((stage, i) => (
              <motion.span
                key={stage}
                initial={prefersReduced ? false : { opacity: 0.35, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  prefersReduced
                    ? { duration: 0 }
                    : { duration: 0.4, delay: i * 0.18, repeat: Infinity, repeatType: 'reverse' }
                }
                className="rounded-full border border-[#B4EE2B]/25 bg-[#B4EE2B]/[0.08] px-3 py-1 font-tech text-[11px] text-[#B4EE2B]"
              >
                {stage}
              </motion.span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
