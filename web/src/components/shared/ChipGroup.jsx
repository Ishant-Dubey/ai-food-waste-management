import { useId } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { SPRING_PILL } from '../../lib/motion';

/**
 * Reusable segmented chip selector matching Verdant's hairline/lime control style
 * with proper button group semantics and accessible contrast.
 */
export function ChipGroup({
  options,
  value,
  onChange,
  ariaLabel,
  className = '',
  disabled = false,
}) {
  const groupId = useId();
  const prefersReduced = useReducedMotion();

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`flex max-w-full items-center gap-1.5 overflow-x-auto pb-0.5 ${className}`}
    >
      {options.map((opt) => {
        const optionValue = typeof opt === 'string' ? opt : opt.value;
        const optionLabel = typeof opt === 'string' ? opt : opt.label;
        const isActive = value === optionValue;

        return (
          <button
            key={optionValue}
            type="button"
            aria-pressed={isActive}
            disabled={disabled}
            onClick={() => onChange(optionValue)}
            className={`relative min-h-[34px] shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1 font-tech text-[12px] leading-tight tracking-tight transition-colors duration-150 ease-out disabled:pointer-events-none disabled:opacity-50 ${
              isActive
                ? 'border-[#C6FA32] font-semibold text-[#080A07]'
                : 'border-white/[0.14] bg-transparent text-[#A3AC97] hover:border-white/30 hover:text-[#F4F6EF]'
            }`}
          >
            {isActive && (
              <motion.span
                layoutId={`chip-active-${groupId}`}
                transition={prefersReduced ? { duration: 0 } : SPRING_PILL}
                className="absolute inset-0 rounded-full bg-[#C6FA32]"
                aria-hidden="true"
              />
            )}
            <span className="relative z-10">{optionLabel}</span>
          </button>
        );
      })}
    </div>
  );
}
