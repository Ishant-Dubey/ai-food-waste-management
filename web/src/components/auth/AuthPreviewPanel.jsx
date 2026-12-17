import { useCallback, useRef } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { Cpu, ShieldCheck, Sparkles } from 'lucide-react';
import { AmbientCanopyField } from '../AmbientCanopyField';
import { EASE_EDITORIAL } from '../../lib/motion';
import { DestinationPreview } from './DestinationPreview';

const MINI_SVR_PATH = 'M6,44 C26,40 42,30 62,33 C82,36 98,20 118,22 C138,24 156,12 178,8';
const MINI_SVR_AREA = `${MINI_SVR_PATH} L178,52 L6,52 Z`;

export function AuthPreviewPanel({ destination, selectedFacilityType, workspaceMode }) {
  const containerRef = useRef(null);
  const prefersReduced = useReducedMotion();

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const smoothX = useSpring(rawX, { stiffness: 160, damping: 24, mass: 0.7 });
  const smoothY = useSpring(rawY, { stiffness: 160, damping: 24, mass: 0.7 });
  const inverseX = useTransform(smoothX, (v) => -v * 0.72);
  const inverseY = useTransform(smoothY, (v) => -v * 0.72);

  const handlePointerMove = useCallback(
    (e) => {
      if (prefersReduced || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      rawX.set(nx * 14);
      rawY.set(ny * 10);
    },
    [prefersReduced, rawX, rawY]
  );

  const handlePointerLeave = useCallback(() => {
    rawX.set(0);
    rawY.set(0);
  }, [rawX, rawY]);

  return (
    <>
      {/* Desktop Layered Bioluminescent Preview Stage */}
      <div
        ref={containerRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="relative hidden min-h-[540px] items-center justify-center overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0B0E08]/75 p-8 lg:flex xl:p-10"
      >
        {/* Ambient lime radial glow + sparse canopy particles strictly inside preview stage */}
        <div
          className="verdant-aura-breathe pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 68% 58% at 56% 42%, rgba(198, 250, 50, 0.12) 0%, rgba(110, 148, 28, 0.05) 48%, rgba(8, 10, 7, 0) 78%)',
          }}
          aria-hidden="true"
        />

        <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-60" aria-hidden="true">
          <AmbientCanopyField density={26} interactive />
        </div>

        {/* Delicate decorative orbital SVG lines */}
        <svg
          viewBox="0 0 480 480"
          className="pointer-events-none absolute top-1/2 left-1/2 h-[460px] w-[460px] -translate-x-1/2 -translate-y-1/2 opacity-75"
          aria-hidden="true"
        >
          <circle
            cx="240"
            cy="240"
            r="210"
            fill="none"
            stroke="rgba(198, 250, 50, 0.10)"
            strokeDasharray="3 7"
            strokeWidth="1"
          />
          <g className="orbital-spin-slow">
            <ellipse
              cx="240"
              cy="240"
              rx="192"
              ry="84"
              transform="rotate(-22 240 240)"
              fill="none"
              stroke="rgba(198, 250, 50, 0.18)"
              strokeWidth="1"
            />
            <circle cx="62" cy="312" r="3" fill="#C6FA32" />
          </g>
          <g className="orbital-spin-reverse">
            <ellipse
              cx="240"
              cy="240"
              rx="164"
              ry="70"
              transform="rotate(26 240 240)"
              fill="none"
              stroke="rgba(244, 246, 239, 0.12)"
              strokeWidth="1"
            />
            <circle cx="388" cy="306" r="2.5" fill="#F4F6EF" />
          </g>
        </svg>

        {/* Composition Stack */}
        <div className="relative z-10 w-full max-w-[460px] py-8">
          {/* Floating Top-Right Waste Forecasting Benchmark Card */}
          <motion.div
            style={prefersReduced ? undefined : { x: smoothX, y: smoothY }}
            initial={prefersReduced ? false : { opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.1, ease: EASE_EDITORIAL }}
            className="reference-glass-panel relative z-20 ml-auto mb-[-16px] w-[296px] rounded-2xl border border-[#C6FA32]/28 p-4 shadow-2xl"
          >
            <div className="flex items-center justify-between font-tech text-[10px] uppercase tracking-[0.12em]">
              <span className="inline-flex items-center gap-1.5 text-[#C6FA32]">
                <span className="verdant-live-dot h-1.5 w-1.5 bg-[#C6FA32] text-[#C6FA32]" aria-hidden="true" />
                <Cpu className="h-3 w-3" aria-hidden="true" />
                <span>SVR Benchmark</span>
              </span>
              <span className="text-[#8C9580]">RBF Kernel</span>
            </div>

            <div className="mt-2.5 flex items-baseline justify-between gap-3">
              <div>
                <div className="font-sans text-2xl leading-none font-semibold text-[#F5F7F1] tabular-nums">0.9531</div>
                <div className="mt-1 font-tech text-[10px] whitespace-nowrap text-[#9CA590]">Test R² (2025 · 8,000 rows)</div>
              </div>
              <div className="text-right">
                <div className="font-sans text-base leading-none font-semibold whitespace-nowrap text-[#C6FA32] tabular-nums">~1.61 kg</div>
                <div className="mt-1 font-tech text-[10px] text-[#9CA590]">Test MAE</div>
              </div>
            </div>

            <svg viewBox="0 0 184 54" className="mt-2.5 h-10 w-full overflow-visible" aria-hidden="true">
              <defs>
                <linearGradient id="authMiniSvrFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#C6FA32" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="#C6FA32" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <path d={MINI_SVR_AREA} fill="url(#authMiniSvrFill)" />
              <motion.path
                d={MINI_SVR_PATH}
                fill="none"
                stroke="#C6FA32"
                strokeWidth="1.8"
                strokeLinecap="round"
                initial={prefersReduced ? { pathLength: 1 } : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.9, delay: 0.25, ease: EASE_EDITORIAL }}
              />
              {!prefersReduced && (
                <circle cx="178" cy="8" r="5" fill="rgba(198, 250, 50, 0.35)" className="verdant-chart-beacon" />
              )}
              <circle cx="178" cy="8" r="3" fill="#C6FA32" stroke="#080A07" strokeWidth="1.5" />
            </svg>
          </motion.div>

          {/* Main Workspace Destination Preview Card */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.05, ease: EASE_EDITORIAL }}
            className="reference-center-panel relative z-10 rounded-2xl border border-white/[0.12] p-6"
          >
            <div
              className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-[#C6FA32]/40 to-transparent"
              aria-hidden="true"
            />
            <DestinationPreview
              destination={destination}
              selectedFacilityType={selectedFacilityType}
              workspaceMode={workspaceMode}
            />
          </motion.div>

          {/* Secondary Floating Cold-Chain / SDG Card */}
          <motion.div
            style={prefersReduced ? undefined : { x: inverseX, y: inverseY }}
            initial={prefersReduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.16, ease: EASE_EDITORIAL }}
            className="reference-glass-panel relative z-20 mt-3 mr-auto w-[296px] rounded-2xl border border-white/[0.12] px-4 py-3.5"
          >
            <div className="flex items-center justify-between font-tech text-[10px] uppercase tracking-[0.12em]">
              <span className="inline-flex items-center gap-1.5 text-[#E4E9DC]">
                <Sparkles className="h-3 w-3 text-[#C6FA32]" aria-hidden="true" />
                <span>Cold-Chain Advisory</span>
              </span>
              <span className="rounded-full border border-[#C6FA32]/30 bg-[#C6FA32]/10 px-2 py-0.5 text-[9.5px] text-[#C6FA32]">
                UN SDG 12.3
              </span>
            </div>
            <p className="mt-1.5 text-[12px] leading-snug text-[#9CA590]">
              Rule-checked safety windows and human verification before surplus food handover.
            </p>
          </motion.div>
        </div>
      </div>

      {/* Mobile & Tablet Deliberate Compact Preview Below Form */}
      <div className="mt-8 space-y-3 lg:hidden">
        <div className="rounded-2xl border border-white/[0.09] bg-[#11150C]/90 p-5">
          <DestinationPreview
            destination={destination}
            selectedFacilityType={selectedFacilityType}
            workspaceMode={workspaceMode}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C6FA32]/20 bg-[#0C0F08] px-4 py-3 font-tech text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[#C6FA32]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>SVR Model Evaluation</span>
          </span>
          <span className="text-[#D7DDD0] tabular-nums">R² 0.9531 · MAE ~1.61 kg · 8,000 rows (2025)</span>
        </div>
      </div>
    </>
  );
}
