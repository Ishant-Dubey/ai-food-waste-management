import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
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
import { useAppState } from '../context/AppContext';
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

function CenterForecastChart({ weekdayData }) {
  const prefersReduced = useReducedMotion();
  const days = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const source =
    weekdayData && weekdayData.length >= 6
      ? weekdayData.slice(0, 6).map((d, i) => ({ day: days[i], val: d.avg_waste }))
      : [
          { day: 'MON', val: 5.7 },
          { day: 'TUE', val: 5.4 },
          { day: 'WED', val: 4.9 },
          { day: 'THU', val: 6.7 },
          { day: 'FRI', val: 5.8 },
          { day: 'SAT', val: 5.9 },
        ];

  const width = 320;
  const height = 96;
  const chartPoints = [
    [8, 72],
    [35, 64],
    [60, 68],
    [90, 54],
    [116, 59],
    [146, 46],
    [172, 51],
    [206, 38],
    [232, 43],
    [264, 30],
    [288, 34],
    [312, 22],
  ];

  const maxVal = Math.max(...source.map((s) => s.val), 1);
  const minVal = Math.min(...source.map((s) => s.val), 0);
  const span = maxVal - minVal || 1;
  const modulated = chartPoints.map(([x, baseY], idx) => {
    const dayIdx = Math.min(source.length - 1, Math.floor(idx / 2));
    const norm = (source[dayIdx].val - minVal) / span;
    const adjustedY = baseY - (norm - 0.5) * 6;
    return [x, Math.max(14, Math.min(82, adjustedY))];
  });

  const linePath = modulated.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x},${y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${modulated[modulated.length - 1][0]},${height} L${modulated[0][0]},${height} Z`;
  const [latestX, latestY] = modulated[modulated.length - 1];
  const latestSource = source[source.length - 1];

  return (
    <div className="mt-3">
      <div className="relative">
        <div
          style={{ top: `${Math.max(0, ((latestY - 18) / height) * 100)}%` }}
          className="pointer-events-none absolute right-0 z-10 -translate-y-1/2 rounded-full border border-[#C6FA32]/50 bg-[#0B0E08] px-2 py-0.5 font-tech text-[10px] font-medium text-[#C6FA32] tabular-nums"
        >
          {latestSource.val} kg
        </div>
        <svg viewBox={`0 0 ${width} ${height}`} className="h-[100px] w-full overflow-visible" aria-hidden="true">
          <defs>
            <linearGradient id="refCenterFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#C6FA32" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#C6FA32" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          <g className="opacity-35">
            {modulated
              .filter((_, i) => i % 2 === 1)
              .map(([x, y], idx) => (
                <rect
                  key={idx}
                  x={x - 3}
                  y={y + 8}
                  width="6"
                  height={Math.max(8, height - y - 8)}
                  rx="2"
                  fill="#C6FA32"
                  className="chart-bar-pulse opacity-25"
                />
              ))}
          </g>

          <g className="chart-rise-group">
            <path d={areaPath} fill="url(#refCenterFill)" />
            <motion.path
              d={linePath}
              fill="none"
              stroke="#C6FA32"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              initial={prefersReduced ? { pathLength: 1 } : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.9, delay: 0.35, ease: EASE_EDITORIAL }}
            />
            <line
              x1={latestX}
              y1={latestY + 4}
              x2={latestX}
              y2={height - 2}
              stroke="rgba(198, 250, 50, 0.45)"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
            <circle cx={latestX} cy={latestY} r="4" fill="#C6FA32" stroke="#080A07" strokeWidth="1.5" />
          </g>
        </svg>
      </div>
      <div className="mt-2 flex justify-between px-1 font-tech text-[10px] tracking-[0.06em] text-[#9CA590]">
        {source.map((item) => (
          <span key={item.day}>{item.day}</span>
        ))}
      </div>
    </div>
  );
}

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

export function LandingPage() {
  const { dashboardData, recentPredictions, health, metadata, apiStatus, authStatus } = useAppState();
  const isUnauthenticated = authStatus === 'unauthenticated';
  const prefersReduced = useReducedMotion();
  const heroStageRef = useRef(null);
  const [heroVisualState, setHeroVisualState] = useState({ mode: 'still', count: 0 });
  const [selectedBusiness, setSelectedBusiness] = useState('All');
  const [selectedCategoryName, setSelectedCategoryName] = useState('Prepared Food');
  const [businessCategories, setBusinessCategories] = useState(null);
  const [loadingBenchmarks, setLoadingBenchmarks] = useState(false);
  const [activePipelineIdx, setActivePipelineIdx] = useState(0);
  const benchmarkCacheRef = useRef({});

  const { scrollYProgress: heroScrollProgress } = useScroll({
    target: heroStageRef,
    offset: ['start start', 'end start'],
  });
  const heroBackdropY = useTransform(heroScrollProgress, [0, 1], [0, 110]);
  const heroBackdropOpacity = useTransform(heroScrollProgress, [0, 0.85], [1, 0.2]);
  const heroCopyY = useTransform(heroScrollProgress, [0, 1], [0, 52]);
  const heroCardsY = useTransform(heroScrollProgress, [0, 1], [0, -28]);

  useEffect(() => {
    if (selectedBusiness === 'All') {
      setBusinessCategories(null);
      setLoadingBenchmarks(false);
      return;
    }

    const cacheKey = `${apiStatus}:${selectedBusiness}`;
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
            ? await api.getAnalytics({ business_type: selectedBusiness })
            : await computeOfflineAnalytics({ business_type: selectedBusiness });
        if (cancelled) return;
        const rows = res.by_category || [];
        benchmarkCacheRef.current[cacheKey] = rows;
        setBusinessCategories(rows);
      } catch {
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
  }, [selectedBusiness, apiStatus]);

  const kpis = dashboardData.kpis;
  const recentRows = dashboardData.recent_inventory || [];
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
  const reasonSegments = useMemo(
    () =>
      (dashboardData.by_reason || [])
        .filter((r) => r.reason !== 'No Waste' && Number(r.share_of_waste_pct) > 0)
        .map((r) => ({ id: r.reason, label: r.reason, pct: r.share_of_waste_pct })),
    [dashboardData.by_reason]
  );
  const activeForecast = recentPredictions[0];

  const pillStyles = [
    'bg-[#C6FA32] text-[#080A07] border-transparent font-semibold',
    'bg-[#C6FA32]/12 text-[#C6FA32] border-[#C6FA32]/55',
    'bg-white/[0.14] text-[#F4F6EF] border-transparent',
    'bg-transparent text-[#B4BCA9] border-white/20',
  ];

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

  const spotlightQuery = activeCategory
    ? buildSearchString({
        source: 'overview',
        food_category: activeCategory.category,
        business_type: selectedBusiness !== 'All' ? selectedBusiness : undefined,
      })
    : '';

  return (
    <div className="w-full overflow-x-clip">
      {/* HERO STAGE */}
      <section ref={heroStageRef} className="reference-hero-stage relative flex flex-col pt-16 lg:min-h-[860px] lg:pb-12">
        <motion.div
          style={prefersReduced ? undefined : { y: heroBackdropY, opacity: heroBackdropOpacity }}
          className="pointer-events-none absolute inset-0 overflow-hidden will-change-transform"
          aria-hidden="true"
        >
          <Suspense fallback={<HeroStillBackdrop />}>
            <ParticleScatterHero stageRef={heroStageRef} onModeChange={setHeroVisualState} />
          </Suspense>
        </motion.div>

        <div className="relative z-10 mx-auto flex w-full max-w-[1380px] flex-1 flex-col justify-between px-4 pt-6 sm:px-8 lg:px-10 lg:pt-8">
          {/* Upper Hero + Flanking Metrics */}
          <motion.div
            style={prefersReduced ? undefined : { y: heroCopyY }}
            className="relative mx-auto w-full max-w-[1260px] pt-2 will-change-transform sm:pt-4"
          >
            {/* Desktop Flanking Stats (Clean, readable, restrained) */}
            <div className="pointer-events-none hidden lg:block">
              <div className="absolute top-[74px] left-0 text-left">
                <div className="font-sans text-3xl leading-none font-semibold tracking-tight text-[#F4F6EF] tabular-nums">
                  <CountUpMetric value={health.test_r2 ?? 0.9531} decimals={4} locale={false} duration={850} />
                </div>
                <div className="mt-1.5 font-tech text-[11px] uppercase tracking-[0.1em] text-[#A3AC97]">
                  SVR Test R²
                </div>
              </div>
              <div className="absolute top-[168px] left-0 text-left">
                <div className="font-sans text-3xl leading-none font-semibold tracking-tight text-[#F4F6EF] tabular-nums">
                  <CountUpMetric value={health.test_mae_kg ?? 1.61} decimals={2} duration={850} />{' '}
                  <span className="text-lg font-normal text-[#C6FA32]">kg</span>
                </div>
                <div className="mt-1.5 font-tech text-[11px] uppercase tracking-[0.1em] text-[#A3AC97]">
                  Test Mean Abs. Error
                </div>
              </div>

              <div className="absolute top-[74px] right-0 text-right">
                <div className="font-sans text-3xl leading-none font-semibold tracking-tight text-[#F4F6EF] tabular-nums">
                  <CountUpMetric value={kpis.total_records} decimals={0} duration={950} />
                </div>
                <div className="mt-1.5 font-tech text-[11px] uppercase tracking-[0.1em] text-[#A3AC97]">
                  Dataset Records
                </div>
              </div>
              <div className="absolute top-[168px] right-0 text-right">
                <div className="font-sans text-3xl leading-none font-semibold tracking-tight text-[#F4F6EF] tabular-nums">
                  <CountUpMetric value={kpis.donations_recorded} decimals={0} duration={950} />
                </div>
                <div className="mt-1.5 font-tech text-[11px] uppercase tracking-[0.1em] text-[#A3AC97]">
                  Donations Logged
                </div>
              </div>
            </div>

            {/* Dominant Center Headline + Supporting Copy + Dual CTAs */}
            <div className="mx-auto max-w-[740px] rounded-3xl px-2 py-2 text-center">
              <motion.h1
                initial={prefersReduced ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: EASE_EDITORIAL }}
                className="font-editorial text-[38px] leading-[1.06] font-normal text-[#F5F7F1] sm:text-[58px] lg:text-[78px]"
              >
                Reduce <em className="hero-lime-accent italic text-[#C6FA32]">food waste,</em>
                <br />
                <em className="italic text-[#F5F7F1]">predict smarter.</em>
              </motion.h1>

              <p className="mx-auto mt-4 max-w-[490px] text-[14px] leading-relaxed text-[#D7DDD0] sm:text-[15px]">
                Anticipate daily food waste with machine learning before surplus turns into preventable loss — aligned
                with UN SDG 12.3.
              </p>

              <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
                <Link
                  to={isUnauthenticated ? '/login?redirect=%2Fpredict' : '/predict'}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#C6FA32] px-6 py-2.5 text-[13px] font-semibold text-[#080A07] transition-colors hover:bg-[#D4FC65]"
                >
                  {isUnauthenticated && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                  <span>{isUnauthenticated ? 'Sign in to predict waste' : 'Predict Waste'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to={isUnauthenticated ? '/login?redirect=%2Fdashboard' : '/dashboard'}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-white/22 bg-[#0B0E08]/80 px-6 py-2.5 text-[13px] font-medium text-[#F4F6EF] transition-colors hover:border-[#C6FA32]/55 hover:text-[#C6FA32]"
                >
                  {isUnauthenticated && <Lock className="h-3.5 w-3.5 text-[#9CA590]" aria-hidden="true" />}
                  <span>{isUnauthenticated ? 'Sign in to explore dashboard' : 'Explore Dashboard'}</span>
                </Link>
              </div>

              {heroVisualState.mode === 'particles' && (
                <div className="pointer-events-none mt-4 hidden items-center justify-center gap-2 font-tech text-[11px] uppercase tracking-[0.12em] text-[#A3AC97] md:inline-flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#C6FA32]" aria-hidden="true" />
                  <span>{heroVisualState.count.toLocaleString('en-US')}-particle canopy · move cursor to scatter</span>
                </div>
              )}
            </div>

            {/* Dedicated Mobile Compact Metrics Grid */}
            <div className="mt-7 grid grid-cols-2 gap-3 rounded-2xl border border-white/10 bg-[#0B0E08]/85 p-4 text-center sm:grid-cols-4 lg:hidden">
              <div>
                <div className="font-sans text-xl font-semibold text-[#F4F6EF] tabular-nums">
                  {health.test_r2?.toFixed(4) ?? '0.9531'}
                </div>
                <div className="mt-0.5 font-tech text-[10.5px] uppercase tracking-wider text-[#9CA590]">
                  SVR Test R²
                </div>
              </div>
              <div>
                <div className="font-sans text-xl font-semibold text-[#F4F6EF] tabular-nums">
                  {health.test_mae_kg ?? 1.61} kg
                </div>
                <div className="mt-0.5 font-tech text-[10.5px] uppercase tracking-wider text-[#9CA590]">
                  Test MAE
                </div>
              </div>
              <div>
                <div className="font-sans text-xl font-semibold text-[#F4F6EF] tabular-nums">
                  {kpis.total_records.toLocaleString('en-US')}
                </div>
                <div className="mt-0.5 font-tech text-[10.5px] uppercase tracking-wider text-[#9CA590]">
                  Records
                </div>
              </div>
              <div>
                <div className="font-sans text-xl font-semibold text-[#F4F6EF] tabular-nums">
                  {kpis.donations_recorded.toLocaleString('en-US')}
                </div>
                <div className="mt-0.5 font-tech text-[10.5px] uppercase tracking-wider text-[#9CA590]">
                  Donations
                </div>
              </div>
            </div>
          </motion.div>

          {/* Product Preview Cards: flat clean grid on mobile/tablet, subtle non-levitating fanned layout on desktop */}
          <motion.div
            style={prefersReduced ? undefined : { y: heroCardsY }}
            initial={prefersReduced ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.14, ease: EASE_EDITORIAL }}
            className="mx-auto mt-8 grid w-full max-w-[1260px] grid-cols-1 gap-4 pb-8 will-change-transform md:grid-cols-3 lg:mt-16 lg:flex lg:items-end lg:justify-center lg:gap-6 lg:pb-0"
          >
            {/* 1. Waste Logs Preview */}
            <div className="w-full lg:w-[32%]">
              <Link
                to={isUnauthenticated ? '/login?redirect=%2Fdashboard' : '/dashboard'}
                className="flashcard-left reference-glass-panel group block w-full rounded-2xl border border-white/[0.12] p-5 hover:z-30 hover:border-[#C6FA32]/45 lg:min-h-[340px]"
              >
                <div className="mb-3.5 flex items-center justify-between font-tech text-xs text-[#E4E9DC]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#C6FA32]" aria-hidden="true" />
                    <span>Waste logs</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#9CA590] transition-colors group-hover:text-[#C6FA32]">
                    {isUnauthenticated && <Lock className="h-3 w-3" aria-hidden="true" />}
                    <span>Dashboard →</span>
                  </span>
                </div>

                <div className="space-y-2">
                  {activityItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-black/35 px-3 py-2 transition-colors group-hover:border-[#C6FA32]/20"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/[0.14] font-tech text-[10px] font-medium text-[#F4F6EF]">
                          {item.code}
                        </span>
                        <span className="truncate font-tech text-[11px] text-[#E4E9DC]">{item.label}</span>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 font-tech text-[10px] leading-tight ${
                          pillStyles[item.styleIdx]
                        }`}
                      >
                        {item.pill}
                      </span>
                    </div>
                  ))}
                </div>
              </Link>
            </div>

            {/* 2. Waste Forecast Center Preview */}
            <div className="w-full lg:w-[34%]">
              <Link
                to={isUnauthenticated ? '/login?redirect=%2Fpredict' : '/predict'}
                className="flashcard-center reference-center-panel group block w-full rounded-2xl border border-[#C6FA32]/25 p-5 hover:z-30 hover:border-[#C6FA32]/60 lg:min-h-[364px] lg:p-6"
              >
                <div className="flex items-center justify-between font-tech text-xs text-[#E4EAE0]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#C6FA32]" aria-hidden="true" />
                    <span>{activeForecast ? 'Latest prediction' : 'Dataset baseline'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#9CA590] transition-colors group-hover:text-[#C6FA32]">
                    {isUnauthenticated && <Lock className="h-3 w-3" aria-hidden="true" />}
                    <span>Predict →</span>
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-sans text-[46px] leading-none font-light tracking-[-0.03em] text-[#F6F8F2] tabular-nums lg:text-[54px]">
                      {activeForecast ? activeForecast.predicted_waste_kg.toFixed(1) : kpis.avg_waste_kg.toFixed(1)}
                    </span>
                    <span className="font-tech text-xs text-[#C8D0BE]">
                      {activeForecast ? `kg / ${activeForecast.purchase_quantity}kg` : 'kg mean'}
                    </span>
                  </div>

                  <span className="rounded-full border border-[#C6FA32]/50 bg-[#C6FA32]/12 px-2.5 py-1 font-tech text-[11px] text-[#C6FA32]">
                    SVR RBF
                  </span>
                </div>

                <div className="mt-4 hidden md:block">
                  <CenterForecastChart weekdayData={dashboardData.by_weekday} />
                </div>
              </Link>
            </div>

            {/* 3. Surplus Timeline Preview */}
            <div className="w-full lg:w-[32%]">
              <Link
                to="/analysis"
                className="flashcard-right reference-glass-panel group block w-full rounded-2xl border border-white/[0.12] p-5 hover:z-30 hover:border-[#C6FA32]/45 lg:min-h-[340px]"
              >
                <div className="mb-3 flex items-center justify-between font-tech text-xs text-[#E4E9DC]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#C6FA32]" aria-hidden="true" />
                    <span>Surplus timeline</span>
                  </span>
                  <span className="text-[11px] text-[#9CA590] transition-colors group-hover:text-[#C6FA32]">
                    Analysis →
                  </span>
                </div>

                <div className="mb-2.5 flex justify-between font-tech text-[10.5px] text-[#A3AC97]">
                  {TIMELINE_LANES.map((t) => (
                    <span key={t.label}>{t.label}</span>
                  ))}
                </div>

                <div className="relative space-y-2.5 border-t border-white/[0.08] pt-3">
                  <div className="pointer-events-none absolute inset-0 grid grid-cols-4">
                    <div className="border-r border-white/[0.05]" />
                    <div className="border-r border-white/[0.05]" />
                    <div className="border-r border-white/[0.05]" />
                    <div />
                  </div>

                  <div
                    className="timeline-scrubber pointer-events-none absolute top-[-4px] bottom-0 left-[41%] z-10 w-px bg-[#C6FA32]/80"
                    aria-hidden="true"
                  >
                    <span className="absolute -top-0.5 -left-[3px] h-[6px] w-[6px] rounded-[1px] bg-[#C6FA32]" />
                  </div>

                  {TIMELINE_LANES.map((lane) => (
                    <div key={lane.label} className="relative h-[20px]">
                      {lane.blocks.map((blk, i) => (
                        <span
                          key={i}
                          style={{ left: blk.left, width: blk.width }}
                          className={`absolute top-0 bottom-0 rounded-[4px] ${
                            blk.dir === 'right' ? 'timeline-block-right' : 'timeline-block-left'
                          } ${blk.active ? 'bg-[#C6FA32]' : 'bg-white/[0.16]'}`}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* BELOW THE FOLD */}
      <section id="capabilities" className="relative z-20 overflow-hidden border-t border-white/[0.06] bg-[#080A07] px-5 pt-20 pb-20 sm:px-8 lg:px-10 lg:pt-24">
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <AmbientCanopyField density={38} className="opacity-45" />
        </div>
        <div className="relative z-10 mx-auto max-w-[1260px]">
          <RevealSection className="mb-10 flex flex-col gap-3 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#C6FA32]/25 bg-[#C6FA32]/[0.08] px-3 py-1 font-tech text-[11px] uppercase tracking-[0.12em] text-[#C6FA32]">
                System Modules
              </span>
              <h2 className="mt-3 font-editorial text-3xl font-normal text-[#F5F7F1] sm:text-5xl">
                Built to turn <em className="italic text-[#C6FA32]">surplus forecasts</em> into action.
              </h2>
            </div>
            <p className="max-w-md text-[13.5px] leading-relaxed text-[#A3AC97]">
              Four connected workspaces grounded in {kpis.total_records.toLocaleString('en-US')} inventory logs across
              cafeterias, restaurants, cloud kitchens, and supermarkets.
            </p>
          </RevealSection>

          {/* 4 Selected Spotlight Module Cards */}
          <StaggerGrid className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <StaggerCard>
              <SpotlightCard
                as={Link}
                to={isUnauthenticated ? '/login?redirect=%2Fdashboard' : '/dashboard'}
                className="group flex h-full flex-col justify-between p-6 hover:-translate-y-1"
              >
                <div className="relative z-10">
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#C6FA32]/28 bg-[#C6FA32]/[0.1] text-[#C6FA32]">
                      <LayoutDashboard className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
                    </span>
                    <span className="inline-flex items-center gap-1 font-tech text-xs text-[#9CA590] transition-colors group-hover:text-[#C6FA32]">
                      {isUnauthenticated && <Lock className="h-3 w-3" aria-hidden="true" />}
                      {isUnauthenticated ? 'Sign in' : 'Open'} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                  <h3 className="mt-5 text-base font-semibold text-[#F4F6EF] transition-colors group-hover:text-[#C6FA32]">
                    System Dashboard
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#A3AC97]">
                    Inspect {kpis.total_waste_kg.toLocaleString('en-US')} kg of historical waste, operational
                    priorities, and inventory logs.
                  </p>
                </div>

                <div className="verdant-sub-surface relative z-10 mt-5 p-3">
                  <div className="flex items-center justify-between font-tech text-[11px] text-[#9CA590]">
                    <span>Waste-to-order rate</span>
                    <span className="font-medium text-[#C6FA32] tabular-nums">{kpis.waste_rate_pct}%</span>
                  </div>
                  <div className="mt-2 flex h-7 items-end gap-1" aria-hidden="true">
                    {(dashboardData.monthly_trend || []).slice(0, 12).map((m, idx) => {
                      const ratio = Math.max(0.28, Math.min(1, m.total_waste / 4600));
                      return (
                        <motion.span
                          key={m.month}
                          style={{ height: `${Math.round(ratio * 100)}%` }}
                          initial={prefersReduced ? { scaleY: 1 } : { scaleY: 0 }}
                          whileInView={{ scaleY: 1 }}
                          viewport={VIEWPORT_ONCE}
                          transition={{ duration: 0.45, delay: idx * 0.03, ease: EASE_EDITORIAL }}
                          className={`flex-1 origin-bottom rounded-[2px] ${idx === 9 ? 'bg-[#C6FA32]' : 'bg-white/[0.18]'}`}
                        />
                      );
                    })}
                  </div>
                </div>
              </SpotlightCard>
            </StaggerCard>

            <StaggerCard>
              <SpotlightCard
                as={Link}
                to="/analysis"
                className="group flex h-full flex-col justify-between p-6 hover:-translate-y-1"
              >
                <div className="relative z-10">
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#C6FA32]/28 bg-[#C6FA32]/[0.1] text-[#C6FA32]">
                      <BarChart3 className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
                    </span>
                    <span className="inline-flex items-center gap-1 font-tech text-xs text-[#9CA590] transition-colors group-hover:text-[#C6FA32]">
                      Analyze <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                  <h3 className="mt-5 text-base font-semibold text-[#F4F6EF] transition-colors group-hover:text-[#C6FA32]">
                    Exploratory Analysis
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#A3AC97]">
                    Slice records by facility, category, weather, and cold-chain temperature with segment comparisons.
                  </p>
                </div>

                <div className="verdant-sub-surface relative z-10 mt-5 space-y-1.5 p-3">
                  {(dashboardData.by_category || []).slice(0, 3).map((cat, idx) => (
                    <div key={cat.category} className="flex items-center gap-2 font-tech text-[11px]">
                      <span className="w-20 truncate text-[#9CA590]">{cat.category}</span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                        <motion.div
                          style={{ width: `${Math.min(100, (cat.avg_waste / 10) * 100)}%` }}
                          initial={prefersReduced ? { scaleX: 1 } : { scaleX: 0 }}
                          whileInView={{ scaleX: 1 }}
                          viewport={VIEWPORT_ONCE}
                          transition={{ duration: 0.6, delay: idx * 0.08, ease: EASE_EDITORIAL }}
                          className={`h-full origin-left rounded-full ${idx === 0 ? 'bg-[#C6FA32]' : 'bg-white/30'}`}
                        />
                      </div>
                      <span className="tabular-nums text-[#E4E9DC]">{cat.avg_waste}kg</span>
                    </div>
                  ))}
                </div>
              </SpotlightCard>
            </StaggerCard>

            <StaggerCard>
              <SpotlightCard
                as={Link}
                to={isUnauthenticated ? '/login?redirect=%2Fpredict' : '/predict'}
                className="group flex h-full flex-col justify-between p-6 hover:-translate-y-1"
              >
                <div className="relative z-10">
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#C6FA32]/28 bg-[#C6FA32]/[0.1] text-[#C6FA32]">
                      <Sparkles className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
                    </span>
                    <span className="inline-flex items-center gap-1 font-tech text-xs text-[#9CA590] transition-colors group-hover:text-[#C6FA32]">
                      {isUnauthenticated && <Lock className="h-3 w-3" aria-hidden="true" />}
                      {isUnauthenticated ? 'Sign in' : 'Predict'} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                  <h3 className="mt-5 text-base font-semibold text-[#F4F6EF] transition-colors group-hover:text-[#C6FA32]">
                    SVR Waste Predictor
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#A3AC97]">
                    Estimate expected batch waste from order quantity, demand, shelf life, storage temperature, and
                    date.
                  </p>
                </div>

                <div className="verdant-sub-surface relative z-10 mt-5 p-3">
                  <div className="flex items-center justify-between font-tech text-[11px] text-[#9CA590]">
                    <span>RBF Kernel</span>
                    <span className="font-medium text-[#C6FA32] tabular-nums">
                      R² {health.test_r2?.toFixed(4) ?? '0.9531'}
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {['Order', 'Demand', 'Temp', 'Date'].map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-white/12 bg-white/[0.04] px-2 py-0.5 font-tech text-[10.5px] text-[#D7DDD0]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </SpotlightCard>
            </StaggerCard>

            <StaggerCard>
              <SpotlightCard
                as={Link}
                to={isUnauthenticated ? '/login?redirect=%2Fdonations' : '/donations'}
                className="group flex h-full flex-col justify-between p-6 hover:-translate-y-1"
              >
                <div className="relative z-10">
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#C6FA32]/28 bg-[#C6FA32]/[0.1] text-[#C6FA32]">
                      <HeartHandshake className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
                    </span>
                    <span className="inline-flex items-center gap-1 font-tech text-xs text-[#9CA590] transition-colors group-hover:text-[#C6FA32]">
                      {isUnauthenticated && <Lock className="h-3 w-3" aria-hidden="true" />}
                      {isUnauthenticated ? 'Sign in' : 'Review'} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                  <h3 className="mt-5 text-base font-semibold text-[#F4F6EF] transition-colors group-hover:text-[#C6FA32]">
                    Donation Advisory
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#A3AC97]">
                    Evaluate cold-chain rules and document human verification steps before surplus dispatch.
                  </p>
                </div>

                <div className="verdant-sub-surface relative z-10 mt-5 p-3">
                  <div className="flex items-center justify-between font-tech text-[11px]">
                    <span className="text-[#9CA590]">Logged batches</span>
                    <span className="text-[#C6FA32] tabular-nums">{kpis.donations_recorded.toLocaleString('en-US')}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-1.5 font-tech text-[11px] text-[#D7DDD0]">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#C6FA32]" aria-hidden="true" />
                      <span>Human checklist</span>
                    </span>
                    <span className="rounded-full border border-[#C6FA32]/30 bg-[#C6FA32]/10 px-2 py-0.5 text-[10.5px] text-[#C6FA32]">
                      {kpis.donation_rate_pct}%
                    </span>
                  </div>
                </div>
              </SpotlightCard>
            </StaggerCard>
          </StaggerGrid>

          {/* Interactive Decision Pipeline */}
          <RevealSection className="mt-14" delay={0.04}>
            <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="font-tech text-[11px] uppercase tracking-[0.14em] text-[#C6FA32]">Decision Pipeline</div>
                <h3 className="mt-1.5 font-editorial text-3xl text-[#F5F7F1] sm:text-4xl">
                  From inventory signal to <em className="italic text-[#C6FA32]">verified surplus action.</em>
                </h3>
              </div>
              <Link to="/about" className="group inline-flex items-center gap-1 font-tech text-xs text-[#9CA590] hover:text-[#C6FA32]">
                <span>Inspect full architecture</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </div>

            <SurfaceCard className="overflow-hidden">
              <div className="grid grid-cols-1 divide-y divide-white/[0.08] md:grid-cols-4 md:divide-x md:divide-y-0">
                {PIPELINE_STEPS.map((item, idx) => {
                  const isActive = idx === activePipelineIdx;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setActivePipelineIdx(idx)}
                      className={`relative p-5 text-left transition-colors ${
                        isActive ? 'bg-[#C6FA32]/[0.07]' : 'hover:bg-white/[0.025]'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId={prefersReduced ? undefined : 'pipeline-active-bar'}
                          transition={SPRING_PILL}
                          className="pointer-events-none absolute top-0 right-4 left-4 h-[2px] rounded-full bg-[#C6FA32]"
                          aria-hidden="true"
                        />
                      )}
                      <div className="flex items-center justify-between">
                        <span
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-full border font-tech text-xs font-medium ${
                            isActive
                              ? 'border-[#C6FA32] bg-[#C6FA32] font-semibold text-[#080A07]'
                              : 'border-[#C6FA32]/40 bg-[#C6FA32]/[0.08] text-[#C6FA32]'
                          }`}
                        >
                          {item.step}
                        </span>
                        {idx < PIPELINE_STEPS.length - 1 && (
                          <ArrowRight className="hidden h-3.5 w-3.5 text-[#8C9580] md:block" aria-hidden="true" />
                        )}
                      </div>
                      <h4 className={`mt-4 text-sm font-semibold ${isActive ? 'text-[#C6FA32]' : 'text-[#F4F6EF]'}`}>
                        {item.title}
                      </h4>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-[#9CA590]">{item.detail}</p>
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-white/[0.08] bg-[#0C0F08] px-5 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2 font-tech text-xs">
                  <span className="inline-flex items-center gap-2 text-[#C6FA32]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#C6FA32]" aria-hidden="true" />
                    Stage {PIPELINE_STEPS[activePipelineIdx].step} · {PIPELINE_STEPS[activePipelineIdx].telemetryTag}
                  </span>
                  <span className="text-[#D7DDD0]">{PIPELINE_STEPS[activePipelineIdx].telemetrySample}</span>
                </div>
              </div>
            </SurfaceCard>
          </RevealSection>

          {/* Historical Category Benchmarks + Category Spotlight */}
          <RevealSection className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-12" delay={0.04}>
            <div className="lg:col-span-7">
              <SurfaceCard className="min-w-0 p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-tech text-xs uppercase tracking-[0.12em] text-[#E4E9DC]">
                      Historical Category Benchmarks
                    </div>
                    <p className="mt-1 text-[13px] text-[#9CA590]">
                      {selectedBusiness === 'All'
                        ? `Select any category row to inspect storage thresholds · ${kpis.total_records.toLocaleString('en-US')} records (2025)`
                        : `${selectedBusiness} · Select any row to inspect · ${benchmarkRecordCount.toLocaleString('en-US')} records`}
                    </p>
                  </div>
                  <Link
                    to={`/analysis${selectedBusiness !== 'All' ? `?business_type=${encodeURIComponent(selectedBusiness)}` : ''}`}
                    className="group inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 font-tech text-xs text-[#C6FA32] transition hover:border-[#C6FA32]/45"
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

                <div className={`w-full overflow-x-auto transition-opacity ${loadingBenchmarks ? 'opacity-60' : 'opacity-100'}`}>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.08] font-tech text-[11px] uppercase tracking-wider text-[#9CA590]">
                        <th className="py-2.5 pr-3 font-medium">Category</th>
                        <th className="py-2.5 pr-3 text-right font-medium">Total Waste</th>
                        <th className="py-2.5 pr-3 text-right font-medium">Mean / Log</th>
                        <th className="py-2.5 pr-3 text-right font-medium">Avg Shelf</th>
                        <th className="py-2.5 text-right font-medium">Donations</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {categories.map((cat, idx) => {
                        const isSelected = activeCategory?.category === cat.category;
                        return (
                          <tr
                            key={cat.category}
                            onClick={() => setSelectedCategoryName(cat.category)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-[#C6FA32]/[0.09]' : 'hover:bg-white/[0.03]'
                            }`}
                          >
                            <td className="py-2.5 pr-3 font-medium text-[#E8EDE2]">
                              <button
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => setSelectedCategoryName(cat.category)}
                                className="inline-flex w-full items-center gap-2 text-left"
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    isSelected ? 'bg-[#C6FA32]' : 'bg-white/25'
                                  }`}
                                  aria-hidden="true"
                                />
                                <span className={isSelected ? 'text-[#C6FA32]' : undefined}>{cat.category}</span>
                              </button>
                            </td>
                            <td className="py-2.5 pr-3 text-right font-tech tabular-nums text-[#F4F6EF]">
                              <div>{cat.total_waste.toLocaleString('en-US')} kg</div>
                              <div className="mt-1.5 ml-auto h-[3px] w-full max-w-[100px] overflow-hidden rounded-full bg-white/[0.07]">
                                <motion.div
                                  className={`h-full origin-left rounded-full ${isSelected || idx === 0 ? 'bg-[#C6FA32]' : 'bg-white/[0.24]'}`}
                                  style={{ width: `${Math.max(4, (cat.total_waste / maxCategoryWaste) * 100)}%` }}
                                  initial={prefersReduced ? { scaleX: 1 } : { scaleX: 0 }}
                                  whileInView={{ scaleX: 1 }}
                                  viewport={VIEWPORT_ONCE}
                                  transition={{ duration: 0.55, delay: idx * 0.05, ease: EASE_EDITORIAL }}
                                />
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 text-right font-tech tabular-nums text-[#C6FA32]">
                              {cat.avg_waste} kg
                            </td>
                            <td className="py-2.5 pr-3 text-right font-tech tabular-nums text-[#D7DDD0]">
                              {cat.avg_shelf_life} d
                            </td>
                            <td className="py-2.5 text-right font-tech tabular-nums text-[#D7DDD0]">
                              {cat.donations}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </SurfaceCard>
            </div>

            <div className="lg:col-span-5">
              <SurfaceCard variant="accent" className="flex h-full min-w-0 flex-col justify-between p-6">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-tech text-xs uppercase tracking-[0.12em] text-[#C6FA32]">
                      Category Spotlight
                    </span>
                    <span className="rounded-full border border-[#C6FA32]/40 bg-[#C6FA32]/10 px-2.5 py-0.5 font-tech text-[11px] text-[#C6FA32]">
                      {selectedBusiness === 'All' ? 'All Profiles' : selectedBusiness}
                    </span>
                  </div>

                  {activeCategory && (
                    <div>
                      <div className="mt-4 flex items-baseline justify-between gap-3">
                        <h3 className="font-editorial text-3xl text-[#F5F7F1]">{activeCategory.category}</h3>
                        <span className="font-tech text-xs tabular-nums text-[#9CA590]">
                          {activeCategory.records.toLocaleString('en-US')} logs
                        </span>
                      </div>

                      <div className="mt-4 flex items-baseline gap-2">
                        <span className="font-sans text-4xl font-semibold tracking-tight text-[#F6F8F2] tabular-nums">
                          {activeCategory.avg_waste}
                        </span>
                        <span className="font-tech text-xs text-[#C6FA32]">kg mean waste / record</span>
                      </div>

                      <div className="verdant-sub-surface mt-5 grid grid-cols-2 divide-x divide-white/[0.08]">
                        <div className="p-3.5">
                          <div className="font-tech text-[11px] uppercase tracking-wider text-[#9CA590]">
                            Waste-to-Order
                          </div>
                          <div className="mt-1 font-tech text-base font-semibold tabular-nums text-[#F4F6EF]">
                            {activeCategory.waste_rate_pct}%
                          </div>
                        </div>
                        <div className="p-3.5">
                          <div className="font-tech text-[11px] uppercase tracking-wider text-[#9CA590]">
                            Avg Shelf Life
                          </div>
                          <div className="mt-1 font-tech text-base font-semibold tabular-nums text-[#F4F6EF]">
                            {activeCategory.avg_shelf_life} days
                          </div>
                        </div>
                      </div>

                      <div className="verdant-sub-surface mt-3 p-3.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <ThermometerSnowflake className="h-4 w-4 shrink-0 text-[#C6FA32]" aria-hidden="true" />
                            <div>
                              <div className="font-tech text-[11px] uppercase tracking-wider text-[#9CA590]">
                                Reference Storage Target
                              </div>
                              <div className="font-tech text-xs text-[#F4F6EF]">
                                {activeCategoryGuide?.idealTempRange ||
                                  activeCategoryPreset?.ideal_temp_range ||
                                  `${activeCategory.avg_temp ?? '--'}°C avg`}
                              </div>
                            </div>
                          </div>
                          <span className="font-tech text-xs tabular-nums text-[#C6FA32]">
                            {activeCategory.donations} donated
                          </span>
                        </div>
                      </div>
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
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#C6FA32] px-5 py-2 text-xs font-semibold text-[#080A07] transition-colors hover:bg-[#D4FC65]"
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
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 font-tech text-xs text-[#E4E9DC] transition-colors hover:border-[#C6FA32]/45 hover:text-[#C6FA32]"
                  >
                    {isUnauthenticated && <Lock className="h-3 w-3" aria-hidden="true" />}
                    <span>Check advisory</span>
                  </Link>
                </div>
              </SurfaceCard>
            </div>
          </RevealSection>

          {/* UN SDG 12.3 Impact Architecture */}
          <RevealSection className="mt-12" delay={0.06}>
            <SpotlightCard accent className="relative overflow-hidden p-6 sm:p-8 lg:p-10">
              <div className="verdant-dot-matrix pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />
              <div className="relative z-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <div className="font-tech text-[11px] uppercase tracking-[0.14em] text-[#C6FA32]">
                    UN SDG 12 · Target 12.3 Impact Architecture
                  </div>
                  <h3 className="mt-3 font-editorial text-3xl leading-tight text-[#F5F7F1] sm:text-4xl">
                    Prevent waste at procurement, <em className="italic text-[#C6FA32]">redirect safe surplus.</em>
                  </h3>
                  <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-[#D7DDD0]">
                    Overproduction drives <strong className="font-semibold text-[#F4F6EF]">65.4%</strong> of recorded
                    waste and expired stock drives <strong className="font-semibold text-[#F4F6EF]">20.9%</strong>.
                    Pairing an RBF Support Vector Regressor (
                    <span className="font-tech text-[#C6FA32]">
                      Test R² = {health.test_r2?.toFixed(4) ?? '0.9531'}
                    </span>
                    ) with storage checks and human verification helps teams reduce excess ordering before spoilage.
                  </p>

                  <div className="verdant-sub-surface mt-6 p-4">
                    <div className="mb-2.5 font-tech text-[11px] uppercase tracking-[0.12em] text-[#9CA590]">
                      Recorded waste composition ({kpis.total_records.toLocaleString('en-US')} entries)
                    </div>
                    <CompositionBar segments={reasonSegments} ariaLabel="Recorded waste reasons composition" />
                  </div>

                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    <Link
                      to={isUnauthenticated ? '/login?redirect=%2Fpredict' : '/predict'}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#C6FA32] px-5 py-2.5 text-xs font-semibold text-[#080A07] transition-colors hover:bg-[#D4FC65]"
                    >
                      {isUnauthenticated && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                      <span>{isUnauthenticated ? 'Sign in to run prediction' : 'Run live prediction'}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                    <Link
                      to="/about"
                      className="inline-flex min-h-[42px] items-center rounded-full border border-white/15 bg-white/[0.04] px-5 py-2.5 font-tech text-xs text-[#E4E9DC] transition-colors hover:border-[#C6FA32]/45 hover:text-[#C6FA32]"
                    >
                      Read methodology
                    </Link>
                  </div>
                </div>

                <div className="flex flex-col items-center justify-center lg:col-span-5">
                  <ScrollParallax offsetY={16} className="flex flex-col items-center justify-center">
                    <div className="relative flex h-60 w-60 items-center justify-center sm:h-64 sm:w-64">
                    <svg viewBox="0 0 280 280" className="h-full w-full" aria-hidden="true">
                      <defs>
                        <radialGradient id="orbitalCoreGlow" cx="50%" cy="50%" r="50%">
                          <stop offset="0%" stopColor="#C6FA32" stopOpacity="0.22" />
                          <stop offset="60%" stopColor="#6E941C" stopOpacity="0.06" />
                          <stop offset="100%" stopColor="#080A07" stopOpacity="0" />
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
                          stroke="rgba(198, 250, 50, 0.25)"
                          strokeWidth="1"
                        />
                        <circle cx="31" cy="180" r="3.5" fill="#C6FA32" />
                      </g>
                      <g className="orbital-spin-reverse">
                        <ellipse
                          cx="140"
                          cy="140"
                          rx="98"
                          ry="38"
                          transform="rotate(24 140 140)"
                          fill="none"
                          stroke="rgba(244, 246, 239, 0.2)"
                          strokeWidth="1"
                        />
                        <circle cx="228" cy="179" r="3" fill="#F4F6EF" />
                      </g>
                      <circle
                        cx="140"
                        cy="140"
                        r="68"
                        fill="none"
                        stroke="rgba(198, 250, 50, 0.2)"
                        strokeDasharray="3 5"
                        strokeWidth="1"
                      />
                    </svg>

                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#C6FA32]/40 bg-[#0E130A] text-[#C6FA32]">
                        <Cpu className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
                      </span>
                      <div className="mt-3 font-sans text-2xl font-semibold text-[#F5F7F1] tabular-nums">
                        <CountUpMetric value={kpis.donations_recorded} decimals={0} duration={850} />
                      </div>
                      <div className="font-tech text-[11px] uppercase tracking-[0.12em] text-[#A3AC97]">
                        Donations Logged
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap justify-center gap-2 font-tech text-[11px] text-[#D7DDD0]">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-black/40 px-3 py-1">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#C6FA32]" aria-hidden="true" />
                      Predict surplus early
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-black/40 px-3 py-1">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#C6FA32]" aria-hidden="true" />
                      Verify cold-chain safety
                    </span>
                  </div>
                  </ScrollParallax>
                </div>
              </div>
            </SpotlightCard>
          </RevealSection>
        </div>
      </section>
    </div>
  );
}
