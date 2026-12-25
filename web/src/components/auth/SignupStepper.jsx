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
              ? 'border-[#B4EE2B]/55 bg-[#B4EE2B]/12 text-[#B4EE2B]'
              : 'border-[#B4EE2B]/30 bg-[#12160f] text-[#D5DCCF] hover:border-[#B4EE2B]/55 hover:text-[#B4EE2B]'
          }`}
        >
          <span
            className={`flex h-4 w-4 items-center justify-center rounded-full text-[9.5px] font-semibold ${
              step > 1 ? 'bg-[#B4EE2B] text-[#070907]' : 'bg-[#B4EE2B]/20 text-[#B4EE2B]'
            }`}
          >
            {step > 1 ? <Check className="h-2.5 w-2.5" aria-hidden="true" /> : '01'}
          </span>
          <span>Account</span>
        </button>

        <ArrowRight className="h-3.5 w-3.5 text-[#858F7D]" aria-hidden="true" />

        <div
          aria-current={step === 2 ? 'step' : undefined}
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 transition-colors ${
            step === 2
              ? 'border-[#B4EE2B]/55 bg-[#B4EE2B]/12 text-[#B4EE2B]'
              : 'border-white/10 bg-[#0D100B] text-[#8E9886]'
          }`}
        >
          <span
            className={`flex h-4 w-4 items-center justify-center rounded-full text-[9.5px] font-semibold ${
              step === 2 ? 'bg-[#B4EE2B]/20 text-[#B4EE2B]' : 'bg-white/[0.06] text-[#8E9886]'
            }`}
          >
            02
          </span>
          <span>Workspace</span>
        </div>
      </div>

      <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
        <motion.div
          className="h-full origin-left rounded-full bg-gradient-to-r from-[#5f8716] via-[#B4EE2B] to-[#C8F75E]"
          initial={false}
          animate={{ scaleX: step === 1 ? 0.5 : 1 }}
          transition={prefersReduced ? { duration: 0 } : { duration: 0.32, ease: EASE_EDITORIAL }}
        />
      </div>
    </div>
  );
}
