import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check } from 'lucide-react';
import { EASE_EDITORIAL } from '../../lib/motion';

export function SignupStepper({ step, onSelectStep }) {
  const prefersReduced = useReducedMotion();

  return (
    <div className="mb-6 space-y-2.5" aria-label="Signup progress">
      <div className="flex items-center gap-2 font-tech text-[11px]">
        <button
          type="button"
          onClick={() => step === 2 && onSelectStep(1)}
          disabled={step === 1}
          aria-current={step === 1 ? 'step' : undefined}
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 transition-colors ${
            step === 1
              ? 'border-[#C6FA32]/55 bg-[#C6FA32]/12 text-[#C6FA32]'
              : 'border-[#C6FA32]/30 bg-[#11150C] text-[#D7DDD0] hover:border-[#C6FA32]/55 hover:text-[#C6FA32]'
          }`}
        >
          <span
            className={`flex h-4 w-4 items-center justify-center rounded-full text-[9.5px] font-semibold ${
              step > 1 ? 'bg-[#C6FA32] text-[#080A07]' : 'bg-[#C6FA32]/20 text-[#C6FA32]'
            }`}
          >
            {step > 1 ? <Check className="h-2.5 w-2.5" aria-hidden="true" /> : '01'}
          </span>
          <span>01 Account</span>
        </button>

        <ArrowRight className="h-3.5 w-3.5 text-[#69725F]" aria-hidden="true" />

        <div
          aria-current={step === 2 ? 'step' : undefined}
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 transition-colors ${
            step === 2
              ? 'border-[#C6FA32]/55 bg-[#C6FA32]/12 text-[#C6FA32]'
              : 'border-white/10 bg-[#0C0F08] text-[#8C9580]'
          }`}
        >
          <span
            className={`flex h-4 w-4 items-center justify-center rounded-full text-[9.5px] font-semibold ${
              step === 2 ? 'bg-[#C6FA32]/20 text-[#C6FA32]' : 'bg-white/[0.06] text-[#8C9580]'
            }`}
          >
            02
          </span>
          <span>02 Workspace</span>
        </div>
      </div>

      <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
        <motion.div
          className="h-full origin-left rounded-full bg-gradient-to-r from-[#6E941C] via-[#C6FA32] to-[#D4FC65]"
          initial={false}
          animate={{ scaleX: step === 1 ? 0.5 : 1 }}
          transition={prefersReduced ? { duration: 0 } : { duration: 0.32, ease: EASE_EDITORIAL }}
        />
      </div>
    </div>
  );
}
