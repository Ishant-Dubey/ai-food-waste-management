import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  HeartHandshake,
  Target,
  ThermometerSnowflake,
} from 'lucide-react';
import { useDataState } from '../context/AppContext';
import { OfflineBanner } from '../components/OfflineBanner';
import { StatusPill } from '../components/StatusPill';
import { PageHeader } from '../components/PageHeader';
import { ChartTooltip } from '../components/ChartTooltip';
import { SurfaceCard } from '../components/shared/SurfaceCard';
import { ChartCard } from '../components/shared/ChartCard';
import { EASE_EDITORIAL } from '../lib/motion';

const ARCHITECTURE_STAGES = [
  {
    id: 'inputs',
    num: '01',
    title: 'Operational Inputs',
    formula: 'x = [Purchase_Qty, Daily_Demand, Shelf_Life, Temp, Promo, Weather, Category, Facility]',
    summary:
      'Collects business type, food category, purchase quantity (kg), daily demand (kg), shelf life (days), storage temperature (°C), promotion flag, weather condition, and calendar date.',
  },
  {
    id: 'cyclical',
    num: '02',
    title: 'Cyclical Date Encoding',
    formula: 'sin(2π·d/7), cos(2π·d/7), sin(2π·(m−1)/12), cos(2π·(m−1)/12)',
    summary:
      'Projects weekday (0–6) and month (1–12) onto unit-circle sine and cosine coordinates so periodic weekly and seasonal patterns remain continuous across calendar boundaries.',
  },
  {
    id: 'scaler',
    num: '03',
    title: 'StandardScaler Preprocessing',
    formula: 'z = (x − μ_train) / σ_train',
    summary:
      'Fits zero-mean, unit-variance scaling on the 6,400 training rows for Purchase_Quantity, Shelf_Life_Days, Storage_Temperature, and Daily_Demand before applying identical transform parameters at test/inference time.',
  },
  {
    id: 'svr',
    num: '04',
    title: 'RBF Kernel SVR',
    formula: 'K(x, x′) = exp(−0.01 · ‖x − x′‖²), C = 100, ε = 1.0',
    summary:
      'Fine-tuned Support Vector Regressor outputs continuous Waste_Quantity (kg), clamped at ≥ 0 kg. Achieves Test R² = 0.9531 and Test MAE ≈ 1.61 kg across 1,600 held-out test records.',
  },
  {
    id: 'advisory',
    num: '05',
    title: 'Rule-Based Advisory',
    formula: 'recoverable_kg = ŷ · ρ(temp ∈ band, shelf_life)',
    summary:
      'Separately evaluates the predicted surplus against category-specific safe storage windows and generates an operational checklist requiring human verification before redistribution.',
  },
];

const SDG_PILLARS = [
  {
    num: '01 · Source Prevention',
    stat: '65.4% Overproduction',
    icon: Target,
    detail: 'Forecast expected waste before ordering or prep so purchase volumes align closer to daily demand.',
  },
  {
    num: '02 · Cold-Chain Vigilance',
    stat: '20.9% Expired Stock',
    icon: ThermometerSnowflake,
    detail: 'Flag storage temperature deviations against category reference thresholds across perishable inventory.',
  },
  {
    num: '03 · Safe Surplus Recovery',
    stat: '13.2% Historical Donations',
    icon: HeartHandshake,
    detail: 'Support structured human verification for surplus batches eligible for food-rescue review.',
  },
];

const MODEL_LIMITATIONS = [
  'Trained on an 8,000-record 2025 inventory dataset; generalizability to unrepresented store formats, regional climates, or external supply shocks is not guaranteed.',
  'Test R² = 0.9531 reflects variance explained on the 1,600-sample held-out split and is not a percentage accuracy guarantee; individual predictions carry an average error of ~1.61 kg (95th percentile absolute error: 4.35 kg).',
  'The ML model estimates waste quantity only. It does not assess food microbiology, allergen cross-contact, or legal donation eligibility — those require rule checks and human verification.',
  'Unmodeled operational factors (local holidays, discount depth, staffing constraints, and supplier quality variation) are excluded from the feature schema.',
];

export function AboutPage() {
  const { dashboardData } = useDataState();
  const prefersReduced = useReducedMotion();
  const benchmarks = dashboardData.model_benchmarks || [];
  const summary = dashboardData.model_summary || {};
  const errorDist = dashboardData.test_error_distribution || null;

  const [activeStageId, setActiveStageId] = useState('svr');
  const activeIdx = Math.max(0, ARCHITECTURE_STAGES.findIndex((s) => s.id === activeStageId));
  const activeStage = ARCHITECTURE_STAGES[activeIdx] || ARCHITECTURE_STAGES[3];

  const stepStage = (delta) => {
    const nextIdx = (activeIdx + delta + ARCHITECTURE_STAGES.length) % ARCHITECTURE_STAGES.length;
    setActiveStageId(ARCHITECTURE_STAGES[nextIdx].id);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <OfflineBanner contextLabel="Viewing static methodology & evaluation snapshot" />

      <PageHeader
        eyebrow="Methodology & Architecture"
        title="Model,"
        accent="Data & SDG 12.3"
        maxWidth="max-w-5xl"
        description="Technical documentation of the dataset schema, preprocessing pipeline, RBF Support Vector Regressor hyperparameters, test-set error profile, and known limitations."
      />

      {/* SDG 12.3 Alignment */}
      <SurfaceCard variant="accent" className="mb-8 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-tech text-xs uppercase tracking-wider text-[#C6FA32]">
            Sustainability Alignment
          </span>
          <StatusPill status="limeOutline">UN SDG 12 · Target 12.3</StatusPill>
        </div>
        <h2 className="mt-2 font-editorial text-3xl text-[#F4F6EF]">
          Responsible Consumption &amp; Production
        </h2>
        <p className="mt-2.5 text-[14px] leading-relaxed text-[#D7DDD0]">
          United Nations Sustainable Development Goal 12.3 targets halving per-capita global food waste at retail and
          consumer levels and reducing food losses along supply chains by 2030. In the 8,000-record dataset,{' '}
          <strong className="font-semibold text-[#F4F6EF]">overproduction accounts for 65.4%</strong> of wasted kg
          (30,224 kg) and <strong className="font-semibold text-[#F4F6EF]">expired stock accounts for 20.9%</strong>{' '}
          (9,630 kg).
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-white/[0.08] pt-5 sm:grid-cols-3">
          {SDG_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div key={pillar.num} className="verdant-sub-surface p-4">
                <div className="flex items-center justify-between">
                  <Icon className="h-4 w-4 text-[#C6FA32]" aria-hidden="true" />
                  <span className="font-tech text-[11px] text-[#C6FA32]">{pillar.stat}</span>
                </div>
                <div className="mt-2.5 font-tech text-xs font-semibold text-[#F4F6EF]">{pillar.num}</div>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#9CA590]">{pillar.detail}</p>
              </div>
            );
          })}
        </div>
      </SurfaceCard>

      {/* Dataset, Preprocessing & Evaluation Summary */}
      <SurfaceCard className="mb-8 p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-[#F4F6EF]">
              Dataset, Feature Engineering &amp; Model Specification
            </h2>
            <p className="mt-1 text-[13px] text-[#9CA590]">
              Trained on 6,400 samples and evaluated on 1,600 held-out test records (80/20 split, 5-fold GridSearchCV)
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusPill status="limeOutline">Test R² = {summary.test_r2 ?? 0.9531}</StatusPill>
            <StatusPill status="neutral">Test MAE ≈ {summary.test_mae_kg ?? 1.61} kg</StatusPill>
          </div>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="verdant-sub-surface p-4">
            <div className="font-tech text-[11px] uppercase text-[#9CA590]">Dataset Size &amp; Target</div>
            <div className="mt-1 font-sans text-xl font-semibold tabular-nums text-[#F4F6EF]">8,000 records</div>
            <p className="mt-1 text-[12px] text-[#9CA590]">
              Jan–Dec 2025 inventory logs. Target variable: <code className="text-[#E4E9DC]">Waste_Quantity</code> (kg).
            </p>
          </div>

          <div className="verdant-sub-surface p-4">
            <div className="font-tech text-[11px] uppercase text-[#9CA590]">Train / Test / CV</div>
            <div className="mt-1 font-sans text-xl font-semibold tabular-nums text-[#F4F6EF]">
              {summary.training_samples?.toLocaleString('en-US') ?? '6,400'} /{' '}
              {summary.testing_samples?.toLocaleString('en-US') ?? '1,600'}
            </div>
            <p className="mt-1 text-[12px] text-[#9CA590]">
              5-fold CV R² = {summary.cv_r2 ?? 0.9388} · Train R² = {summary.train_r2 ?? 0.9546} (MAE 1.50 kg).
            </p>
          </div>

          <div className="verdant-sub-surface p-4">
            <div className="font-tech text-[11px] uppercase text-[#9CA590]">SVR Hyperparameters</div>
            <div className="mt-1 font-tech text-sm font-semibold text-[#C6FA32]">kernel=&apos;rbf&apos;</div>
            <p className="mt-1 font-tech text-[12px] text-[#D7DDD0]">C = 100 · γ = 0.01 · ε = 1.0</p>
            <p className="mt-0.5 text-[12px] text-[#9CA590]">Selected via GridSearchCV.</p>
          </div>

          <div className="verdant-sub-surface p-4">
            <div className="font-tech text-[11px] uppercase text-[#9CA590]">Held-Out Evaluation</div>
            <div className="mt-1 font-sans text-xl font-semibold tabular-nums text-[#C6FA32]">R² = 0.9531</div>
            <p className="mt-1 text-[12px] text-[#9CA590]">
              Test MAE ≈ 1.61 kg · Test MSE = 14.32. R² denotes variance explained, not accuracy %.
            </p>
          </div>
        </div>

        {/* Interactive 5-Stage Pipeline */}
        <div className="mb-6">
          <h3 className="mb-3 font-tech text-xs uppercase tracking-wider text-[#E4E9DC]">
            5-Stage Inference &amp; Advisory Pipeline
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
            {ARCHITECTURE_STAGES.map((stage) => {
              const isSelected = stage.id === activeStageId;
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => setActiveStageId(stage.id)}
                  aria-pressed={isSelected}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    isSelected
                      ? 'border-[#C6FA32] bg-[#C6FA32]/12'
                      : 'border-white/10 bg-[#090D06]/45 hover:border-white/28 hover:bg-[#141A0E]'
                  }`}
                >
                  <div className="font-tech text-[11px] text-[#C6FA32]">{stage.num}</div>
                  <div className="mt-1 text-xs font-semibold text-[#F4F6EF]">{stage.title}</div>
                </button>
              );
            })}
          </div>

          <div className="verdant-sub-surface mt-3 overflow-hidden p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 font-tech text-xs uppercase tracking-wider text-[#C6FA32]">
                <span className="verdant-live-dot h-1.5 w-1.5 bg-[#C6FA32] text-[#C6FA32]" aria-hidden="true" />
                <span>Stage {activeStage.num} · {activeStage.title}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Previous pipeline stage"
                  onClick={() => stepStage(-1)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/12 text-[#D7DDD0] transition hover:border-[#C6FA32]/50 hover:text-[#C6FA32]"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Next pipeline stage"
                  onClick={() => stepStage(1)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/12 text-[#D7DDD0] transition hover:border-[#C6FA32]/50 hover:text-[#C6FA32]"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <AnimatePresence mode="wait">
              <motion.div
                key={activeStage.id}
                initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
              >
                <p className="mt-2 text-[13px] leading-relaxed text-[#D7DDD0]">{activeStage.summary}</p>
                <div className="mt-2.5 inline-block max-w-full overflow-x-auto rounded-md border border-white/10 bg-[#090D06]/55 px-3 py-1.5 font-tech text-[11.5px] text-[#C6FA32]">
                  {activeStage.formula}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Baseline Model Comparison Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] font-tech text-[11px] uppercase tracking-wider text-[#9CA590]">
                <th className="py-2.5 pr-4 font-medium">Model</th>
                <th className="py-2.5 pr-4 text-right font-medium">Test MAE (kg)</th>
                <th className="py-2.5 pr-4 text-right font-medium">Test MSE</th>
                <th className="py-2.5 text-right font-medium">Test R² Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {benchmarks.map((row) => (
                <tr key={row.model} className={row.active ? 'bg-[#C6FA32]/[0.08]' : 'hover:bg-white/[0.025]'}>
                  <td className="py-3 pr-4 font-medium text-[#F4F6EF]">
                    {row.model}
                    {row.active && (
                      <span className="ml-2 rounded-full bg-[#C6FA32] px-2 py-0.5 font-tech text-[10.5px] font-semibold text-[#080A07]">
                        Active
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-4 text-right font-tech tabular-nums text-[#E4E9DC]">
                    {row.test_mae.toFixed(2)} kg
                  </td>
                  <td className="py-3 pr-4 text-right font-tech tabular-nums text-[#9CA590]">
                    {row.test_mse.toFixed(2)}
                  </td>
                  <td className="py-3 text-right font-tech font-semibold tabular-nums text-[#C6FA32]">
                    {row.test_r2.toFixed(4)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SurfaceCard>

      {/* Model Comparison & Residual Error Distribution Charts */}
      <div className="verdant-deferred-section mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard
          title="Benchmark Test R² Comparison"
          subtitle="Explained variance (R², higher is better up to 1.0) across evaluated models"
          unit="R² score"
          sampleCount={1600}
          isEmpty={benchmarks.length === 0}
          tableCaption="Baseline and tuned model test R², MAE, and MSE"
          tableColumns={[
            { key: 'model', label: 'Model' },
            { key: 'test_r2', label: 'Test R²', align: 'right', render: (r) => r.test_r2.toFixed(4) },
            { key: 'test_mae', label: 'MAE (kg)', align: 'right', render: (r) => r.test_mae.toFixed(2) },
          ]}
          tableRows={benchmarks}
        >
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={benchmarks} layout="vertical" margin={{ top: 4, right: 16, left: 6, bottom: 4 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0.75, 1.0]}
                  tick={{ fill: '#9CA590', fontSize: 10.5, fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="model"
                  width={136}
                  tick={{ fill: '#E4E9DC', fontSize: 10, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltip unit="" />} cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }} />
                <Bar
                  dataKey="test_r2"
                  name="Test R²"
                  radius={[0, 4, 4, 0]}
                  barSize={16}
                  isAnimationActive={!prefersReduced}
                  animationDuration={650}
                  animationEasing="ease-out"
                >
                  {benchmarks.map((entry) => (
                    <Cell key={entry.model} fill={entry.active ? '#C6FA32' : '#5E6B50'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        {errorDist && Array.isArray(errorDist.buckets) && (
          <ChartCard
            title="Test Set Residual Distribution"
            subtitle="Prediction error (Predicted − Actual kg) across 1,600 held-out test records"
            unit="Sample count"
            sampleCount={errorDist.sample_count}
            tableCaption="Distribution of SVR test-set prediction residuals in kg"
            tableColumns={[
              { key: 'bucket', label: 'Error Bin (kg)' },
              { key: 'count', label: 'Records', align: 'right', render: (r) => r.count.toLocaleString('en-US') },
              { key: 'pct', label: 'Share (%)', align: 'right', render: (r) => `${r.pct}%` },
            ]}
            tableRows={errorDist.buckets}
            footer={
              <div className="flex flex-wrap gap-x-4 gap-y-1 font-tech text-[11.5px] text-[#D7DDD0]">
                <span>Median |error|: {errorDist.median_abs_error_kg} kg</span>
                <span>Within ±2 kg: {errorDist.within_2kg_pct}%</span>
                <span>95th pct |error|: {errorDist.p95_abs_error_kg} kg</span>
              </div>
            }
          >
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={errorDist.buckets} margin={{ top: 8, right: 10, left: 0, bottom: 4 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="bucket"
                    interval={0}
                    angle={-30}
                    textAnchor="end"
                    height={56}
                    tick={{ fill: '#9CA590', fontSize: 10, fontFamily: 'IBM Plex Mono' }}
                    axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#9CA590', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                    axisLine={false}
                    tickLine={false}
                    width={36}
                  />
                  <Tooltip content={<ChartTooltip unit="records" />} cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }} />
                  <Bar
                    dataKey="count"
                    name="Test Records"
                    radius={[4, 4, 0, 0]}
                    barSize={20}
                    isAnimationActive={!prefersReduced}
                    animationDuration={650}
                    animationEasing="ease-out"
                  >
                    {errorDist.buckets.map((b) => (
                      <Cell
                        key={b.bucket}
                        fill={b.bucket === '-1 to 0' || b.bucket === '0 to +1' ? '#C6FA32' : '#5E6B50'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>
        )}
      </div>

      {/* Model Limitations & Transparency */}
      <SurfaceCard className="verdant-deferred-section mb-8 p-6">
        <div className="mb-3 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-[#E8B931]" aria-hidden="true" />
          <h2 className="text-base font-semibold tracking-tight text-[#F4F6EF]">
            Model Scope &amp; Limitations
          </h2>
        </div>
        <ul className="space-y-2.5 text-[13.5px] leading-relaxed text-[#B4BCA9]">
          {MODEL_LIMITATIONS.map((lim, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#E8B931]" aria-hidden="true" />
              <span>{lim}</span>
            </li>
          ))}
        </ul>
      </SurfaceCard>

      {/* Bottom CTA */}
      <SurfaceCard variant="elevated" className="flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <h3 className="text-base font-semibold text-[#F4F6EF]">Test scenarios with the SVR model</h3>
          <p className="mt-0.5 text-[13px] text-[#9CA590]">
            Adjust facility, category, storage temperature, and demand inputs in the live Predictor workspace.
          </p>
        </div>
        <Link
          to="/predict"
          className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#C6FA32] px-5 py-2 text-xs font-semibold text-[#080A07] transition-colors hover:bg-[#D4FC65]"
        >
          <span>Open Waste Predictor</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </SurfaceCard>
    </div>
  );
}
