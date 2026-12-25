import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AnimatePresence,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Cpu,
  HeartHandshake,
  LayoutDashboard,
  Lock,
  ShieldCheck,
  Sparkles,
  ThermometerSnowflake,
} from 'lucide-react';
import { HeroStillBackdrop } from '../components/HeroStillBackdrop';
import { AmbientCanopyField } from '../components/AmbientCanopyField';
import { ChipGroup } from '../components/shared/ChipGroup';
import { CompositionBar } from '../components/shared/CompositionBar';
import { SurfaceCard } from '../components/shared/SurfaceCard';
import { useAuthState, useDataState, useStatusState } from '../context/AppContext';
import { api } from '../lib/api';
import { computeOfflineAnalytics } from '../lib/offlineAnalytics';
import { buildSearchString, CATEGORY_STORAGE_GUIDELINES } from '../lib/workflow';
import {
  CountUpMetric,
  RevealSection,
  ScrollParallax,
  SpotlightCard,
  StaggerCard,
  StaggerGrid,
} from '../components/motion/MotionPrimitives';
import { EASE_EDITORIAL, SPRING_PILL, VIEWPORT_ONCE } from '../lib/motion';

const ParticleScatterHero = lazy(() =>
  import('../components/ParticleScatterHero').then((m) => ({ default: m.ParticleScatterHero }))
);

const BENCHMARK_BUSINESS_OPTIONS = ['All', 'Supermarket', 'Restaurant', 'Cloud Kitchen', 'Cafeteria'];

const TIMELINE_LANES = [
  { label: '08:00', blocks: [{ left: '41%', width: '16%', active: false, dir: 'right' }] },
  {
    label: '10:00',
    blocks: [
      { left: '8%', width: '28%', active: false, dir: 'left' },
      { left: '41%', width: '23%', active: true, dir: 'right' },
    ],
  },
  {
    label: '12:00',
    blocks: [
      { left: '15%', width: '37%', active: true, dir: 'left' },
      { left: '58%', width: '26%', active: false, dir: 'right' },
    ],
  },
  {
    label: '14:00',
    blocks: [
      { left: '26%', width: '14%', active: false, dir: 'right' },
      { left: '53%', width: '28%', active: true, dir: 'left' },
    ],
  },
  {
    label: '16:00',
    blocks: [
      { left: '4%', width: '23%', active: false, dir: 'right' },
      { left: '36%', width: '19%', active: false, dir: 'left' },
      { left: '72%', width: '22%', active: false, dir: 'left' },
    ],
  },
];

const CenterForecastChart = memo(function CenterForecastChart({ weekdayData, isLiveOnly = false }) {
  const prefersReduced = useReducedMotion();
  const chartRef = useRef(null);
  const inView = useInView(chartRef, { amount: 0.05 });
  const [hoveredDayIdx, setHoveredDayIdx] = useState(null);
  const days = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const liveDays = (weekdayData || []).map((d) => ({
    day: String(d.weekday || '').slice(0, 3).toUpperCase(),
    val: Number(d.avg_waste) || 0,
  }));
  const source = isLiveOnly
    ? liveDays.slice(0, 7)
    : weekdayData && weekdayData.length >= 6
      ? weekdayData.slice(0, 6).map((d, i) => ({ day: days[i], val: Number(d.avg_waste) || 0 }))
      : [
          { day: 'MON', val: 5.7 },
          { day: 'TUE', val: 5.4 },
          { day: 'WED', val: 4.9 },
          { day: 'THU', val: 6.7 },
          { day: 'FRI', val: 5.8 },
          { day: 'SAT', val: 5.9 },
        ];

  if (source.length === 0) {
    return (
      <div
        ref={chartRef}
        className="mt-3 flex min-h-[128px] flex-col items-center justify-center rounded-xl border border-dashed border-white/12 bg-[#0A0D08]/35 px-4 py-5 text-center"
      >
        <div className="font-tech text-[11px] uppercase tracking-[0.1em] text-[#A2AD9B]">
          No weekday trend yet
        </div>
        <p className="mt-1 max-w-[230px] text-[12px] leading-snug text-[#8E9886]">
          Log inventory batches across days to chart your average daily waste.
        </p>
      </div>
    );
  }

  const width = 320;
  const height = 92;
  const padX = 14;
  const padTop = 12;
  const padBottom = 20;
  const plotH = height - padTop - padBottom;
  const isSinglePoint = source.length === 1;
  const stepX = isSinglePoint ? 0 : (width - padX * 2) / (source.length - 1);

  const vals = source.map((s) => Number(s.val) || 0);
  const rawMax = Math.max(...vals, 1);
  const rawMin = vals.length > 0 ? Math.min(...vals) : 0;
  const rawSpan = rawMax - rawMin || 1;
  const domainMin = Math.max(0, rawMin - rawSpan * 0.25);
  const domainMax = rawMax + rawSpan * 0.15;
  const domainSpan = domainMax - domainMin || 1;

  const points = source.map((s, idx) => {
    const x = isSinglePoint ? width / 2 : padX + idx * stepX;
    const norm = (s.val - domainMin) / domainSpan;
    const y = padTop + (1 - norm) * plotH;
    return [x, Math.max(padTop, Math.min(height - padBottom, y))];
  });

  const linePath = isSinglePoint
    ? ''
    : points
        .map(([x, y], i) => {
          if (i === 0) return `M${x.toFixed(1)},${y.toFixed(1)}`;
          const [px, py] = points[i - 1];
          const cx = (px + x) / 2;
          return `C${cx.toFixed(1)},${py.toFixed(1)} ${cx.toFixed(1)},${y.toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');
  const areaPath = isSinglePoint
    ? ''
    : `${linePath} L${points[points.length - 1][0].toFixed(1)},${height} L${points[0][0].toFixed(1)},${height} Z`;

  const clampedIdx =
    hoveredDayIdx !== null && hoveredDayIdx < source.length ? hoveredDayIdx : source.length - 1;
  const activeDayIdx = clampedIdx;
  const [activeX, activeY] = points[activeDayIdx];
  const activeSource = source[activeDayIdx];

  return (
    <div
      ref={chartRef}
      data-anim-paused={!inView ? 'true' : undefined}
      className="mt-3"
      onMouseLeave={() => setHoveredDayIdx(null)}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2 font-tech text-[10.5px]">
        <span className="text-[#8E9886]">
          {isLiveOnly && source.length < 6
            ? `Weekday avg (${source.length} day${source.length === 1 ? '' : 's'} logged)`
            : 'Weekday avg waste'}
        </span>
        <span className="font-medium text-[#B4EE2B] tabular-nums">
          {activeSource.day} · {activeSource.val.toFixed(2)} kg
        </span>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-[88px] w-full overflow-visible md:h-[96px]" aria-hidden="true">
          <defs>
            <linearGradient id="refCenterFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#B4EE2B" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#B4EE2B" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          <line
            x1={padX}
            y1={padTop + plotH * 0.5}
            x2={width - padX}
            y2={padTop + plotH * 0.5}
            stroke="rgba(255,255,255,0.07)"
            strokeWidth="1"
            strokeDasharray="2 4"
          />
          <line
            x1={padX}
            y1={height - 1}
            x2={width - padX}
            y2={height - 1}
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="1"
          />

          <g className="opacity-45">
            {points.map(([x, y], idx) => {
              const isBarActive = idx === activeDayIdx;
              return (
                <rect
                  key={idx}
                  x={x - 3}
                  y={Math.min(height - 6, y + 6)}
                  width="6"
                  height={Math.max(4, height - Math.min(height - 6, y + 6))}
                  rx="2"
                  fill={isBarActive ? '#B4EE2B' : 'rgba(180,238,43,0.45)'}
                  style={
                    prefersReduced
                      ? { opacity: isBarActive ? 0.65 : 0.22 }
                      : {
                          '--bar-min': isBarActive ? 0.5 : 0.16,
                          '--bar-max': isBarActive ? 0.78 : 0.3,
                          animationDelay: `${idx * 0.25}s`,
                        }
                  }
                  className={`chart-bar-pulse ${prefersReduced ? '' : 'verdant-chart-bar-anim'}`}
                />
              );
            })}
          </g>

          <g className="chart-rise-group">
            {!isSinglePoint && <path d={areaPath} fill="url(#refCenterFill)" />}
            {!isSinglePoint && (
              <motion.path
                d={linePath}
                fill="none"
                stroke="#B4EE2B"
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
                initial={prefersReduced ? { pathLength: 1 } : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.9, delay: 0.35, ease: EASE_EDITORIAL }}
              />
            )}
            <line
              x1={activeX}
              y1={activeY + 4}
              x2={activeX}
              y2={height - 1}
              stroke="rgba(180, 238, 43, 0.45)"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
            {!prefersReduced && (
              <circle
                cx={activeX}
                cy={activeY}
                r="6"
                fill="rgba(180, 238, 43, 0.3)"
                className="verdant-chart-beacon hidden md:block"
              />
            )}
            <circle cx={activeX} cy={activeY} r="3.75" fill="#B4EE2B" stroke="#070907" strokeWidth="1.5" />
          </g>
        </svg>
      </div>
      <div
        style={{ gridTemplateColumns: `repeat(${source.length}, minmax(0, 1fr))` }}
        className="mt-1.5 grid gap-1 font-tech text-[10.5px] tracking-[0.04em] text-[#A2AD9B]"
      >
        {source.map((item, idx) => (
          <button
            key={item.day}
            type="button"
            aria-label={`${item.day}: ${item.val} kg average waste`}
            aria-pressed={idx === activeDayIdx}
            onMouseEnter={() => setHoveredDayIdx(idx)}
            onFocus={() => setHoveredDayIdx(idx)}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setHoveredDayIdx(idx);
            }}
            className={`inline-flex min-h-[36px] cursor-pointer items-center justify-center rounded-md px-1 transition-colors md:min-h-[26px] ${
              idx === activeDayIdx
                ? 'bg-[#B4EE2B]/14 font-medium text-[#B4EE2B]'
                : 'hover:bg-white/[0.04] hover:text-[#F5F7F2]'
            }`}
          >
            {item.day}
          </button>
        ))}
      </div>
    </div>
  );
});

const PILL_STYLES = [
  'bg-[#B4EE2B] text-[#070907] border-transparent font-semibold',
  'bg-[#B4EE2B]/12 text-[#B4EE2B] border-[#B4EE2B]/55',
  'bg-white/[0.14] text-[#F5F7F2] border-transparent',
  'bg-transparent text-[#B2BCAA] border-white/20',
];

const WasteLogsPreviewCard = memo(function WasteLogsPreviewCard({
  activityItems,
  isUnauthenticated,
  isLiveOnly = false,
}) {
  const prefersReduced = useReducedMotion();
  const cardRef = useRef(null);
  const inView = useInView(cardRef, { amount: 0.1 });
  const [activeLogIdx, setActiveLogIdx] = useState(0);

  useEffect(() => {
    if (prefersReduced || !inView || activityItems.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveLogIdx((prev) => (prev + 1) % activityItems.length);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [prefersReduced, inView, activityItems.length]);

  return (
    <div
      ref={cardRef}
      data-anim-paused={!inView ? 'true' : undefined}
      className="hero-float-left order-3 w-full md:col-span-1 lg:order-1 lg:w-[31.5%]"
    >
      <Link
        to={isUnauthenticated ? '/login?redirect=%2Fdashboard' : '/dashboard'}
        className="flashcard-left reference-glass-panel group flex w-full flex-col rounded-2xl border border-white/[0.1] p-4 hover:z-30 hover:border-[#B4EE2B]/45 md:border-white/[0.12] md:p-5 lg:min-h-[340px]"
      >
        <div className="mb-3 flex items-center justify-between font-tech text-xs text-[#E4E9DF] md:mb-3.5">
          <span className="inline-flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-[#B4EE2B] md:hidden" aria-hidden="true" />
            <span className="hidden md:inline-flex" aria-hidden="true">
              <span className="verdant-live-dot h-1.5 w-1.5 bg-[#B4EE2B] text-[#B4EE2B]" />
            </span>
            <span>Waste logs</span>
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] text-[#A2AD9B] transition-colors group-hover:text-[#B4EE2B]">
            {isUnauthenticated && <Lock className="h-3 w-3" aria-hidden="true" />}
            <span>Dashboard →</span>
          </span>
        </div>

        <div className="flex flex-1 flex-col gap-2">
          {activityItems.length === 0 ? (
            <div className="flex min-h-[208px] flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-white/12 bg-[#0A0D08]/35 px-4 py-6 text-center">
              <div className="font-tech text-[11px] uppercase tracking-[0.1em] text-[#A2AD9B]">
                {isLiveOnly ? 'No live logs yet' : 'No activity recorded yet'}
              </div>
              <p className="mt-1.5 max-w-[200px] text-[12px] leading-snug text-[#8E9886]">
                Log your first inventory batch on the Dashboard to preview recent entries here.
              </p>
              <span className="mt-3 rounded-full border border-[#B4EE2B]/35 bg-[#B4EE2B]/10 px-3 py-1 font-tech text-[10.5px] text-[#B4EE2B]">
                Log batch →
              </span>
            </div>
          ) : (
            <>
              {activityItems.map((item, idx) => {
                const isHeartbeatActive = !prefersReduced && idx === activeLogIdx % activityItems.length;
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition-[border-color,background-color] duration-500 group-hover:border-[#B4EE2B]/25 md:py-2 ${
                      isHeartbeatActive
                        ? 'border-white/[0.08] bg-[#0A0D08]/55 md:border-[#B4EE2B]/38 md:bg-[#B4EE2B]/[0.08]'
                        : 'border-white/[0.08] bg-[#0A0D08]/55 md:bg-[#0A0D08]/45'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-tech text-[10px] font-medium transition-colors duration-500 ${
                          isHeartbeatActive
                            ? 'bg-white/[0.12] text-[#F5F7F2] md:bg-[#B4EE2B]/25 md:text-[#B4EE2B]'
                            : 'bg-white/[0.12] text-[#F5F7F2] md:bg-white/[0.14]'
                        }`}
                      >
                        {item.code}
                      </span>
                      <span className="truncate font-tech text-[11px] text-[#E4E9DF]">{item.label}</span>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 font-tech text-[10px] leading-tight ${
                        PILL_STYLES[item.styleIdx]
                      }`}
                    >
                      {item.pill}
                    </span>
                  </div>
                );
              })}
              {isLiveOnly && activityItems.length < 4 && (
                <div className="rounded-lg border border-dashed border-white/10 bg-[#0A0D08]/25 px-3 py-2 text-center font-tech text-[10.5px] text-[#8E9886]">
                  {4 - activityItems.length} more slot{4 - activityItems.length === 1 ? '' : 's'} — log another batch
                </div>
              )}
            </>
          )}
        </div>
      </Link>
    </div>
  );
});

const SurplusTimelinePreviewCard = memo(function SurplusTimelinePreviewCard() {
  const prefersReduced = useReducedMotion();
  const cardRef = useRef(null);
  const inView = useInView(cardRef, { amount: 0.05 });
  const rectRef = useRef(null);
  const inactiveBlockRefs = useRef([]);
  const rawPct = useMotionValue(41);
  const smoothPct = useSpring(rawPct, { stiffness: 300, damping: 28, mass: 0.6 });
  const scrubberX = useTransform(smoothPct, (v) => `${v}%`);
  const [activeBucket, setActiveBucket] = useState(2); // 41% sits closest to 12:00 (index 2)

  const syncBlockHits = useCallback((pct) => {
    const entries = inactiveBlockRefs.current;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (!entry?.el) continue;
      const hit = pct >= entry.start && pct <= entry.end;
      if (hit) {
        entry.el.setAttribute('data-timeline-hit', 'true');
      } else {
        entry.el.removeAttribute('data-timeline-hit');
      }
    }
  }, []);

  const handleMouseEnter = useCallback((e) => {
    rectRef.current = e.currentTarget.getBoundingClientRect();
  }, []);

  const handleMouseMove = useCallback(
    (e) => {
      if (prefersReduced) return;
      const rect = rectRef.current || e.currentTarget.getBoundingClientRect();
      rectRef.current = rect;
      if (rect.width <= 0) return;
      const pct = Math.max(8, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
      rawPct.set(pct);

      const nextBucket = Math.min(
        TIMELINE_LANES.length - 1,
        Math.max(0, Math.round((pct / 100) * (TIMELINE_LANES.length - 1)))
      );
      setActiveBucket((prev) => (prev === nextBucket ? prev : nextBucket));
      syncBlockHits(pct);
    },
    [prefersReduced, rawPct, syncBlockHits]
  );

  const handleMouseLeave = useCallback(() => {
    rectRef.current = null;
    rawPct.set(41);
    setActiveBucket(2);
    syncBlockHits(41);
  }, [rawPct, syncBlockHits]);

  let inactiveRefCursor = 0;

  return (
    <div
      ref={cardRef}
      data-anim-paused={!inView ? 'true' : undefined}
      className="hero-float-right order-3 hidden w-full md:col-span-1 md:block lg:w-[31.5%]"
    >
      <Link
        to="/analysis"
        onMouseEnter={handleMouseEnter}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="flashcard-right reference-glass-panel group block w-full rounded-2xl border border-white/[0.12] p-5 hover:z-30 hover:border-[#B4EE2B]/45 lg:min-h-[340px]"
      >
        <div className="mb-3 flex items-center justify-between font-tech text-xs text-[#E4E9DF]">
          <span className="inline-flex items-center gap-2">
            <span className="verdant-live-dot h-1.5 w-1.5 bg-[#B4EE2B] text-[#B4EE2B]" aria-hidden="true" />
            <span>Surplus timeline</span>
          </span>
          <span className="text-[11px] text-[#A2AD9B] transition-colors group-hover:text-[#B4EE2B]">
            Analysis →
          </span>
        </div>

        <div className="mb-2.5 flex justify-between font-tech text-[10.5px] text-[#A9B3A1]">
          {TIMELINE_LANES.map((t, idx) => (
            <span
              key={t.label}
              className={`transition-colors duration-200 ${idx === activeBucket ? 'font-medium text-[#B4EE2B]' : ''}`}
            >
              {t.label}
            </span>
          ))}
        </div>

        <div className="relative space-y-2.5 border-t border-white/[0.08] pt-3">
          <div className="pointer-events-none absolute inset-0 grid grid-cols-4">
            <div className="border-r border-white/[0.05]" />
            <div className="border-r border-white/[0.05]" />
            <div className="border-r border-white/[0.05]" />
            <div />
          </div>

          <motion.div
            aria-hidden="true"
            style={prefersReduced ? { x: '41%' } : { x: scrubberX }}
            className="pointer-events-none absolute top-[-4px] right-0 bottom-0 left-0 z-10 will-change-transform"
          >
            <div className="relative h-full w-px bg-[#B4EE2B]/85 shadow-[0_0_8px_rgba(180,238,43,0.55)]">
              <span className="verdant-live-dot absolute -top-0.5 -left-[3px] h-[6px] w-[6px] bg-[#B4EE2B] text-[#B4EE2B]" />
            </div>
          </motion.div>

          {TIMELINE_LANES.map((lane, laneIdx) => (
            <div key={lane.label} className="relative h-[20px]">
              {lane.blocks.map((blk, i) => {
                const startPct = parseFloat(blk.left);
                const endPct = startPct + parseFloat(blk.width);
                const isInitiallyHit = !blk.active && 41 >= startPct && 41 <= endPct;
                const refIdx = !blk.active ? inactiveRefCursor++ : -1;
                return (
                  <span
                    key={i}
                    ref={
                      !blk.active
                        ? (el) => {
                            inactiveBlockRefs.current[refIdx] = el ? { el, start: startPct, end: endPct } : null;
                          }
                        : undefined
                    }
                    data-timeline-hit={isInitiallyHit ? 'true' : undefined}
                    style={{
                      left: blk.left,
                      width: blk.width,
                      animationDelay: blk.active && !prefersReduced ? `${(laneIdx + i) * 0.45}s` : undefined,
                    }}
                    className={`absolute top-0 bottom-0 overflow-hidden rounded-[4px] transition-colors duration-200 ${
                      blk.dir === 'right' ? 'timeline-block-right' : 'timeline-block-left'
                    } ${
                      blk.active
                        ? `bg-[#B4EE2B] shadow-[0_0_12px_rgba(180,238,43,0.28)] ${
                            prefersReduced ? '' : 'verdant-timeline-pulse'
                          }`
                        : 'bg-white/[0.16]'
                    }`}
                  >
                    {blk.active && !prefersReduced && (
                      <span
                        aria-hidden="true"
                        style={{ animationDelay: `${laneIdx * 0.65}s` }}
                        className="verdant-timeline-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/45 to-transparent"
                      />
                    )}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </Link>
    </div>
  );
});

const DecisionPipelineSection = memo(function DecisionPipelineSection() {
  const prefersReduced = useReducedMotion();
  const pipelineRef = useRef(null);
  const pipelineInView = useInView(pipelineRef, { amount: 0.25 });
  const [activePipelineIdx, setActivePipelineIdx] = useState(0);
  const [pipelinePaused, setPipelinePaused] = useState(false);

  useEffect(() => {
    if (prefersReduced || !pipelineInView || pipelinePaused) return;
    const timer = window.setInterval(() => {
      setActivePipelineIdx((prev) => (prev + 1) % PIPELINE_STEPS.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [prefersReduced, pipelineInView, pipelinePaused]);

  return (
    <RevealSection className="mt-14" delay={0.04}>
      <div ref={pipelineRef} data-anim-paused={!pipelineInView ? 'true' : undefined}>
        <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 font-tech text-[11px] uppercase tracking-[0.14em] text-[#B4EE2B]">
              <span className="verdant-live-dot h-1.5 w-1.5 bg-[#B4EE2B] text-[#B4EE2B]" aria-hidden="true" />
              <span>Decision Pipeline</span>
            </div>
            <h3 className="mt-1.5 font-editorial text-3xl text-[#F6F8F3] sm:text-4xl">
              From inventory signal to <em className="italic text-[#B4EE2B]">verified surplus action.</em>
            </h3>
          </div>
          <Link to="/about" className="group inline-flex items-center gap-1 font-tech text-xs text-[#A2AD9B] hover:text-[#B4EE2B]">
            <span>Inspect full architecture</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        </div>

        <SurfaceCard
          className="overflow-hidden"
          onMouseEnter={() => setPipelinePaused(true)}
          onMouseLeave={() => setPipelinePaused(false)}
          onFocus={() => setPipelinePaused(true)}
          onBlur={() => setPipelinePaused(false)}
        >
          <div className="grid grid-cols-1 divide-y divide-white/[0.08] md:grid-cols-4 md:divide-x md:divide-y-0">
            {PIPELINE_STEPS.map((item, idx) => {
              const isActive = idx === activePipelineIdx;
              return (
                <button
                  key={item.step}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => {
                    setActivePipelineIdx(idx);
                    setPipelinePaused(true);
                  }}
                  className={`relative p-5 text-left transition-colors ${
                    isActive ? 'bg-[#B4EE2B]/[0.07]' : 'hover:bg-white/[0.025]'
                  }`}
                >
                  {isActive && (
                    <>
                      <motion.span
                        layoutId={prefersReduced ? undefined : 'pipeline-active-bar'}
                        transition={SPRING_PILL}
                        className="pointer-events-none absolute top-0 right-4 left-4 h-[2px] rounded-full bg-[#B4EE2B]"
                        aria-hidden="true"
                      />
                      {!prefersReduced && pipelineInView && !pipelinePaused && (
                        <motion.span
                          key={`progress-${activePipelineIdx}`}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: 4.5, ease: 'linear' }}
                          className="pointer-events-none absolute right-4 bottom-0 left-4 h-[1.5px] origin-left rounded-full bg-[#B4EE2B]/45"
                          aria-hidden="true"
                        />
                      )}
                    </>
                  )}
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-full border font-tech text-xs font-medium transition-colors ${
                        isActive
                          ? 'border-[#B4EE2B] bg-[#B4EE2B] font-semibold text-[#070907] shadow-[0_0_14px_rgba(180,238,43,0.4)]'
                          : 'border-[#B4EE2B]/40 bg-[#B4EE2B]/[0.08] text-[#B4EE2B]'
                      }`}
                    >
                      {item.step}
                    </span>
                    {idx < PIPELINE_STEPS.length - 1 && (
                      <ArrowRight
                        className={`hidden h-3.5 w-3.5 transition-transform md:block ${
                          isActive ? 'translate-x-0.5 text-[#B4EE2B]' : 'text-[#8E9886]'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <h4 className={`mt-4 text-sm font-semibold ${isActive ? 'text-[#B4EE2B]' : 'text-[#F5F7F2]'}`}>
                    {item.title}
                  </h4>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#A2AD9B]">{item.detail}</p>
                </button>
              );
            })}
          </div>

          <div className="relative overflow-hidden border-t border-white/[0.08] bg-[#0A0D08]/50 px-5 py-3">
            {!prefersReduced && (
              <div
                className="pipeline-beam pointer-events-none absolute top-0 left-0 h-px w-24 bg-gradient-to-r from-transparent via-[#B4EE2B] to-transparent"
                aria-hidden="true"
              />
            )}
            <AnimatePresence mode="wait">
              <motion.div
                key={activePipelineIdx}
                initial={prefersReduced ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
                className="flex flex-wrap items-center justify-between gap-2 font-tech text-xs"
              >
                <span className="inline-flex items-center gap-2 text-[#B4EE2B]">
                  <span className="verdant-live-dot h-1.5 w-1.5 bg-[#B4EE2B] text-[#B4EE2B]" aria-hidden="true" />
                  Stage {PIPELINE_STEPS[activePipelineIdx].step} · {PIPELINE_STEPS[activePipelineIdx].telemetryTag}
                </span>
                <span className="text-[#D5DCCF]">{PIPELINE_STEPS[activePipelineIdx].telemetrySample}</span>
              </motion.div>
            </AnimatePresence>
          </div>
        </SurfaceCard>
      </div>
    </RevealSection>
  );
});

const PIPELINE_STEPS = [
  {
    step: '01',
    title: 'Operational Inputs',
    detail: 'Log facility type, food category, purchase volume, daily demand, shelf life, temperature, and weather.',
    telemetryTag: 'Input Schema',
    telemetrySample: 'Supermarket · Prepared Food · 140 kg order · 95 kg demand · 18.5°C',
  },
  {
    step: '02',
    title: 'Cyclical Encoding',
    detail: 'Calendar dates convert into sin/cos weekday and seasonal features paired with StandardScaler normalization.',
    telemetryTag: 'Feature Transform',
    telemetrySample: 'weekday_sin/cos · month_sin/cos · StandardScaler(μ=0, σ=1)',
  },
  {
    step: '03',
    title: 'RBF SVR Inference',
    detail: 'Fine-tuned Support Vector Regressor (C=100, γ=0.01) estimates expected waste volume in kilograms.',
    telemetryTag: 'Regression Output',
    telemetrySample: 'K(x, x′) = exp(−0.01‖Δ‖²) · Test R² = 0.9531 · Test MAE ≈ 1.61 kg',
  },
  {
    step: '04',
    title: 'Donation Triage',
    detail: 'Separate rule evaluation checks safe cold-chain windows before human verification for surplus recovery.',
    telemetryTag: 'Safety Review',
    telemetrySample: 'Cold-chain check · On-site verification checklist · Recipient handoff',
  },
];

const CategoryBenchmarksSection = memo(function CategoryBenchmarksSection({
  dashboardData,
  kpis,
  metadata,
  apiStatus,
  authStatus,
  businessScopeFilter,
  dashboardDataScope,
  isUnauthenticated,
}) {
  const prefersReduced = useReducedMotion();
  const spotlightRef = useRef(null);
  const spotlightInView = useInView(spotlightRef, { amount: 0.05 });
  const [selectedBusiness, setSelectedBusiness] = useState('All');
  const [selectedCategoryName, setSelectedCategoryName] = useState('Prepared Food');
  const [businessCategories, setBusinessCategories] = useState(null);
  const [loadingBenchmarks, setLoadingBenchmarks] = useState(false);
  const benchmarkCacheRef = useRef({});
  const isLiveOnly = authStatus === 'authenticated' && dashboardDataScope === 'live';

  useEffect(() => {
    if (selectedBusiness === 'All') {
      setBusinessCategories(null);
      setLoadingBenchmarks(false);
      return;
    }

    const cacheKey = `${apiStatus}:${authStatus}:${businessScopeFilter || 'public'}:${dashboardDataScope}:${selectedBusiness}`;
    const cached = benchmarkCacheRef.current[cacheKey];
    if (cached) {
      setBusinessCategories(cached);
      setLoadingBenchmarks(false);
      return;
    }

    let cancelled = false;
    setLoadingBenchmarks(true);

    const fetchSlice = async () => {
      try {
        const res =
          apiStatus === 'online'
            ? await api.getAnalytics(
                { business_type: selectedBusiness },
                authStatus === 'authenticated'
                  ? { business_id: businessScopeFilter, scope: dashboardDataScope }
                  : {}
              )
            : isLiveOnly
              ? { by_category: [] }
              : await computeOfflineAnalytics({ business_type: selectedBusiness });
        if (cancelled) return;
        const rows = res.by_category || [];
        benchmarkCacheRef.current[cacheKey] = rows;
        setBusinessCategories(rows);
      } catch {
        if (isLiveOnly) {
          if (!cancelled) setBusinessCategories([]);
          return;
        }
        try {
          const res = await computeOfflineAnalytics({ business_type: selectedBusiness });
          if (cancelled) return;
          const rows = res.by_category || [];
          setBusinessCategories(rows);
        } catch {
          if (!cancelled) {
            setSelectedBusiness('All');
            setBusinessCategories(null);
          }
        }
      } finally {
        if (!cancelled) setLoadingBenchmarks(false);
      }
    };

    fetchSlice();
    return () => {
      cancelled = true;
    };
  }, [selectedBusiness, apiStatus, authStatus, businessScopeFilter, dashboardDataScope, isLiveOnly]);

  const categories =
    selectedBusiness !== 'All' && businessCategories ? businessCategories : dashboardData.by_category || [];
  const activeCategory = categories.find((c) => c.category === selectedCategoryName) || categories[0] || null;
  const activeCategoryPreset = activeCategory ? metadata.category_presets?.[activeCategory.category] : null;
  const activeCategoryGuide = activeCategory ? CATEGORY_STORAGE_GUIDELINES[activeCategory.category] : null;
  const maxCategoryWaste = Math.max(...categories.map((c) => Number(c.total_waste) || 0), 1);
  const benchmarkRecordCount =
    selectedBusiness === 'All'
      ? kpis.total_records
      : categories.reduce((sum, c) => sum + (Number(c.records) || 0), 0);

  const spotlightQuery = activeCategory
    ? buildSearchString({
        source: 'overview',
        food_category: activeCategory.category,
        business_type: selectedBusiness !== 'All' ? selectedBusiness : undefined,
      })
    : '';

  return (
    <RevealSection className="verdant-deferred-section mt-12 grid grid-cols-1 gap-8 lg:grid-cols-12" delay={0.04}>
      <div className="lg:col-span-7">
        <SurfaceCard className="flex h-full min-w-0 flex-col p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-tech text-xs uppercase tracking-[0.12em] text-[#E4E9DF]">
                {isLiveOnly ? 'My Business Category Breakdown' : 'Historical Category Benchmarks'}
              </div>
              <p className="mt-1 text-[13px] text-[#A2AD9B]">
                {selectedBusiness === 'All'
                  ? isLiveOnly
                    ? `Select any category row to inspect storage thresholds · ${kpis.total_records.toLocaleString('en-US')} live ${kpis.total_records === 1 ? 'log' : 'logs'}`
                    : `Select any category row to inspect storage thresholds · ${kpis.total_records.toLocaleString('en-US')} records (2025)`
                  : `${selectedBusiness} · Select any row to inspect · ${benchmarkRecordCount.toLocaleString('en-US')} ${isLiveOnly ? 'live logs' : 'records'}`}
              </p>
            </div>
            <Link
              to={`/analysis${selectedBusiness !== 'All' ? `?business_type=${encodeURIComponent(selectedBusiness)}` : ''}`}
              className="group inline-flex shrink-0 items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 font-tech text-xs whitespace-nowrap text-[#B4EE2B] transition hover:border-[#B4EE2B]/45"
            >
              <span>Explore filters</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <ChipGroup
            options={BENCHMARK_BUSINESS_OPTIONS}
            value={selectedBusiness}
            onChange={setSelectedBusiness}
            ariaLabel="Filter category benchmarks by business type"
            className="mb-4"
          />

          <div
            tabIndex={0}
            role="region"
            aria-label="Historical category benchmarks table"
            className={`w-full overflow-x-auto transition-opacity ${loadingBenchmarks ? 'opacity-60' : 'opacity-100'}`}
          >
            <table className="w-full min-w-[460px] text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] font-tech text-[11px] uppercase tracking-wider text-[#A2AD9B]">
                  <th scope="col" className="py-2.5 pr-3 font-medium">Category</th>
                  <th scope="col" className="whitespace-nowrap py-2.5 pr-3 text-right font-medium">Total Waste</th>
                  <th scope="col" className="whitespace-nowrap py-2.5 pr-3 text-right font-medium">Mean / Log</th>
                  <th scope="col" className="whitespace-nowrap py-2.5 pr-3 text-right font-medium">Avg Shelf</th>
                  <th scope="col" className="whitespace-nowrap py-2.5 text-right font-medium">Donations</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {categories.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center">
                      <div className="font-tech text-xs text-[#A2AD9B]">
                        {selectedBusiness === 'All'
                          ? isLiveOnly
                            ? 'No live inventory logs recorded for your business yet.'
                            : 'No category benchmark rows available.'
                          : `No ${selectedBusiness} logs recorded in the active scope yet.`}
                      </div>
                      <p className="mt-1 text-[12px] text-[#8E9886]">
                        Log batches on the Dashboard or switch back to With 2025 Baseline to compare categories.
                      </p>
                    </td>
                  </tr>
                ) : (
                  categories.map((cat, idx) => {
                  const isSelected = activeCategory?.category === cat.category;
                  return (
                    <tr
                      key={cat.category}
                      onClick={() => setSelectedCategoryName(cat.category)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#B4EE2B]/[0.09]' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <td className="py-2.5 pr-3 font-medium text-[#E6EBE1]">
                        <button
                          type="button"
                          aria-pressed={isSelected}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCategoryName(cat.category);
                          }}
                          className="inline-flex w-full items-center justify-between gap-2 text-left"
                        >
                          <span className="inline-flex items-center gap-2">
                            <span
                              className={`h-1.5 w-1.5 rounded-full transition-colors ${
                                isSelected ? 'bg-[#B4EE2B]' : 'bg-white/25'
                              }`}
                              aria-hidden="true"
                            />
                            <span className={isSelected ? 'text-[#B4EE2B]' : undefined}>{cat.category}</span>
                          </span>
                          {isSelected && (
                            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#B4EE2B]" aria-hidden="true" />
                          )}
                        </button>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-tech tabular-nums text-[#F5F7F2]">
                        <div>{cat.total_waste.toLocaleString('en-US')} kg</div>
                        <div className="mt-1.5 ml-auto h-[3px] w-full max-w-[100px] overflow-hidden rounded-full bg-white/[0.07]">
                          <motion.div
                            className={`h-full origin-left rounded-full ${isSelected || idx === 0 ? 'bg-[#B4EE2B]' : 'bg-white/[0.24]'}`}
                            style={{ width: `${Math.max(4, (cat.total_waste / maxCategoryWaste) * 100)}%` }}
                            initial={prefersReduced ? { scaleX: 1 } : { scaleX: 0 }}
                            whileInView={{ scaleX: 1 }}
                            viewport={VIEWPORT_ONCE}
                            transition={{ duration: 0.55, delay: idx * 0.05, ease: EASE_EDITORIAL }}
                          />
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-tech tabular-nums text-[#B4EE2B]">
                        {cat.avg_waste} kg
                      </td>
                      <td className="py-2.5 pr-3 text-right font-tech tabular-nums text-[#D5DCCF]">
                        {cat.avg_shelf_life} d
                      </td>
                      <td className="py-2.5 text-right font-tech tabular-nums text-[#D5DCCF]">
                        {cat.donations}
                      </td>
                    </tr>
                  );
                })
                )}
              </tbody>
            </table>
          </div>
        </SurfaceCard>
      </div>

      <div ref={spotlightRef} data-anim-paused={!spotlightInView ? 'true' : undefined} className="lg:col-span-5">
        <SurfaceCard variant="accent" className="relative flex h-full min-w-0 flex-col justify-between overflow-hidden p-6">
          <div
            className="verdant-hairline-glide pointer-events-none absolute top-0 left-0 h-px w-1/2 bg-gradient-to-r from-transparent via-[#B4EE2B]/60 to-transparent"
            aria-hidden="true"
          />
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-tech text-xs uppercase tracking-[0.12em] text-[#B4EE2B]">
                <span className="verdant-live-dot h-1.5 w-1.5 bg-[#B4EE2B] text-[#B4EE2B]" aria-hidden="true" />
                <span>Category Spotlight</span>
              </span>
              <span className="rounded-full border border-[#B4EE2B]/40 bg-[#B4EE2B]/10 px-2.5 py-0.5 font-tech text-[11px] text-[#B4EE2B]">
                {selectedBusiness === 'All' ? 'All Profiles' : selectedBusiness}
              </span>
            </div>

            {activeCategory ? (
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${selectedBusiness}-${activeCategory.category}`}
                  initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
                >
                  <div className="mt-4 flex items-baseline justify-between gap-3">
                    <h3 className="font-editorial text-3xl text-[#F6F8F3]">{activeCategory.category}</h3>
                    <span className="font-tech text-xs tabular-nums text-[#A2AD9B]">
                      {activeCategory.records.toLocaleString('en-US')} logs
                    </span>
                  </div>

                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="font-sans text-4xl font-semibold tracking-tight text-[#F7F8F4] tabular-nums">
                      <CountUpMetric value={activeCategory.avg_waste} decimals={2} duration={480} />
                    </span>
                    <span className="font-tech text-xs text-[#B4EE2B]">kg mean waste / record</span>
                  </div>

                  <div className="verdant-sub-surface mt-5 grid grid-cols-2 divide-x divide-white/[0.08]">
                    <div className="p-3.5">
                      <div className="font-tech text-[11px] uppercase tracking-wider text-[#A2AD9B]">
                        Waste-to-Order
                      </div>
                      <div className="mt-1 font-tech text-base font-semibold tabular-nums text-[#F5F7F2]">
                        {activeCategory.waste_rate_pct}%
                      </div>
                    </div>
                    <div className="p-3.5">
                      <div className="font-tech text-[11px] uppercase tracking-wider text-[#A2AD9B]">
                        Avg Shelf Life
                      </div>
                      <div className="mt-1 font-tech text-base font-semibold tabular-nums text-[#F5F7F2]">
                        {activeCategory.avg_shelf_life} days
                      </div>
                    </div>
                  </div>

                  <div className="verdant-sub-surface mt-3 p-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <ThermometerSnowflake className="h-4 w-4 shrink-0 text-[#B4EE2B]" aria-hidden="true" />
                        <div>
                          <div className="font-tech text-[11px] uppercase tracking-wider text-[#A2AD9B]">
                            Reference Storage Target
                          </div>
                          <div className="font-tech text-xs text-[#F5F7F2]">
                            {activeCategoryGuide?.idealTempRange ||
                              activeCategoryPreset?.ideal_temp_range ||
                              `${activeCategory.avg_temp ?? '--'}°C avg`}
                          </div>
                        </div>
                      </div>
                      <span className="font-tech text-xs tabular-nums text-[#B4EE2B]">
                        {activeCategory.donations} donated
                      </span>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            ) : (
              <div className="verdant-sub-surface mt-5 flex min-h-[210px] flex-col items-center justify-center p-6 text-center">
                <div className="font-tech text-xs uppercase tracking-[0.1em] text-[#A2AD9B]">
                  Not enough data yet
                </div>
                <p className="mt-2 max-w-[260px] text-[13px] leading-relaxed text-[#A9B3A1]">
                  {selectedBusiness === 'All'
                    ? 'Record inventory batches to inspect category averages, waste rates, and storage targets.'
                    : `No ${selectedBusiness} batches logged in this scope yet.`}
                </p>
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/[0.08] pt-5">
            <Link
              to={
                isUnauthenticated
                  ? `/login?redirect=${encodeURIComponent(`/predict${spotlightQuery}`)}`
                  : `/predict${spotlightQuery}`
              }
              className="verdant-cta-glow inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#B4EE2B] px-5 py-2 text-xs font-semibold text-[#070907] hover:bg-[#C8F75E]"
            >
              {isUnauthenticated && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>
                {isUnauthenticated
                  ? `Sign in to estimate ${activeCategory?.category || 'surplus'}`
                  : `Estimate ${activeCategory?.category || 'surplus'}`}
              </span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              to={
                isUnauthenticated
                  ? `/login?redirect=${encodeURIComponent(`/donations${spotlightQuery}`)}`
                  : `/donations${spotlightQuery}`
              }
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 font-tech text-xs text-[#E4E9DF] transition-colors hover:border-[#B4EE2B]/45 hover:text-[#B4EE2B]"
            >
              {isUnauthenticated && <Lock className="h-3 w-3" aria-hidden="true" />}
              <span>Check advisory</span>
            </Link>
          </div>
        </SurfaceCard>
      </div>
    </RevealSection>
  );
});

const SdgArchitectureSection = memo(function SdgArchitectureSection({
  health,
  kpis,
  reasonSegments,
  isUnauthenticated,
  isLiveOnly = false,
}) {
  const orbitalRef = useRef(null);
  const orbitalInView = useInView(orbitalRef, { amount: 0.05 });
  const topReason = reasonSegments[0];
  const secondReason = reasonSegments[1];

  return (
    <RevealSection className="verdant-deferred-section mt-12" delay={0.06}>
      <SpotlightCard accent className="relative overflow-hidden p-6 sm:p-8 lg:p-10">
        <div className="verdant-dot-matrix pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />
        <div className="relative z-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="font-tech text-[11px] uppercase tracking-[0.14em] text-[#B4EE2B]">
              UN SDG 12 · Target 12.3 Impact Architecture
            </div>
            <h3 className="mt-3 font-editorial text-3xl leading-tight text-[#F6F8F3] sm:text-4xl">
              Prevent waste at procurement, <em className="italic text-[#B4EE2B]">redirect safe surplus.</em>
            </h3>
            <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-[#D5DCCF]">
              {topReason && secondReason ? (
                <>
                  {topReason.label} drives{' '}
                  <strong className="font-semibold text-[#F5F7F2]">{topReason.pct}%</strong> of recorded waste and{' '}
                  {secondReason.label.toLowerCase()} drives{' '}
                  <strong className="font-semibold text-[#F5F7F2]">{secondReason.pct}%</strong>.{' '}
                </>
              ) : topReason ? (
                <>
                  {topReason.label} accounts for{' '}
                  <strong className="font-semibold text-[#F5F7F2]">{topReason.pct}%</strong> of recorded waste so far.{' '}
                </>
              ) : isLiveOnly ? (
                <>Log inventory batches with waste reasons to surface your top loss drivers. </>
              ) : (
                <>
                  Overproduction drives <strong className="font-semibold text-[#F5F7F2]">65.4%</strong> of recorded
                  waste and expired stock drives <strong className="font-semibold text-[#F5F7F2]">20.9%</strong>.{' '}
                </>
              )}
              Pairing an RBF Support Vector Regressor (
              <span className="font-tech text-[#B4EE2B]">
                Test R² = {health.test_r2?.toFixed(4) ?? '0.9531'}
              </span>
              ) with storage checks and human verification helps teams reduce excess ordering before spoilage.
            </p>

            <div className="verdant-sub-surface mt-6 p-4">
              <div className="mb-2.5 font-tech text-[11px] uppercase tracking-[0.12em] text-[#A2AD9B]">
                Recorded waste composition ({kpis.total_records.toLocaleString('en-US')} entries)
              </div>
              {reasonSegments.length > 0 ? (
                <CompositionBar segments={reasonSegments} ariaLabel="Recorded waste reasons composition" />
              ) : (
                <div className="font-tech text-xs text-[#8E9886]">
                  No waste reasons recorded in this scope yet.
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                to={isUnauthenticated ? '/login?redirect=%2Fpredict' : '/predict'}
                className="verdant-cta-glow inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#B4EE2B] px-5 py-2.5 text-xs font-semibold text-[#070907] hover:bg-[#C8F75E]"
              >
                {isUnauthenticated && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>{isUnauthenticated ? 'Sign in to run prediction' : 'Run live prediction'}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                to="/about"
                className="inline-flex min-h-[42px] items-center rounded-full border border-white/15 bg-white/[0.04] px-5 py-2.5 font-tech text-xs text-[#E4E9DF] transition-colors hover:border-[#B4EE2B]/45 hover:text-[#B4EE2B]"
              >
                Read methodology
              </Link>
            </div>
          </div>

          <div
            ref={orbitalRef}
            data-anim-paused={!orbitalInView ? 'true' : undefined}
            className="flex flex-col items-center justify-center lg:col-span-5"
          >
            <ScrollParallax offsetY={16} className="flex flex-col items-center justify-center">
              <div className="relative flex h-60 w-60 items-center justify-center sm:h-64 sm:w-64">
                <div
                  className="verdant-aura-breathe pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle,rgba(180,238,43,0.16)_0%,rgba(180,238,43,0.05)_42%,transparent_74%)]"
                  aria-hidden="true"
                />
                <svg viewBox="0 0 280 280" className="h-full w-full" aria-hidden="true">
                  <defs>
                    <radialGradient id="orbitalCoreGlow" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#B4EE2B" stopOpacity="0.24" />
                      <stop offset="60%" stopColor="#5f8716" stopOpacity="0.08" />
                      <stop offset="100%" stopColor="#070907" stopOpacity="0" />
                    </radialGradient>
                  </defs>
                  <circle cx="140" cy="140" r="126" fill="url(#orbitalCoreGlow)" />
                  <g className="orbital-spin-slow">
                    <ellipse
                      cx="140"
                      cy="140"
                      rx="116"
                      ry="46"
                      transform="rotate(-20 140 140)"
                      fill="none"
                      stroke="rgba(180, 238, 43, 0.28)"
                      strokeWidth="1"
                    />
                    <circle cx="31" cy="180" r="6.5" fill="rgba(180, 238, 43, 0.2)" />
                    <circle cx="31" cy="180" r="3.5" fill="#B4EE2B" />
                  </g>
                  <g className="orbital-spin-reverse">
                    <ellipse
                      cx="140"
                      cy="140"
                      rx="98"
                      ry="38"
                      transform="rotate(24 140 140)"
                      fill="none"
                      stroke="rgba(245, 247, 242, 0.22)"
                      strokeWidth="1"
                    />
                    <circle cx="228" cy="179" r="5.5" fill="rgba(245, 247, 242, 0.18)" />
                    <circle cx="228" cy="179" r="3" fill="#F5F7F2" />
                  </g>
                  <g className="orbital-spin-slow" style={{ animationDuration: '62s' }}>
                    <circle
                      cx="140"
                      cy="140"
                      r="68"
                      fill="none"
                      stroke="rgba(180, 238, 43, 0.24)"
                      strokeDasharray="3 6"
                      strokeWidth="1.2"
                    />
                  </g>
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="relative flex h-11 w-11 items-center justify-center rounded-2xl border border-[#B4EE2B]/45 bg-[#B4EE2B]/[0.12] text-[#B4EE2B] shadow-[0_0_24px_rgba(180,238,43,0.2)] backdrop-blur-sm">
                    <Cpu className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
                    <span
                      className="verdant-live-dot absolute -top-1 -right-1 h-2 w-2 bg-[#B4EE2B] text-[#B4EE2B]"
                      aria-hidden="true"
                    />
                  </span>
                  <div className="mt-3">
                    <div className="font-sans text-2xl leading-tight font-semibold text-[#F6F8F3] tabular-nums">
                      <CountUpMetric value={kpis.donations_recorded} decimals={0} duration={850} />
                    </div>
                    <div className="font-tech text-[11px] uppercase tracking-[0.12em] text-[#B2BCAA]">
                      Donations Logged
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-2 flex flex-wrap justify-center gap-2 font-tech text-[11px] text-[#D5DCCF]">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-[#0A0D08]/45 px-3 py-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#B4EE2B]" aria-hidden="true" />
                  Predict surplus early
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-[#0A0D08]/45 px-3 py-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#B4EE2B]" aria-hidden="true" />
                  Verify cold-chain safety
                </span>
              </div>
            </ScrollParallax>
          </div>
        </div>
      </SpotlightCard>
    </RevealSection>
  );
});

export function LandingPage() {
  const { dashboardData, dashboardDataScope, recentPredictions, health, metadata } = useDataState();
  const { apiStatus } = useStatusState();
  const { authStatus, businessScopeFilter } = useAuthState();
  const isUnauthenticated = authStatus === 'unauthenticated';
  const isLiveOnly = authStatus === 'authenticated' && dashboardDataScope === 'live';
  const prefersReduced = useReducedMotion();
  const heroStageRef = useRef(null);
  const heroInView = useInView(heroStageRef, { amount: 0.01 });
  const [heroParticlesReady, setHeroParticlesReady] = useState(false);
  const handleHeroModeChange = useCallback((info) => {
    setHeroParticlesReady(info?.mode === 'particles');
  }, []);

  const { scrollYProgress: heroScrollProgress } = useScroll({
    target: heroStageRef,
    offset: ['start start', 'end start'],
  });
  const heroBackdropY = useTransform(heroScrollProgress, [0, 1], [0, 110]);
  const heroBackdropOpacity = useTransform(heroScrollProgress, [0, 0.85], [1, 0.2]);
  const heroCopyY = useTransform(heroScrollProgress, [0, 1], [0, 52]);
  const heroCardsY = useTransform(heroScrollProgress, [0, 1], [0, -28]);

  const kpis = dashboardData.kpis;
  const recentRows = dashboardData.recent_inventory || [];
  const reasonSegments = useMemo(
    () =>
      (dashboardData.by_reason || [])
        .filter((r) => r.reason !== 'No Waste' && Number(r.share_of_waste_pct) > 0)
        .map((r) => ({ id: r.reason, label: r.reason, pct: r.share_of_waste_pct })),
    [dashboardData.by_reason]
  );
  const activeForecast = recentPredictions[0];

  const activityItems = useMemo(() => {
    const seenCategories = new Set();
    const diverseHistory = [];
    for (const r of recentRows) {
      if (!seenCategories.has(r.food_category)) {
        seenCategories.add(r.food_category);
        diverseHistory.push(r);
      }
      if (diverseHistory.length === 4) break;
    }
    while (diverseHistory.length < 4 && recentRows[diverseHistory.length]) {
      diverseHistory.push(recentRows[diverseHistory.length]);
    }

    const baseActivity = diverseHistory.map((r, idx) => ({
      id: r.id,
      code: r.food_category.slice(0, 2).toUpperCase(),
      label: `${r.business_type.toLowerCase()}: ${r.food_category.toLowerCase()}`,
      pill:
        idx === 0
          ? r.donation_made === 'Yes'
            ? 'Donated'
            : 'Tracked'
          : idx === 1
            ? 'Ready'
            : idx === 2
              ? r.waste_level
              : 'Review',
      styleIdx: idx,
    }));

    return activeForecast
      ? [
          {
            id: activeForecast.prediction_id,
            code: activeForecast.food_category.slice(0, 2).toUpperCase(),
            label: `${activeForecast.business_type.toLowerCase()}: ${activeForecast.food_category.toLowerCase()}`,
            pill: `${activeForecast.predicted_waste_kg.toFixed(1)}kg`,
            styleIdx: 0,
          },
          ...baseActivity.slice(0, 3).map((item, idx) => ({ ...item, styleIdx: idx + 1 })),
        ]
      : baseActivity;
  }, [recentRows, activeForecast]);

  return (
    <div className="w-full overflow-x-clip">
      {/* HERO STAGE */}
      <section
        ref={heroStageRef}
        data-anim-paused={!heroInView ? 'true' : undefined}
        className="reference-hero-stage relative flex flex-col pt-16 lg:min-h-[860px] lg:pb-16"
      >
        <motion.div
          style={prefersReduced ? undefined : { y: heroBackdropY, opacity: heroBackdropOpacity }}
          className="pointer-events-none absolute inset-x-0 top-[96px] h-[380px] overflow-hidden md:inset-0 md:top-0 md:h-auto"
          aria-hidden="true"
        >
          <HeroStillBackdrop hideImage={heroParticlesReady} />
          <Suspense fallback={null}>
            <ParticleScatterHero
              stageRef={heroStageRef}
              onModeChange={handleHeroModeChange}
              showBackdrop={false}
            />
          </Suspense>
          <div
            className="pointer-events-none absolute inset-0 z-[2] md:hidden"
            style={{
              background:
                'linear-gradient(to bottom, rgba(7, 9, 7, 0.96) 0%, rgba(7, 9, 7, 0.56) 24%, rgba(7, 9, 7, 0.22) 52%, rgba(7, 9, 7, 0.28) 76%, rgba(7, 9, 7, 1) 100%)',
            }}
          />
        </motion.div>

        <div className="relative z-10 mx-auto flex w-full max-w-[1380px] flex-1 flex-col justify-between px-4 pt-5 sm:px-8 md:pt-6 lg:px-10 lg:pt-8">
          {/* Upper Hero + Flanking Metrics */}
          <motion.div
            style={prefersReduced ? undefined : { y: heroCopyY }}
            className="relative mx-auto w-full max-w-[1260px] pt-1 sm:pt-4"
          >
            {/* Desktop Flanking Stats (shown at xl+ where side margins comfortably clear center headline) */}
            <div className="pointer-events-none hidden xl:block">
              <motion.div
                initial={prefersReduced ? false : { opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.55, delay: 0.1, ease: EASE_EDITORIAL }}
                className="absolute top-[74px] left-0 text-left"
              >
                <div className="font-sans text-3xl leading-none font-semibold tracking-tight text-[#F5F7F2] tabular-nums">
                  <CountUpMetric value={health.test_r2 ?? 0.9531} decimals={4} locale={false} duration={850} />
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 font-tech text-[11px] uppercase tracking-[0.1em] text-[#A9B3A1]">
                  <span className="verdant-live-dot h-1.5 w-1.5 bg-[#B4EE2B] text-[#B4EE2B]" aria-hidden="true" />
                  <span>SVR Test R²</span>
                </div>
              </motion.div>
              <motion.div
                initial={prefersReduced ? false : { opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.55, delay: 0.2, ease: EASE_EDITORIAL }}
                className="absolute top-[168px] left-0 text-left"
              >
                <div className="font-sans text-3xl leading-none font-semibold tracking-tight text-[#F5F7F2] tabular-nums">
                  <CountUpMetric value={health.test_mae_kg ?? 1.61} decimals={2} duration={850} />{' '}
                  <span className="text-lg font-normal text-[#B4EE2B]">kg</span>
                </div>
                <div className="mt-1.5 font-tech text-[11px] uppercase tracking-[0.1em] text-[#A9B3A1]">
                  Test Mean Abs. Error
                </div>
              </motion.div>

              <motion.div
                initial={prefersReduced ? false : { opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.55, delay: 0.1, ease: EASE_EDITORIAL }}
                className="absolute top-[74px] right-0 text-right"
              >
                <div className="font-sans text-3xl leading-none font-semibold tracking-tight text-[#F5F7F2] tabular-nums">
                  <CountUpMetric value={kpis.total_records} decimals={0} duration={950} />
                </div>
                <div className="mt-1.5 flex items-center justify-end gap-1.5 font-tech text-[11px] uppercase tracking-[0.1em] text-[#A9B3A1]">
                  <span>Dataset Records</span>
                  <span className="verdant-live-dot h-1.5 w-1.5 bg-[#B4EE2B] text-[#B4EE2B]" aria-hidden="true" />
                </div>
              </motion.div>
              <motion.div
                initial={prefersReduced ? false : { opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.55, delay: 0.2, ease: EASE_EDITORIAL }}
                className="absolute top-[168px] right-0 text-right"
              >
                <div className="font-sans text-3xl leading-none font-semibold tracking-tight text-[#F5F7F2] tabular-nums">
                  <CountUpMetric value={kpis.donations_recorded} decimals={0} duration={950} />
                </div>
                <div className="mt-1.5 font-tech text-[11px] uppercase tracking-[0.1em] text-[#A9B3A1]">
                  Donations Logged
                </div>
              </motion.div>
            </div>

            {/* Dominant Headline + Supporting Copy + Compact CTAs */}
            <div className="relative mx-auto max-w-[740px] px-0 py-1 text-left md:px-2 md:py-2 md:text-center">
              <div
                className="verdant-aura-breathe pointer-events-none absolute top-1/2 left-1/2 -z-10 h-52 w-[480px] max-w-full -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(180,238,43,0.12)_0%,rgba(180,238,43,0.04)_42%,transparent_74%)]"
                aria-hidden="true"
              />
              <motion.p
                initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: EASE_EDITORIAL }}
                className="mb-3 font-tech text-[0.6875rem] uppercase tracking-[0.12em] text-[#8E9886] md:hidden"
              >
                UN SDG 12.3 · SVR Forecasting
              </motion.p>

              <motion.h1
                initial={prefersReduced ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: EASE_EDITORIAL }}
                className="font-editorial text-[clamp(2.05rem,10.2vw,3.3rem)] leading-[1.03] font-normal tracking-[-0.03em] text-balance text-[#F6F8F3] md:text-[58px] md:leading-[1.06] md:tracking-[-0.025em] lg:text-[78px]"
              >
                Reduce <em className="hero-lime-accent italic text-[#B4EE2B]">food waste,</em>
                <br />
                <em className="italic text-[#F6F8F3]">predict smarter.</em>
              </motion.h1>

              <motion.p
                initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.08, ease: EASE_EDITORIAL }}
                className="mt-3.5 max-w-[34ch] text-[0.9375rem] leading-[1.55] text-pretty text-[#B2BCAA] md:mx-auto md:mt-4 md:max-w-[490px] md:text-[0.9375rem] md:text-[#D5DCCF]"
              >
                Forecast daily food waste with machine learning before surplus turns into preventable loss.
              </motion.p>

              <motion.div
                initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.14, ease: EASE_EDITORIAL }}
                className="mt-5 flex flex-wrap items-center justify-start gap-2.5 md:mt-6 md:justify-center md:gap-3"
              >
                <Link
                  to={isUnauthenticated ? '/login?redirect=%2Fpredict' : '/predict'}
                  className="verdant-cta-glow inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#B4EE2B] px-5 py-2.5 text-[0.8125rem] font-semibold text-[#070907] transition-colors hover:bg-[#C8F75E] md:px-6"
                >
                  {isUnauthenticated && <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                  <span>{isUnauthenticated ? 'Sign in to predict' : 'Predict Waste'}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </Link>
                <Link
                  to={isUnauthenticated ? '/login?redirect=%2Fdashboard' : '/dashboard'}
                  aria-label={isUnauthenticated ? 'Sign in to explore dashboard' : 'Explore dashboard'}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-white/22 bg-[#070907]/75 px-4 py-2.5 text-[0.8125rem] font-medium text-[#E4E9DF] backdrop-blur-[4px] transition-[transform,border-color,color] duration-200 hover:border-[#B4EE2B]/55 hover:text-[#B4EE2B] md:bg-[#0C0F0A]/80 md:px-6 md:text-[#F5F7F2] md:hover:-translate-y-0.5"
                >
                  {isUnauthenticated && <Lock className="h-3.5 w-3.5 shrink-0 text-[#8E9886]" aria-hidden="true" />}
                  <span className="md:hidden">Dashboard</span>
                  <span className="hidden md:inline">
                    {isUnauthenticated ? 'Sign in to explore dashboard' : 'Explore Dashboard'}
                  </span>
                </Link>
              </motion.div>
            </div>

            {/* Mobile 2x2 Telemetry Ledger (positioned before flashcards) */}
            <div className="mt-5 grid grid-cols-2 border-y border-white/[0.09] bg-[#070907]/55 backdrop-blur-[2px] md:hidden">
              <div className="border-r border-b border-white/[0.08] py-3 pr-3 pl-0 text-left">
                <div className="font-sans text-[1.375rem] leading-tight font-medium tracking-tight text-[#F5F7F2] tabular-nums">
                  {health.test_r2?.toFixed(4) ?? '0.9531'}
                </div>
                <div className="mt-0.5 font-tech text-[0.625rem] uppercase tracking-[0.1em] text-[#8E9886]">
                  SVR Test R²
                </div>
              </div>
              <div className="border-b border-white/[0.08] py-3 pr-0 pl-4 text-left">
                <div className="font-sans text-[1.375rem] leading-tight font-medium tracking-tight text-[#F5F7F2] tabular-nums">
                  {health.test_mae_kg ?? 1.61}{' '}
                  <span className="text-sm font-normal text-[#B4EE2B]">kg</span>
                </div>
                <div className="mt-0.5 font-tech text-[0.625rem] uppercase tracking-[0.1em] text-[#8E9886]">
                  Test MAE
                </div>
              </div>
              <div className="border-r border-white/[0.08] py-3 pr-3 pl-0 text-left">
                <div className="font-sans text-[1.375rem] leading-tight font-medium tracking-tight text-[#F5F7F2] tabular-nums">
                  {kpis.total_records.toLocaleString('en-US')}
                </div>
                <div className="mt-0.5 font-tech text-[0.625rem] uppercase tracking-[0.1em] text-[#8E9886]">
                  Records
                </div>
              </div>
              <div className="py-3 pr-0 pl-4 text-left">
                <div className="font-sans text-[1.375rem] leading-tight font-medium tracking-tight text-[#F5F7F2] tabular-nums">
                  {kpis.donations_recorded.toLocaleString('en-US')}
                </div>
                <div className="mt-0.5 font-tech text-[0.625rem] uppercase tracking-[0.1em] text-[#8E9886]">
                  Donations
                </div>
              </div>
            </div>

            {/* Tablet 4-up Telemetry Bar (before flashcards) */}
            <div className="mx-auto mt-7 hidden max-w-2xl grid-cols-4 border-y border-white/[0.08] bg-[#070907]/60 backdrop-blur-sm md:grid xl:hidden">
              <div className="border-r border-white/[0.08] px-2 py-3.5 text-center">
                <div className="font-sans text-xl leading-tight font-semibold tracking-tight text-[#F5F7F2] tabular-nums">
                  {health.test_r2?.toFixed(4) ?? '0.9531'}
                </div>
                <div className="mt-1 font-tech text-[0.65625rem] uppercase tracking-[0.1em] text-[#B2BCAA]">
                  SVR Test R²
                </div>
              </div>
              <div className="border-r border-white/[0.08] px-2 py-3.5 text-center">
                <div className="font-sans text-xl leading-tight font-semibold tracking-tight text-[#F5F7F2] tabular-nums">
                  {health.test_mae_kg ?? 1.61}{' '}
                  <span className="text-sm font-normal text-[#B4EE2B]">kg</span>
                </div>
                <div className="mt-1 font-tech text-[0.65625rem] uppercase tracking-[0.1em] text-[#B2BCAA]">
                  Test MAE
                </div>
              </div>
              <div className="border-r border-white/[0.08] px-2 py-3.5 text-center">
                <div className="font-sans text-xl leading-tight font-semibold tracking-tight text-[#F5F7F2] tabular-nums">
                  {kpis.total_records.toLocaleString('en-US')}
                </div>
                <div className="mt-1 font-tech text-[0.65625rem] uppercase tracking-[0.1em] text-[#B2BCAA]">
                  Records
                </div>
              </div>
              <div className="px-2 py-3.5 text-center">
                <div className="font-sans text-xl leading-tight font-semibold tracking-tight text-[#F5F7F2] tabular-nums">
                  {kpis.donations_recorded.toLocaleString('en-US')}
                </div>
                <div className="mt-1 font-tech text-[0.65625rem] uppercase tracking-[0.1em] text-[#B2BCAA]">
                  Donations
                </div>
              </div>
            </div>
          </motion.div>

          {/* Product Preview Cards: focal forecast first on mobile, fanned 3-card layout on desktop */}
          <motion.div
            style={prefersReduced ? undefined : { y: heroCardsY }}
            initial={prefersReduced ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.14, ease: EASE_EDITORIAL }}
            className="mx-auto mt-6 grid w-full max-w-[1260px] grid-cols-1 gap-4 pb-12 md:mt-8 md:grid-cols-2 md:pb-10 lg:mt-16 lg:flex lg:items-end lg:justify-center lg:gap-5 lg:pb-0"
          >
            {/* 1. Waste Logs Preview (third on mobile, left on desktop) */}
            <WasteLogsPreviewCard
              activityItems={activityItems}
              isUnauthenticated={isUnauthenticated}
              isLiveOnly={isLiveOnly}
            />

            {/* 2. Waste Forecast Center Preview (first on mobile/tablet, center on desktop) */}
            <div className="hero-float-center order-1 w-full md:col-span-2 lg:order-2 lg:w-[35%]">
              <Link
                to={isUnauthenticated ? '/login?redirect=%2Fpredict' : '/predict'}
                className="flashcard-center reference-center-panel group relative block w-full overflow-hidden rounded-2xl border border-[#B4EE2B]/28 p-4 hover:z-30 hover:border-[#B4EE2B]/60 md:border-[#B4EE2B]/25 md:p-5 lg:min-h-[364px] lg:p-6"
              >
                <div
                  className="verdant-hairline-glide pointer-events-none absolute top-0 left-0 hidden h-px w-1/2 bg-gradient-to-r from-transparent via-[#B4EE2B]/65 to-transparent md:block"
                  aria-hidden="true"
                />
                <div className="flex items-center justify-between font-tech text-xs text-[#E3E8DD]">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#B4EE2B] md:hidden" aria-hidden="true" />
                    <span className="hidden md:inline-flex" aria-hidden="true">
                      <span className="verdant-live-dot h-1.5 w-1.5 bg-[#B4EE2B] text-[#B4EE2B]" />
                    </span>
                    <span>{activeForecast ? 'Latest prediction' : 'Dataset baseline'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#A2AD9B] transition-colors group-hover:text-[#B4EE2B]">
                    {isUnauthenticated && <Lock className="h-3 w-3" aria-hidden="true" />}
                    <span>Predict →</span>
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-sans text-[42px] leading-none font-light tracking-[-0.03em] text-[#F7F8F4] tabular-nums md:text-[46px] lg:text-[54px]">
                      {activeForecast
                        ? activeForecast.predicted_waste_kg.toFixed(1)
                        : kpis.total_records > 0
                          ? kpis.avg_waste_kg.toFixed(1)
                          : '—'}
                    </span>
                    <span className="font-tech text-xs text-[#C7D0C0]">
                      {activeForecast
                        ? `kg / ${activeForecast.purchase_quantity}kg`
                        : kpis.total_records > 0
                          ? 'kg mean'
                          : 'No logs yet'}
                    </span>
                  </div>

                  <span className="rounded-full border border-[#B4EE2B]/40 bg-[#B4EE2B]/[0.08] px-2.5 py-1 font-tech text-[10.5px] text-[#B4EE2B] md:border-[#B4EE2B]/50 md:bg-[#B4EE2B]/12 md:text-[11px]">
                    SVR RBF
                  </span>
                </div>

                <div className="mt-3 md:mt-4">
                  <CenterForecastChart weekdayData={dashboardData.by_weekday} isLiveOnly={isLiveOnly} />
                </div>
              </Link>
            </div>

            {/* 3. Surplus Timeline Preview (tablet/desktop only) */}
            <SurplusTimelinePreviewCard />
          </motion.div>
        </div>
      </section>

      {/* BELOW THE FOLD */}
      <section id="capabilities" className="relative z-20 overflow-x-clip border-t border-white/[0.06] bg-[#070907] px-4 pt-20 pb-20 sm:px-8 lg:px-10 lg:pt-24">
        <div className="pointer-events-none absolute inset-0 overflow-x-clip" aria-hidden="true">
          <div className="sticky top-0 h-[100lvh] max-h-full w-full overflow-hidden">
            <AmbientCanopyField density={54} interactive className="opacity-55" />
          </div>
        </div>
        <div className="relative z-10 mx-auto max-w-[1260px]">
          <RevealSection className="mb-10 flex flex-col gap-3 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#B4EE2B]/25 bg-[#B4EE2B]/[0.08] px-3 py-1 font-tech text-[11px] uppercase tracking-[0.12em] text-[#B4EE2B]">
                <span className="verdant-live-dot h-1.5 w-1.5 bg-[#B4EE2B] text-[#B4EE2B]" aria-hidden="true" />
                System Modules
              </span>
              <h2 className="mt-3 font-editorial text-3xl font-normal text-[#F6F8F3] sm:text-5xl">
                Built to turn <em className="italic text-[#B4EE2B]">surplus forecasts</em> into action.
              </h2>
            </div>
            <p className="max-w-md text-[13.5px] leading-relaxed text-[#A9B3A1]">
              Four connected workspaces grounded in {kpis.total_records.toLocaleString('en-US')} inventory logs across
              cafeterias, restaurants, cloud kitchens, and supermarkets.
            </p>
          </RevealSection>

          {/* 4 Selected Spotlight Module Cards */}
          <StaggerGrid className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <StaggerCard className="h-full">
              <SpotlightCard
                as={Link}
                to={isUnauthenticated ? '/login?redirect=%2Fdashboard' : '/dashboard'}
                className="group flex h-full flex-col justify-between p-6 hover:-translate-y-1"
              >
                <div className="relative z-10">
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#B4EE2B]/28 bg-[#B4EE2B]/[0.1] text-[#B4EE2B]">
                      <LayoutDashboard className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
                    </span>
                    <span className="inline-flex items-center gap-1 font-tech text-xs text-[#A2AD9B] transition-colors group-hover:text-[#B4EE2B]">
                      {isUnauthenticated && <Lock className="h-3 w-3" aria-hidden="true" />}
                      {isUnauthenticated ? 'Sign in' : 'Open'} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                  <h3 className="mt-5 text-base font-semibold text-[#F5F7F2] transition-colors group-hover:text-[#B4EE2B]">
                    System Dashboard
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#A9B3A1]">
                    Inspect {kpis.total_waste_kg.toLocaleString('en-US')} kg of historical waste, operational
                    priorities, and inventory logs.
                  </p>
                </div>

                <div className="verdant-sub-surface relative z-10 mt-5 p-3">
                  <div className="flex items-center justify-between font-tech text-[11px] text-[#A2AD9B]">
                    <span>Waste-to-order rate</span>
                    <span className="font-medium text-[#B4EE2B] tabular-nums">
                      {kpis.total_records > 0 ? `${kpis.waste_rate_pct}%` : '—'}
                    </span>
                  </div>
                  {(dashboardData.monthly_trend || []).length === 0 ? (
                    <div className="mt-2 flex h-7 items-center font-tech text-[10.5px] text-[#8E9886]">
                      No monthly logs yet
                    </div>
                  ) : (
                    <div className="mt-2 flex h-7 items-end gap-1" aria-hidden="true">
                      {(() => {
                        const bars = (dashboardData.monthly_trend || []).slice(-12);
                        const maxWaste = Math.max(...bars.map((item) => Number(item.total_waste) || 0), 1);
                        const peakVal = Math.max(...bars.map((item) => Number(item.total_waste) || 0));
                        return bars.map((m, idx) => {
                          const ratio = Math.max(0.24, Math.min(1, (Number(m.total_waste) || 0) / maxWaste));
                          const isPeak = Number(m.total_waste) === peakVal;
                          return (
                            <motion.span
                              key={m.month}
                              style={{ height: `${Math.round(ratio * 100)}%` }}
                              initial={prefersReduced ? { scaleY: 1 } : { scaleY: 0 }}
                              whileInView={{ scaleY: 1 }}
                              viewport={VIEWPORT_ONCE}
                              transition={{ duration: 0.45, delay: idx * 0.03, ease: EASE_EDITORIAL }}
                              className={`flex-1 origin-bottom rounded-[2px] ${bars.length === 1 ? 'max-w-[28px]' : ''} ${isPeak ? 'bg-[#B4EE2B]' : 'bg-white/[0.18]'}`}
                            />
                          );
                        });
                      })()}
                    </div>
                  )}
                </div>
              </SpotlightCard>
            </StaggerCard>

            <StaggerCard className="h-full">
              <SpotlightCard
                as={Link}
                to="/analysis"
                className="group flex h-full flex-col justify-between p-6 hover:-translate-y-1"
              >
                <div className="relative z-10">
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#B4EE2B]/28 bg-[#B4EE2B]/[0.1] text-[#B4EE2B]">
                      <BarChart3 className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
                    </span>
                    <span className="inline-flex items-center gap-1 font-tech text-xs text-[#A2AD9B] transition-colors group-hover:text-[#B4EE2B]">
                      Analyze <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                  <h3 className="mt-5 text-base font-semibold text-[#F5F7F2] transition-colors group-hover:text-[#B4EE2B]">
                    Exploratory Analysis
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#A9B3A1]">
                    Slice records by facility, category, weather, and cold-chain temperature with segment comparisons.
                  </p>
                </div>

                <div className="verdant-sub-surface relative z-10 mt-5 space-y-1.5 p-3">
                  {(dashboardData.by_category || []).length === 0 ? (
                    <div className="py-2 font-tech text-[10.5px] text-[#8E9886]">
                      No categories logged yet
                    </div>
                  ) : (
                    (() => {
                      const topCats = (dashboardData.by_category || []).slice(0, 3);
                      const maxAvg = Math.max(...topCats.map((c) => Number(c.avg_waste) || 0), 1);
                      return topCats.map((cat, idx) => (
                        <div key={cat.category} className="flex items-center gap-2 font-tech text-[11px]">
                          <span className="w-[100px] shrink-0 text-[#A2AD9B]">{cat.category}</span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                            <motion.div
                              style={{ width: `${Math.max(6, Math.min(100, ((Number(cat.avg_waste) || 0) / maxAvg) * 100))}%` }}
                              initial={prefersReduced ? { scaleX: 1 } : { scaleX: 0 }}
                              whileInView={{ scaleX: 1 }}
                              viewport={VIEWPORT_ONCE}
                              transition={{ duration: 0.6, delay: idx * 0.08, ease: EASE_EDITORIAL }}
                              className={`h-full origin-left rounded-full ${idx === 0 ? 'bg-[#B4EE2B]' : 'bg-white/30'}`}
                            />
                          </div>
                          <span className="tabular-nums text-[#E4E9DF]">{cat.avg_waste}kg</span>
                        </div>
                      ));
                    })()
                  )}
                </div>
              </SpotlightCard>
            </StaggerCard>

            <StaggerCard className="h-full">
              <SpotlightCard
                as={Link}
                to={isUnauthenticated ? '/login?redirect=%2Fpredict' : '/predict'}
                className="group flex h-full flex-col justify-between p-6 hover:-translate-y-1"
              >
                <div className="relative z-10">
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#B4EE2B]/28 bg-[#B4EE2B]/[0.1] text-[#B4EE2B]">
                      <Sparkles className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
                    </span>
                    <span className="inline-flex items-center gap-1 font-tech text-xs text-[#A2AD9B] transition-colors group-hover:text-[#B4EE2B]">
                      {isUnauthenticated && <Lock className="h-3 w-3" aria-hidden="true" />}
                      {isUnauthenticated ? 'Sign in' : 'Predict'} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                  <h3 className="mt-5 text-base font-semibold text-[#F5F7F2] transition-colors group-hover:text-[#B4EE2B]">
                    SVR Waste Predictor
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#A9B3A1]">
                    Estimate expected batch waste from order quantity, demand, shelf life, storage temperature, and
                    date.
                  </p>
                </div>

                <div className="verdant-sub-surface relative z-10 mt-5 p-3">
                  <div className="flex items-center justify-between font-tech text-[11px] text-[#A2AD9B]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="verdant-live-dot h-1.5 w-1.5 bg-[#B4EE2B] text-[#B4EE2B]" aria-hidden="true" />
                      <span>RBF Kernel</span>
                    </span>
                    <span className="font-medium text-[#B4EE2B] tabular-nums">
                      R² {health.test_r2?.toFixed(4) ?? '0.9531'}
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {['Order', 'Demand', 'Temp', 'Date'].map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-white/12 bg-white/[0.04] px-2 py-0.5 font-tech text-[10.5px] text-[#D5DCCF] transition-colors group-hover:border-[#B4EE2B]/35 group-hover:text-[#F5F7F2]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </SpotlightCard>
            </StaggerCard>

            <StaggerCard className="h-full">
              <SpotlightCard
                as={Link}
                to={isUnauthenticated ? '/login?redirect=%2Fdonations' : '/donations'}
                className="group flex h-full flex-col justify-between p-6 hover:-translate-y-1"
              >
                <div className="relative z-10">
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#B4EE2B]/28 bg-[#B4EE2B]/[0.1] text-[#B4EE2B]">
                      <HeartHandshake className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
                    </span>
                    <span className="inline-flex items-center gap-1 font-tech text-xs text-[#A2AD9B] transition-colors group-hover:text-[#B4EE2B]">
                      {isUnauthenticated && <Lock className="h-3 w-3" aria-hidden="true" />}
                      {isUnauthenticated ? 'Sign in' : 'Review'} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                  <h3 className="mt-5 text-base font-semibold text-[#F5F7F2] transition-colors group-hover:text-[#B4EE2B]">
                    Donation Advisory
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#A9B3A1]">
                    Evaluate cold-chain rules and document human verification steps before surplus dispatch.
                  </p>
                </div>

                <div className="verdant-sub-surface relative z-10 mt-5 p-3">
                  <div className="flex items-center justify-between font-tech text-[11px]">
                    <span className="text-[#A2AD9B]">Logged batches</span>
                    <span className="text-[#B4EE2B] tabular-nums">{kpis.donations_recorded.toLocaleString('en-US')}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-1.5 font-tech text-[11px] text-[#D5DCCF]">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#B4EE2B]" aria-hidden="true" />
                      <span>Human checklist</span>
                    </span>
                    <span className="rounded-full border border-[#B4EE2B]/30 bg-[#B4EE2B]/10 px-2 py-0.5 text-[10.5px] text-[#B4EE2B]">
                      {kpis.total_records > 0 ? `${kpis.donation_rate_pct}%` : '—'}
                    </span>
                  </div>
                </div>
              </SpotlightCard>
            </StaggerCard>
          </StaggerGrid>

          {/* Interactive Decision Pipeline */}
          <DecisionPipelineSection />

          {/* Historical Category Benchmarks + Category Spotlight */}
          <CategoryBenchmarksSection
            dashboardData={dashboardData}
            kpis={kpis}
            metadata={metadata}
            apiStatus={apiStatus}
            authStatus={authStatus}
            businessScopeFilter={businessScopeFilter}
            dashboardDataScope={dashboardDataScope}
            isUnauthenticated={isUnauthenticated}
          />

          {/* UN SDG 12.3 Impact Architecture */}
          <SdgArchitectureSection
            health={health}
            kpis={kpis}
            reasonSegments={reasonSegments}
            isUnauthenticated={isUnauthenticated}
            isLiveOnly={isLiveOnly}
          />
        </div>
      </section>
    </div>
  );
}
