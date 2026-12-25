import { memo, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, GitCompareArrows, RotateCcw, Sparkles, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuthState, useDataState, useStatusState } from '../context/AppContext';
import { OfflineBanner } from '../components/OfflineBanner';
import { DatasetScopeToggle } from '../components/DatasetScopeToggle';
import { PageHeader } from '../components/PageHeader';
import { ChartTooltip } from '../components/ChartTooltip';
import { StatusPill } from '../components/StatusPill';
import { SurfaceCard } from '../components/shared/SurfaceCard';
import { KpiCard } from '../components/shared/KpiCard';
import { ChartCard } from '../components/shared/ChartCard';
import { EmptyState } from '../components/shared/StateBlocks';
import { CountUpMetric } from '../components/motion/MotionPrimitives';
import { computeOfflineAnalytics } from '../lib/offlineAnalytics';
import { EASE_EDITORIAL } from '../lib/motion';
import { buildSearchString, computeAnalysisInsights } from '../lib/workflow';

const SELECT_CLASS =
  'verdant-select min-h-[40px] w-full rounded-lg border border-white/15 bg-[#0D100B] px-3 py-2 font-tech text-xs text-[#F5F7F2] transition-colors hover:border-white/28 focus:border-[#B4EE2B] focus:outline-none focus:ring-2 focus:ring-[#B4EE2B]/20';

const CategoryAverageChartCard = memo(function CategoryAverageChartCard({
  byCategory,
  totalRecords,
  loading,
  errorMsg,
  topCatSlice,
  selectedCategory,
  onSelectCategory,
  prefersReduced,
}) {
  return (
    <ChartCard
      title="Category-Wise Average Waste"
      subtitle="Mean kg wasted per record; select any category bar or chip below to inspect details."
      unit="Mean kg"
      sampleCount={totalRecords}
      loading={loading}
      error={errorMsg}
      isEmpty={byCategory.length === 0}
      tableCaption="Category-wise mean waste, total waste, and record counts"
      tableColumns={[
        { key: 'category', label: 'Category' },
        { key: 'records', label: 'n', align: 'right', render: (r) => r.records.toLocaleString('en-US') },
        { key: 'avg_waste', label: 'Mean (kg)', align: 'right', render: (r) => r.avg_waste.toFixed(2) },
        { key: 'total_waste', label: 'Total (kg)', align: 'right', render: (r) => r.total_waste.toLocaleString('en-US') },
      ]}
      tableRows={byCategory}
      headerRight={
        topCatSlice && (
          <StatusPill status="limeOutline">
            Peak: {topCatSlice.category} ({topCatSlice.avg_waste} kg)
          </StatusPill>
        )
      }
      footer={
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 font-tech text-[11px] text-[#A2AD9B]">Inspect:</span>
          {byCategory.map((c) => {
            const isActive = selectedCategory === c.category;
            return (
              <button
                key={c.category}
                type="button"
                aria-pressed={isActive}
                onClick={() => onSelectCategory(c.category)}
                className={`rounded-full border px-2 py-0.5 font-tech text-[10.5px] whitespace-nowrap transition-colors ${
                  isActive
                    ? 'border-[#B4EE2B] bg-[#B4EE2B] font-semibold text-[#070907]'
                    : 'border-white/12 bg-white/[0.04] text-[#D5DCCF] hover:border-[#B4EE2B]/45'
                }`}
              >
                {c.category}
              </button>
            );
          })}
        </div>
      }
    >
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={byCategory} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
            <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
            <XAxis
              dataKey="category"
              interval={0}
              angle={-18}
              textAnchor="end"
              height={48}
              tick={{ fill: '#A2AD9B', fontSize: 10.5, fontFamily: 'IBM Plex Mono' }}
              axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: '#A2AD9B', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
              axisLine={false}
              tickLine={false}
              width={38}
            />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }} />
            <Bar
              dataKey="avg_waste"
              name="Mean Waste"
              radius={[4, 4, 0, 0]}
              barSize={28}
              isAnimationActive={!prefersReduced}
              animationDuration={620}
              animationEasing="ease-out"
              className="cursor-pointer"
              onClick={(entry) => {
                if (entry?.category) onSelectCategory(entry.category);
              }}
            >
              {byCategory.map((entry) => (
                <Cell
                  key={entry.category}
                  fill={entry.category === selectedCategory ? '#B4EE2B' : '#505E43'}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
});

const TemporalTrendChartCard = memo(function TemporalTrendChartCard({
  monthlyTrend,
  byWeekday,
  totalRecords,
  loading,
  errorMsg,
  prefersReduced,
}) {
  const [temporalView, setTemporalView] = useState('monthly');
  const activeRows = temporalView === 'monthly' ? monthlyTrend : byWeekday;

  return (
    <ChartCard
      title="Temporal Waste Trend"
      subtitle="Mean waste (kg) across calendar months or days of the week"
      unit="Mean kg"
      sampleCount={totalRecords}
      loading={loading}
      error={errorMsg}
      isEmpty={activeRows.length === 0}
      tableCaption="Temporal mean waste across months or weekdays"
      tableColumns={[
        { key: temporalView === 'monthly' ? 'label' : 'full_day', label: temporalView === 'monthly' ? 'Month' : 'Weekday' },
        { key: 'records', label: 'n', align: 'right', render: (r) => r.records.toLocaleString('en-US') },
        { key: 'avg_waste', label: 'Mean (kg)', align: 'right', render: (r) => r.avg_waste.toFixed(2) },
        { key: 'total_waste', label: 'Total (kg)', align: 'right', render: (r) => r.total_waste.toLocaleString('en-US') },
      ]}
      tableRows={activeRows}
      headerRight={
        <div
          role="group"
          aria-label="Temporal granularity"
          className="inline-flex rounded-full border border-white/12 bg-[#0A0D08]/55 p-0.5 font-tech text-[11px]"
        >
          {['monthly', 'weekday'].map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={temporalView === mode}
              onClick={() => setTemporalView(mode)}
              className={`rounded-full px-3 py-1 capitalize transition-colors ${
                temporalView === mode
                  ? 'bg-[#B4EE2B] font-semibold text-[#070907]'
                  : 'text-[#A2AD9B] hover:text-[#F5F7F2]'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      }
      footer={
        activeRows.length === 1
          ? 'Only 1 period logged so far — add logs across more dates to compare trends.'
          : 'Cyclical sin/cos encoding in the SVR model preserves weekly and monthly periodicity.'
      }
    >
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={activeRows} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
            <defs>
              <linearGradient id="analysisTemporalFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#B4EE2B" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#B4EE2B" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
            <XAxis
              dataKey={temporalView === 'monthly' ? 'label' : 'weekday'}
              minTickGap={12}
              tick={{ fill: '#A2AD9B', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
              axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: '#A2AD9B', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
              axisLine={false}
              tickLine={false}
              width={38}
            />
            <Tooltip
              content={<ChartTooltip />}
              cursor={{ stroke: 'rgba(180, 238, 43, 0.35)', strokeWidth: 1, strokeDasharray: '3 3' }}
            />
            <Area
              type="monotone"
              dataKey="avg_waste"
              name="Mean Waste"
              stroke="#B4EE2B"
              strokeWidth={2.2}
              fill="url(#analysisTemporalFill)"
              dot={{ r: activeRows.length <= 2 ? 5 : 3, fill: '#B4EE2B' }}
              activeDot={{ r: 5, fill: '#C8F75E', stroke: '#070907', strokeWidth: 2 }}
              isAnimationActive={!prefersReduced}
              animationDuration={650}
              animationEasing="ease-out"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
});

const SensitivityChartCard = memo(function SensitivityChartCard({
  byTempBand,
  byShelfLife,
  loading,
  errorMsg,
  prefersReduced,
}) {
  const [factorView, setFactorView] = useState('temp');
  const factorRows = factorView === 'temp' ? byTempBand : byShelfLife;
  const totalBandRecords = useMemo(
    () => factorRows.reduce((s, r) => s + (Number(r.records) || 0), 0),
    [factorRows]
  );
  const topFactorSlice = useMemo(
    () =>
      factorRows
        .filter((row) => Number(row.records) > 0)
        .reduce((best, row) => (!best || row.avg_waste > best.avg_waste ? row : best), null),
    [factorRows]
  );

  return (
    <ChartCard
      title="Storage & Perishability Sensitivity"
      subtitle={
        topFactorSlice
          ? `Highest mean waste band: ${topFactorSlice.band} (${topFactorSlice.avg_waste} kg/record, n = ${topFactorSlice.records.toLocaleString('en-US')})`
          : 'Mean waste across storage temperature and shelf-life bands'
      }
      unit="Mean kg"
      sampleCount={totalBandRecords}
      loading={loading}
      error={errorMsg}
      isEmpty={totalBandRecords === 0}
      emptyTitle={
        factorView === 'temp'
          ? 'No storage temperature bands logged yet'
          : 'No shelf-life bands logged yet'
      }
      emptyDescription="Record batches with temperature and shelf-life fields to inspect sensitivity."
      tableCaption="Mean waste by storage temperature or shelf life band"
      tableColumns={[
        { key: 'band', label: factorView === 'temp' ? 'Temperature Band' : 'Shelf-Life Band' },
        { key: 'records', label: 'n', align: 'right', render: (r) => r.records.toLocaleString('en-US') },
        { key: 'avg_waste', label: 'Mean (kg)', align: 'right', render: (r) => r.avg_waste.toFixed(2) },
        { key: 'total_waste', label: 'Total (kg)', align: 'right', render: (r) => r.total_waste.toLocaleString('en-US') },
      ]}
      tableRows={factorRows}
      headerRight={
        <div
          role="group"
          aria-label="Sensitivity factor"
          className="inline-flex rounded-full border border-white/12 bg-[#0A0D08]/55 p-0.5 font-tech text-[11px]"
        >
          {[
            { key: 'temp', label: 'Temperature' },
            { key: 'shelf', label: 'Shelf Life' },
          ].map((opt) => (
            <button
              key={opt.key}
              type="button"
              aria-pressed={factorView === opt.key}
              onClick={() => setFactorView(opt.key)}
              className={`rounded-full px-3 py-1 transition-colors ${
                factorView === opt.key
                  ? 'bg-[#B4EE2B] font-semibold text-[#070907]'
                  : 'text-[#A2AD9B] hover:text-[#F5F7F2]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      }
      footer="Short shelf-life batches (1–2 days) and warm storage (>10°C) show the sharpest average loss."
    >
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={factorRows} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
            <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
            <XAxis
              dataKey="band"
              tick={{ fill: '#A2AD9B', fontSize: 10.5, fontFamily: 'IBM Plex Mono' }}
              axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: '#A2AD9B', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
              axisLine={false}
              tickLine={false}
              width={38}
            />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }} />
            <Bar
              dataKey="avg_waste"
              name="Mean Waste"
              radius={[4, 4, 0, 0]}
              barSize={32}
              isAnimationActive={!prefersReduced}
              animationDuration={620}
              animationEasing="ease-out"
            >
              {factorRows.map((entry) => (
                <Cell
                  key={entry.band}
                  fill={topFactorSlice?.band === entry.band ? '#B4EE2B' : '#505E43'}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
});

const EnvironmentChartCard = memo(function EnvironmentChartCard({
  byWeather,
  byPromotion,
  promoDeltaPct,
  loading,
  errorMsg,
  prefersReduced,
}) {
  return (
    <ChartCard
      title="Environmental & Promotion Breakdown"
      subtitle="Mean waste (kg) across recorded weather conditions and active promotion status"
      unit="Mean kg"
      sampleCount={byWeather.reduce((s, w) => s + w.records, 0)}
      loading={loading}
      error={errorMsg}
      isEmpty={byWeather.length === 0 && byPromotion.length === 0}
      tableCaption="Mean waste by weather and promotion status"
      tableColumns={[
        { key: 'weather', label: 'Weather' },
        { key: 'records', label: 'n', align: 'right', render: (r) => r.records.toLocaleString('en-US') },
        { key: 'avg_waste', label: 'Mean (kg)', align: 'right', render: (r) => r.avg_waste.toFixed(2) },
        { key: 'total_waste', label: 'Total (kg)', align: 'right', render: (r) => r.total_waste.toLocaleString('en-US') },
      ]}
      tableRows={byWeather}
      headerRight={
        promoDeltaPct !== null && (
          <StatusPill status="limeOutline">
            Promo {promoDeltaPct > 0 ? `-${promoDeltaPct}%` : `+${Math.abs(promoDeltaPct)}%`} mean waste
          </StatusPill>
        )
      }
    >
      {byWeather.length === 0 ? (
        <div className="verdant-sub-surface flex h-32 items-center justify-center px-4 text-center font-tech text-xs text-[#8E9886]">
          No weather conditions recorded in this slice yet.
        </div>
      ) : (
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={byWeather}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 6, bottom: 4 }}
            >
              <CartesianGrid stroke="rgba(255,255,255,0.06)" horizontal={false} />
              <XAxis
                type="number"
                tick={{ fill: '#A2AD9B', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="weather"
                width={70}
                tick={{ fill: '#E4E9DF', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }} />
              <Bar
                dataKey="avg_waste"
                name="Mean Waste"
                radius={[0, 4, 4, 0]}
                barSize={16}
                isAnimationActive={!prefersReduced}
                animationDuration={620}
                animationEasing="ease-out"
              >
                {byWeather.map((entry, idx) => (
                  <Cell key={entry.weather} fill={idx === 0 ? '#B4EE2B' : '#505E43'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-3 border-t border-white/[0.08] pt-4 sm:grid-cols-2">
        {['No', 'Yes'].map((status) => {
          const p = byPromotion.find((item) => item.promotion === status);
          const isYes = status === 'Yes';
          if (!p) {
            return (
              <div
                key={status}
                className="rounded-xl border border-dashed border-white/10 bg-[#0A0D08]/30 p-3.5"
              >
                <div className="flex items-center justify-between font-tech text-[11px] uppercase text-[#8E9886]">
                  <span>Promotion: {status}</span>
                  <span>n = 0</span>
                </div>
                <div className="mt-1 font-tech text-xs text-[#8E9886]">No logs yet</div>
              </div>
            );
          }
          return (
            <div
              key={status}
              className={`rounded-xl border p-3.5 ${
                isYes ? 'border-[#B4EE2B]/30 bg-[#B4EE2B]/[0.08]' : 'border-white/[0.08] bg-[#0A0D08]/45'
              }`}
            >
              <div className="flex items-center justify-between font-tech text-[11px] uppercase text-[#A2AD9B]">
                <span>Promotion: {p.promotion}</span>
                <span>n = {p.records.toLocaleString('en-US')}</span>
              </div>
              <div className="mt-1 font-sans text-xl font-semibold tabular-nums text-[#F5F7F2]">
                {p.avg_waste.toFixed(2)} <span className="font-tech text-xs text-[#A2AD9B]">kg avg</span>
              </div>
            </div>
          );
        })}
      </div>
    </ChartCard>
  );
});

const SegmentComparisonSection = memo(function SegmentComparisonSection({ analytics, metadata }) {
  const [compareDim, setCompareDim] = useState('business');
  const [compareA, setCompareA] = useState('Restaurant');
  const [compareB, setCompareB] = useState('Supermarket');

  const periodOptions = useMemo(() => {
    const months = analytics.monthly_trend || [];
    const hasH1 = months.some((m) => Number(String(m.month || '').slice(5)) <= 6);
    const hasH2 = months.some((m) => Number(String(m.month || '').slice(5)) >= 7);
    const opts = [];
    if (hasH1) opts.push({ value: 'H1', label: 'H1 (Jan–Jun)' });
    if (hasH2) opts.push({ value: 'H2', label: 'H2 (Jul–Dec)' });
    months.forEach((m) => {
      opts.push({ value: m.month, label: m.label });
    });
    return opts.length > 0 ? opts : PERIOD_OPTIONS;
  }, [analytics.monthly_trend]);

  const availableValues = useMemo(() => {
    if (compareDim === 'business') {
      return (analytics.by_business || []).map((b) => b.business_type);
    }
    if (compareDim === 'category') {
      return (analytics.by_category || []).map((c) => c.category);
    }
    return periodOptions.map((o) => o.value);
  }, [compareDim, analytics.by_business, analytics.by_category, periodOptions]);

  // Keep targets pointed at segments that actually exist when viewing sparse scopes
  useEffect(() => {
    if (availableValues.length === 0) return;
    if (!availableValues.includes(compareA)) {
      setCompareA(availableValues[0]);
    }
    if (!availableValues.includes(compareB)) {
      setCompareB(availableValues[1] || availableValues[0]);
    }
  }, [availableValues, compareA, compareB]);

  const handleDimChange = (dim) => {
    setCompareDim(dim);
    if (dim === 'business') {
      const vals = (analytics.by_business || []).map((b) => b.business_type);
      setCompareA(vals[0] || 'Restaurant');
      setCompareB(vals[1] || vals[0] || 'Supermarket');
    } else if (dim === 'category') {
      const vals = (analytics.by_category || []).map((c) => c.category);
      setCompareA(vals[0] || 'Prepared Food');
      setCompareB(vals[1] || vals[0] || 'Dairy');
    } else {
      const vals = periodOptions.map((p) => p.value);
      setCompareA(vals[0] || 'H1');
      setCompareB(vals[1] || vals[0] || 'H2');
    }
  };

  const comparisonData = useMemo(() => {
    const summarizePeriod = (periodKey) => {
      const months = analytics.monthly_trend || [];
      let subset = [];
      if (periodKey === 'H1') {
        subset = months.filter((m) => Number(String(m.month || '').slice(5)) <= 6);
      } else if (periodKey === 'H2') {
        subset = months.filter((m) => Number(String(m.month || '').slice(5)) >= 7);
      } else {
        subset = months.filter((m) => m.month === periodKey || m.label === periodKey);
      }
      if (subset.length === 0) return null;
      const records = subset.reduce((s, m) => s + m.records, 0);
      const totalWaste = subset.reduce((s, m) => s + m.total_waste, 0);
      const totalPurchase = subset.reduce((s, m) => s + (m.total_purchase || 0), 0);
      const donations = subset.reduce((s, m) => s + (m.donations || 0), 0);
      return {
        label: periodOptions.find((p) => p.value === periodKey)?.label || periodKey,
        records,
        total_waste: Number(totalWaste.toFixed(1)),
        avg_waste: records > 0 ? Number((totalWaste / records).toFixed(2)) : 0,
        waste_rate_pct: totalPurchase > 0 ? Number(((totalWaste / totalPurchase) * 100).toFixed(2)) : 0,
        donation_rate_pct: records > 0 ? Number(((donations / records) * 100).toFixed(1)) : 0,
      };
    };

    if (compareDim === 'business') {
      const list = analytics.by_business || [];
      const rowA = list.find((b) => b.business_type === compareA);
      const rowB = list.find((b) => b.business_type === compareB);
      return {
        options: (metadata.business_types || []).map((b) => ({ value: b, label: b })),
        a: rowA
          ? {
              label: rowA.business_type,
              records: rowA.records,
              total_waste: rowA.total_waste,
              avg_waste: rowA.avg_waste,
              waste_rate_pct: rowA.waste_rate_pct,
              donation_rate_pct:
                rowA.donation_rate_pct ?? (rowA.records > 0 ? Number(((rowA.donations / rowA.records) * 100).toFixed(1)) : 0),
            }
          : null,
        b: rowB
          ? {
              label: rowB.business_type,
              records: rowB.records,
              total_waste: rowB.total_waste,
              avg_waste: rowB.avg_waste,
              waste_rate_pct: rowB.waste_rate_pct,
              donation_rate_pct:
                rowB.donation_rate_pct ?? (rowB.records > 0 ? Number(((rowB.donations / rowB.records) * 100).toFixed(1)) : 0),
            }
          : null,
      };
    }

    if (compareDim === 'category') {
      const list = analytics.by_category || [];
      const rowA = list.find((c) => c.category === compareA);
      const rowB = list.find((c) => c.category === compareB);
      return {
        options: (metadata.food_categories || []).map((c) => ({ value: c, label: c })),
        a: rowA
          ? {
              label: rowA.category,
              records: rowA.records,
              total_waste: rowA.total_waste,
              avg_waste: rowA.avg_waste,
              waste_rate_pct: rowA.waste_rate_pct,
              donation_rate_pct:
                rowA.donation_rate_pct ?? (rowA.records > 0 ? Number(((rowA.donations / rowA.records) * 100).toFixed(1)) : 0),
            }
          : null,
        b: rowB
          ? {
              label: rowB.category,
              records: rowB.records,
              total_waste: rowB.total_waste,
              avg_waste: rowB.avg_waste,
              waste_rate_pct: rowB.waste_rate_pct,
              donation_rate_pct:
                rowB.donation_rate_pct ?? (rowB.records > 0 ? Number(((rowB.donations / rowB.records) * 100).toFixed(1)) : 0),
            }
          : null,
      };
    }

    return {
      options: periodOptions,
      a: summarizePeriod(compareA),
      b: summarizePeriod(compareB),
    };
  }, [compareDim, compareA, compareB, analytics, metadata, periodOptions]);

  return (
    <SurfaceCard className="verdant-deferred-section p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <div className="inline-flex items-center gap-2">
            <GitCompareArrows className="h-4 w-4 text-[#B4EE2B]" aria-hidden="true" />
            <h2 className="text-base font-semibold tracking-tight text-[#F5F7F2]">Segment Comparison Mode</h2>
          </div>
          <p className="mt-1 text-[13px] text-[#A2AD9B]">
            Compare any two business types, food categories, or calendar time periods within the current filtered slice.
          </p>
        </div>

        <div
          role="group"
          aria-label="Comparison dimension"
          className="inline-flex rounded-full border border-white/12 bg-[#0A0D08]/55 p-0.5 font-tech text-xs"
        >
          {[
            { key: 'business', label: 'Business Type' },
            { key: 'category', label: 'Food Category' },
            { key: 'period', label: 'Time Period' },
          ].map((opt) => (
            <button
              key={opt.key}
              type="button"
              aria-pressed={compareDim === opt.key}
              onClick={() => handleDimChange(opt.key)}
              className={`rounded-full px-3.5 py-1.5 whitespace-nowrap transition-colors ${
                compareDim === opt.key
                  ? 'bg-[#B4EE2B] font-semibold text-[#070907]'
                  : 'text-[#A2AD9B] hover:text-[#F5F7F2]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="compare-a" className="mb-1.5 block font-tech text-[11px] uppercase text-[#A2AD9B]">
            Target A
          </label>
          <select
            id="compare-a"
            value={compareA}
            onChange={(e) => setCompareA(e.target.value)}
            className={SELECT_CLASS}
          >
            {comparisonData.options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="compare-b" className="mb-1.5 block font-tech text-[11px] uppercase text-[#A2AD9B]">
            Target B
          </label>
          <select
            id="compare-b"
            value={compareB}
            onChange={(e) => setCompareB(e.target.value)}
            className={SELECT_CLASS}
          >
            {comparisonData.options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!comparisonData.a || !comparisonData.b ? (
        <EmptyState
          title="Selected comparison targets have no records in this filter slice"
          description="One or both selected comparison targets are excluded by your active filters or have no logged batches yet."
        />
      ) : availableValues.length < 2 ? (
        <EmptyState
          title={`Only 1 ${compareDim === 'business' ? 'business type' : compareDim === 'category' ? 'food category' : 'time period'} recorded so far`}
          description={`Currently logged: ${comparisonData.a.label} (${comparisonData.a.avg_waste.toFixed(2)} kg avg, n = ${comparisonData.a.records.toLocaleString('en-US')}). Add logs for a second ${compareDim === 'business' ? 'business type' : compareDim === 'category' ? 'category' : 'period'} to compare side-by-side.`}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            { item: comparisonData.a, badge: 'Target A', highlight: true },
            { item: comparisonData.b, badge: 'Target B', highlight: false },
          ].map(({ item, badge, highlight }) => (
            <div
              key={badge}
              className={`rounded-xl border p-4 ${
                highlight ? 'border-[#B4EE2B]/30 bg-[#B4EE2B]/[0.08]' : 'border-white/[0.08] bg-[#0A0D08]/45'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-tech text-[11px] uppercase text-[#A2AD9B]">{badge}</span>
                <span className="font-tech text-xs text-[#A2AD9B]">
                  n = {item.records.toLocaleString('en-US')}
                </span>
              </div>
              <div className="mt-1 text-base font-semibold text-[#F5F7F2]">{item.label}</div>
              <div className="mt-3 space-y-1.5 font-tech text-xs">
                <div className="flex justify-between">
                  <span className="text-[#A2AD9B]">Mean Waste</span>
                  <span className="font-semibold tabular-nums text-[#B4EE2B]">{item.avg_waste.toFixed(2)} kg</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#A2AD9B]">Total Waste</span>
                  <span className="tabular-nums text-[#F5F7F2]">{item.total_waste.toLocaleString('en-US')} kg</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#A2AD9B]">Waste-to-Order</span>
                  <span className="tabular-nums text-[#E4E9DF]">{item.waste_rate_pct}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#A2AD9B]">Donation Rate</span>
                  <span className="tabular-nums text-[#E4E9DF]">{item.donation_rate_pct}%</span>
                </div>
              </div>
            </div>
          ))}

          {(() => {
            const diffAvg = comparisonData.a.avg_waste - comparisonData.b.avg_waste;
            const diffPct =
              comparisonData.b.avg_waste > 0
                ? ((diffAvg / comparisonData.b.avg_waste) * 100).toFixed(1)
                : null;
            const diffTotal = comparisonData.a.total_waste - comparisonData.b.total_waste;
            const maxMean = Math.max(comparisonData.a.avg_waste, comparisonData.b.avg_waste, 0.1);
            const pctA = Math.max(6, Math.round((comparisonData.a.avg_waste / maxMean) * 100));
            const pctB = Math.max(6, Math.round((comparisonData.b.avg_waste / maxMean) * 100));
            return (
              <div className="verdant-sub-surface p-4">
                <div className="font-tech text-[11px] uppercase text-[#A2AD9B]">Comparison Delta (A − B)</div>
                <div className="mt-1 text-base font-semibold text-[#F5F7F2]">
                  {comparisonData.a.label} vs {comparisonData.b.label}
                </div>
                <div className="mt-3 space-y-2 font-tech text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#A2AD9B]">Mean / Record Gap</span>
                    <span className="font-semibold tabular-nums text-[#B4EE2B]">
                      {diffAvg >= 0 ? '+' : ''}
                      {diffAvg.toFixed(2)} kg
                      {diffPct !== null ? ` (${diffAvg >= 0 ? '+' : ''}${diffPct}%)` : ' (—)'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A2AD9B]">Total Volume Gap</span>
                    <span className="tabular-nums text-[#F5F7F2]">
                      {diffTotal >= 0 ? '+' : ''}
                      {diffTotal.toFixed(1)} kg
                    </span>
                  </div>
                  <div className="space-y-1.5 border-t border-white/[0.07] pt-2.5 text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="w-6 shrink-0 text-[#B4EE2B]">A</span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                        <div className="h-full rounded-full bg-[#B4EE2B] transition-[width] duration-300" style={{ width: `${pctA}%` }} />
                      </div>
                      <span className="w-14 text-right tabular-nums text-[#E4E9DF]">{comparisonData.a.avg_waste.toFixed(2)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-6 shrink-0 text-[#A2AD9B]">B</span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                        <div className="h-full rounded-full bg-[#8E9886] transition-[width] duration-300" style={{ width: `${pctB}%` }} />
                      </div>
                      <span className="w-14 text-right tabular-nums text-[#A2AD9B]">{comparisonData.b.avg_waste.toFixed(2)}</span>
                    </div>
                  </div>
                  <p className="pt-0.5 text-[11.5px] leading-snug text-[#A2AD9B]">
                    Positive values mean {comparisonData.a.label} is higher than {comparisonData.b.label}.
                  </p>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </SurfaceCard>
  );
});

const FILTER_LABELS = {
  business_type: 'Business',
  food_category: 'Category',
  weather: 'Weather',
  promotion: 'Promotion',
  waste_level: 'Waste Tier',
};

const PERIOD_OPTIONS = [
  { value: 'H1', label: 'H1 (Jan–Jun)' },
  { value: 'H2', label: 'H2 (Jul–Dec)' },
  { value: 'Jan', label: 'Jan 2025' },
  { value: 'Feb', label: 'Feb 2025' },
  { value: 'Mar', label: 'Mar 2025' },
  { value: 'Apr', label: 'Apr 2025' },
  { value: 'May', label: 'May 2025' },
  { value: 'Jun', label: 'Jun 2025' },
  { value: 'Jul', label: 'Jul 2025' },
  { value: 'Aug', label: 'Aug 2025' },
  { value: 'Sep', label: 'Sep 2025' },
  { value: 'Oct', label: 'Oct 2025' },
  { value: 'Nov', label: 'Nov 2025' },
  { value: 'Dec', label: 'Dec 2025' },
];

export function AnalysisPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const prefersReduced = useReducedMotion();
  const { metadata, dashboardData, dashboardDataScope, changeDashboardDataScope } = useDataState();
  const { apiStatus, loadingDashboard } = useStatusState();
  const { authStatus, businesses, activeBusiness, businessScopeFilter } = useAuthState();

  const isLiveOnly = authStatus === 'authenticated' && dashboardDataScope === 'live';
  const isScopeSynced =
    authStatus !== 'authenticated' ||
    !dashboardData?.business_scope?.data_scope ||
    dashboardData.business_scope.data_scope === dashboardDataScope;
  const activeScopeLabel =
    businessScopeFilter === 'all'
      ? `all ${businesses.length} authorized businesses`
      : activeBusiness?.name || 'your business';

  const filters = useMemo(
    () => ({
      business_type: searchParams.get('business_type') || 'All',
      food_category: searchParams.get('food_category') || 'All',
      weather: searchParams.get('weather') || 'All',
      promotion: searchParams.get('promotion') || 'All',
      waste_level: searchParams.get('waste_level') || 'All',
    }),
    [searchParams]
  );

  const [analytics, setAnalytics] = useState(() => dashboardData);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(null);

  const activeEntries = useMemo(() => Object.entries(filters).filter(([, v]) => v !== 'All'), [filters]);
  const hasActiveFilter = activeEntries.length > 0;

  const updateFilter = (key, value) => {
    const next = { ...filters, [key]: value };
    const nextSp = new URLSearchParams();
    Object.entries(next).forEach(([k, v]) => {
      if (v && v !== 'All') nextSp.set(k, v);
    });
    setSearchParams(nextSp, { replace: true });
  };

  const resetAllFilters = () => {
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  useEffect(() => {
    if (hasActiveFilter) return;
    setErrorMsg('');
    setAnalytics(dashboardData);
    setLoading(false);
  }, [hasActiveFilter, dashboardData]);

  useEffect(() => {
    if (!hasActiveFilter) return;
    let cancelled = false;

    async function loadSlice() {
      setErrorMsg('');
      setLoading(true);
      try {
        if (apiStatus === 'online') {
          const res = await api.getAnalytics(
            filters,
            authStatus === 'authenticated'
              ? { business_id: businessScopeFilter, scope: dashboardDataScope }
              : {}
          );
          if (!res.category_reasons && !isLiveOnly) {
            const offlineFill = await computeOfflineAnalytics(filters);
            res.category_reasons = offlineFill.category_reasons;
          }
          if (!cancelled) setAnalytics(res);
        } else if (!isLiveOnly) {
          const res = await computeOfflineAnalytics(filters);
          if (!cancelled) setAnalytics(res);
        } else if (!cancelled) {
          setErrorMsg('Live business analytics require an online connection.');
        }
      } catch (err) {
        if (isLiveOnly) {
          if (!cancelled) setErrorMsg(err.message || 'Unable to compute live business analytics.');
          return;
        }
        // Fallback to local 8,000-row client aggregator if API fails mid-session
        try {
          const res = await computeOfflineAnalytics(filters);
          if (!cancelled) setAnalytics(res);
        } catch {
          if (!cancelled) setErrorMsg(err.message || 'Unable to compute analytics slice.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadSlice();
    return () => {
      cancelled = true;
    };
  }, [filters, hasActiveFilter, apiStatus, authStatus, businessScopeFilter, dashboardDataScope, isLiveOnly]);

  // Keep selected drill-down category synchronized when available categories change
  useEffect(() => {
    const list = analytics.by_category || [];
    if (list.length === 0) {
      setSelectedCategory(null);
      return;
    }
    if (filters.food_category !== 'All') {
      const match = list.find((c) => c.category === filters.food_category);
      if (match) {
        setSelectedCategory(match.category);
        return;
      }
    }
    if (!selectedCategory || !list.some((c) => c.category === selectedCategory)) {
      setSelectedCategory(list[0].category);
    }
  }, [analytics.by_category, filters.food_category, selectedCategory]);

  const isSyncing = loading || (authStatus === 'authenticated' && (loadingDashboard || !isScopeSynced));
  const kpis = analytics.kpis || dashboardData.kpis;
  const totalBaselineRecords =
    isLiveOnly && !isScopeSynced ? 0 : (dashboardData.kpis?.total_records ?? (isLiveOnly ? 0 : 8000));
  const coveragePct = totalBaselineRecords > 0 ? Number(((kpis.total_records / totalBaselineRecords) * 100).toFixed(1)) : 0;

  const topCatSlice = useMemo(
    () => (analytics.by_category || []).reduce((best, row) => (!best || row.avg_waste > best.avg_waste ? row : best), null),
    [analytics.by_category]
  );

  const promoNo = (analytics.by_promotion || []).find((p) => p.promotion === 'No');
  const promoYes = (analytics.by_promotion || []).find((p) => p.promotion === 'Yes');
  const promoDeltaPct =
    promoNo && promoYes && promoNo.avg_waste > 0
      ? Number((((promoNo.avg_waste - promoYes.avg_waste) / promoNo.avg_waste) * 100).toFixed(1))
      : null;

  const drilldownCat = useMemo(
    () => (analytics.by_category || []).find((c) => c.category === selectedCategory) || null,
    [analytics.by_category, selectedCategory]
  );
  const drilldownReasons = useMemo(() => {
    if (!drilldownCat) return [];
    const map = analytics.category_reasons || {};
    return map[drilldownCat.category] || [];
  }, [analytics.category_reasons, drilldownCat]);

  const automatedInsights = useMemo(
    () => computeAnalysisInsights(analytics, totalBaselineRecords),
    [analytics, totalBaselineRecords]
  );

  const predictHandoffQuery = buildSearchString({
    source: 'analysis',
    business_type: filters.business_type !== 'All' ? filters.business_type : undefined,
    food_category:
      filters.food_category !== 'All'
        ? filters.food_category
        : drilldownCat?.category || undefined,
    weather: filters.weather !== 'All' ? filters.weather : undefined,
    promotion: filters.promotion !== 'All' ? filters.promotion : undefined,
  });

  const isEmptySlice = kpis.total_records === 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <OfflineBanner
        contextLabel="Filtering locally across all 8,000 historical snapshot records"
        liveOnlyNote="Exploratory filtering and comparisons work offline; live logs and forecasts require an online connection."
      />

      <PageHeader
        eyebrow="Exploratory Workspace"
        title="Waste"
        accent="Analysis"
        description={
          isLiveOnly
            ? isScopeSynced
              ? `Slice ${totalBaselineRecords.toLocaleString('en-US')} live ${totalBaselineRecords === 1 ? 'log' : 'logs'} for ${activeScopeLabel}, compare segments side-by-side, inspect category root causes, and send scenarios to the Predictor.`
              : `Loading live logs for ${activeScopeLabel}...`
            : `Slice the ${totalBaselineRecords.toLocaleString('en-US')}-record dataset, compare segments side-by-side, inspect category root causes, and send scenarios to the Predictor.`
        }
        rightSlot={
          <div className="flex flex-wrap items-center gap-2.5 lg:justify-end">
            <span className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-white/12 bg-[#12160f] px-3 py-1.5 font-tech text-xs whitespace-nowrap text-[#E4E9DF]">
              <span
                className={`h-2 w-2 rounded-full ${
                  isSyncing ? 'animate-pulse bg-[#EAB308]' : 'verdant-live-dot bg-[#B4EE2B] text-[#B4EE2B]'
                }`}
                aria-hidden="true"
              />
              <span>
                {isSyncing
                  ? 'Updating slice...'
                  : `${kpis.total_records.toLocaleString('en-US')} / ${totalBaselineRecords.toLocaleString('en-US')} records (${coveragePct}%)`}
              </span>
            </span>
            <Link
              to={`/predict${predictHandoffQuery}`}
              className="verdant-cta-glow inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#B4EE2B] px-4 py-1.5 text-xs font-semibold whitespace-nowrap text-[#070907] hover:bg-[#C8F75E]"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Model in Predictor</span>
            </Link>
          </div>
        }
      />

      {/* Filter Console */}
      <SurfaceCard variant="elevated" className="mb-8 p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-tech text-xs uppercase tracking-[0.12em] text-[#E4E9DF]">Slice Filters</span>
            {activeEntries.length > 0 && (
              <StatusPill status="limeOutline">{activeEntries.length} active</StatusPill>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {authStatus === 'authenticated' && (
              <DatasetScopeToggle
                ariaLabel="Analysis dataset scope"
                onError={setErrorMsg}
              />
            )}
            <div className="flex items-center gap-2.5 font-tech text-xs text-[#A2AD9B]">
              <span>Dataset coverage</span>
              <div className="h-2 w-28 overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-[#B4EE2B] transition-[width] duration-300"
                  style={{ width: `${Math.max(2, coveragePct)}%` }}
                />
              </div>
              <span className="tabular-nums text-[#E4E9DF]">{coveragePct}%</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 lg:items-end">
          <div>
            <label htmlFor="filter-business" className="mb-1.5 block font-tech text-[11px] uppercase text-[#A2AD9B]">
              Business Type
            </label>
            <select
              id="filter-business"
              value={filters.business_type}
              onChange={(e) => updateFilter('business_type', e.target.value)}
              className={`${SELECT_CLASS} ${filters.business_type !== 'All' ? 'border-[#B4EE2B]/60' : ''}`}
            >
              <option value="All">All Businesses</option>
              {metadata.business_types.map((bt) => (
                <option key={bt} value={bt}>
                  {bt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-category" className="mb-1.5 block font-tech text-[11px] uppercase text-[#A2AD9B]">
              Food Category
            </label>
            <select
              id="filter-category"
              value={filters.food_category}
              onChange={(e) => updateFilter('food_category', e.target.value)}
              className={`${SELECT_CLASS} ${filters.food_category !== 'All' ? 'border-[#B4EE2B]/60' : ''}`}
            >
              <option value="All">All Categories</option>
              {metadata.food_categories.map((fc) => (
                <option key={fc} value={fc}>
                  {fc}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-weather" className="mb-1.5 block font-tech text-[11px] uppercase text-[#A2AD9B]">
              Weather
            </label>
            <select
              id="filter-weather"
              value={filters.weather}
              onChange={(e) => updateFilter('weather', e.target.value)}
              className={`${SELECT_CLASS} ${filters.weather !== 'All' ? 'border-[#B4EE2B]/60' : ''}`}
            >
              <option value="All">All Weather</option>
              {metadata.weather_options.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-promo" className="mb-1.5 block font-tech text-[11px] uppercase text-[#A2AD9B]">
              Promotion
            </label>
            <select
              id="filter-promo"
              value={filters.promotion}
              onChange={(e) => updateFilter('promotion', e.target.value)}
              className={`${SELECT_CLASS} ${filters.promotion !== 'All' ? 'border-[#B4EE2B]/60' : ''}`}
            >
              <option value="All">All</option>
              <option value="Yes">Promotion: Yes</option>
              <option value="No">Promotion: No</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-level" className="mb-1.5 block font-tech text-[11px] uppercase text-[#A2AD9B]">
              Waste Tier
            </label>
            <select
              id="filter-level"
              value={filters.waste_level}
              onChange={(e) => updateFilter('waste_level', e.target.value)}
              className={`${SELECT_CLASS} ${filters.waste_level !== 'All' ? 'border-[#B4EE2B]/60' : ''}`}
            >
              <option value="All">All Tiers</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={resetAllFilters}
              disabled={!hasActiveFilter}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 font-tech text-xs whitespace-nowrap text-[#B4EE2B] transition hover:border-[#B4EE2B]/50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Clear filters</span>
            </button>
          </div>
        </div>

        {hasActiveFilter && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.08] pt-3">
            <span className="font-tech text-[11px] uppercase tracking-wider text-[#A2AD9B]">Active chips:</span>
            {activeEntries.map(([key, val]) => (
              <button
                key={key}
                type="button"
                onClick={() => updateFilter(key, 'All')}
                aria-label={`Remove ${FILTER_LABELS[key]} filter ${val}`}
                className="inline-flex min-h-[30px] items-center gap-1.5 rounded-full border border-[#B4EE2B]/40 bg-[#B4EE2B]/12 px-3 py-1 font-tech text-xs text-[#B4EE2B] transition hover:bg-[#B4EE2B]/20"
              >
                <span>
                  {FILTER_LABELS[key]}: {val}
                </span>
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </SurfaceCard>

      {/* Filtered Summary Strip */}
      <section aria-label="Filtered dataset summary" className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Filtered Waste Volume"
          value={kpis.total_records > 0 ? <CountUpMetric value={kpis.total_waste_kg} decimals={0} duration={700} /> : '—'}
          unit={kpis.total_records > 0 ? 'kg' : undefined}
          scope={
            kpis.total_records > 0
              ? `Across ${kpis.total_records.toLocaleString('en-US')} matching records`
              : 'No matching records yet'
          }
        />
        <KpiCard
          label="Mean Waste / Entry"
          value={kpis.total_records > 0 ? <CountUpMetric value={kpis.avg_waste_kg} decimals={2} duration={650} /> : '—'}
          unit={kpis.total_records > 0 ? 'kg' : undefined}
          scope={
            kpis.total_records > 0
              ? `Mean shelf life: ${kpis.avg_shelf_life_days} days`
              : 'Log batches to compute averages'
          }
        />
        <KpiCard
          label="Waste-to-Order Rate"
          value={kpis.total_records > 0 ? <CountUpMetric value={kpis.waste_rate_pct} decimals={2} suffix="%" duration={650} /> : '—'}
          scope={
            kpis.total_records > 0
              ? `${kpis.total_waste_kg.toLocaleString('en-US')} kg of ${kpis.total_purchase_kg.toLocaleString('en-US')} kg`
              : 'Requires procurement quantities'
          }
        />
        <KpiCard
          accent
          label="Donation Frequency"
          value={kpis.total_records > 0 ? <CountUpMetric value={kpis.donation_rate_pct} decimals={2} suffix="%" duration={650} /> : '—'}
          scope={
            kpis.total_records > 0
              ? `${kpis.donations_recorded.toLocaleString('en-US')} of ${kpis.total_records.toLocaleString('en-US')} records donated`
              : 'No donation records in scope'
          }
        />
      </section>

      {errorMsg && isEmptySlice && (
        <div
          role="alert"
          className="mb-6 rounded-xl border border-[#E86F51]/40 bg-[#E86F51]/10 px-4 py-3 text-xs text-[#F6BEB0]"
        >
          {errorMsg}
        </div>
      )}

      {isEmptySlice && !isSyncing ? (
        <SurfaceCard className="mb-8 p-6">
          {isLiveOnly && totalBaselineRecords === 0 ? (
            <EmptyState
              title="No live inventory logs yet"
              description={`No live batches have been logged for ${activeScopeLabel} yet. Switch back to With 2025 Baseline to explore the historical dataset, or log your first batch from the Dashboard.`}
              action={
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => changeDashboardDataScope('combined').catch(() => {})}
                    className="rounded-full bg-[#B4EE2B] px-4 py-2 text-xs font-semibold text-[#070907] hover:bg-[#C8F75E]"
                  >
                    Switch to With 2025 Baseline
                  </button>
                  <Link
                    to="/dashboard"
                    className="rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 font-tech text-xs text-[#E4E9DF] transition-colors hover:border-[#B4EE2B]/50 hover:text-[#B4EE2B]"
                  >
                    Open Dashboard
                  </Link>
                </div>
              }
            />
          ) : (
            <EmptyState
              title="No records match the current filter combination"
              description={`None of the ${totalBaselineRecords.toLocaleString('en-US')} active inventory entries satisfy all selected criteria simultaneously.`}
              action={
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="rounded-full bg-[#B4EE2B] px-4 py-2 text-xs font-semibold text-[#070907] hover:bg-[#C8F75E]"
                >
                  Clear all filters
                </button>
              }
            />
          )}
        </SurfaceCard>
      ) : (
        <>
          {/* Evidence-Based Insights Computed from Filtered Data */}
          {automatedInsights.length > 0 && (
            <SurfaceCard variant="elevated" className="mb-8 p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold tracking-tight text-[#F5F7F2]">
                  Computed Slice Findings
                </h2>
                <span className="font-tech text-[11px] text-[#A2AD9B]">
                  Derived from {kpis.total_records.toLocaleString('en-US')} active records
                </span>
              </div>
              <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {automatedInsights.map((line, i) => (
                  <li
                    key={i}
                    className="verdant-sub-surface px-3.5 py-2.5 text-[13px] leading-relaxed text-[#D5DCCF]"
                  >
                    {line}
                  </li>
                ))}
              </ul>
            </SurfaceCard>
          )}

          {/* 2x2 Charts Grid */}
          <div className={`mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2 ${isSyncing ? 'opacity-70' : 'opacity-100'}`}>
            <CategoryAverageChartCard
              byCategory={analytics.by_category || []}
              totalRecords={kpis.total_records}
              loading={loading}
              errorMsg={errorMsg}
              topCatSlice={topCatSlice}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              prefersReduced={prefersReduced}
            />

            <TemporalTrendChartCard
              monthlyTrend={analytics.monthly_trend || []}
              byWeekday={analytics.by_weekday || []}
              totalRecords={kpis.total_records}
              loading={loading}
              errorMsg={errorMsg}
              prefersReduced={prefersReduced}
            />

            <SensitivityChartCard
              byTempBand={analytics.by_temp_band || []}
              byShelfLife={analytics.by_shelf_life || []}
              loading={loading}
              errorMsg={errorMsg}
              prefersReduced={prefersReduced}
            />

            <EnvironmentChartCard
              byWeather={analytics.by_weather || []}
              byPromotion={analytics.by_promotion || []}
              promoDeltaPct={promoDeltaPct}
              loading={loading}
              errorMsg={errorMsg}
              prefersReduced={prefersReduced}
            />
          </div>

          {/* Interactive Category Drill-Down Panel */}
          {drilldownCat && (
            <SurfaceCard variant="accent" className="verdant-deferred-section relative mb-8 overflow-hidden p-6" aria-live="polite">
              {!prefersReduced && (
                <div
                  className="verdant-hairline-glide pointer-events-none absolute top-0 left-0 h-px w-44 bg-gradient-to-r from-transparent via-[#B4EE2B]/75 to-transparent"
                  aria-hidden="true"
                />
              )}
              <AnimatePresence mode="wait">
                <motion.div
                  key={drilldownCat.category}
                  initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
                    <div>
                      <div className="inline-flex items-center gap-2 font-tech text-[11px] uppercase tracking-wider text-[#B4EE2B]">
                        <span className="verdant-live-dot h-1.5 w-1.5 bg-[#B4EE2B] text-[#B4EE2B]" aria-hidden="true" />
                        <span>Category Drill-Down · Selected From Chart</span>
                      </div>
                      <h2 className="mt-1 font-editorial text-3xl text-[#F5F7F2]">{drilldownCat.category}</h2>
                      <p className="mt-1 text-[13px] text-[#A9B3A1]">
                        Contextual breakdown across {drilldownCat.records.toLocaleString('en-US')} matching records in the
                        active slice.
                      </p>
                    </div>

                    <Link
                      to={`/predict${buildSearchString({
                        source: 'analysis',
                        business_type: filters.business_type !== 'All' ? filters.business_type : undefined,
                        food_category: drilldownCat.category,
                        weather: filters.weather !== 'All' ? filters.weather : undefined,
                        promotion: filters.promotion !== 'All' ? filters.promotion : undefined,
                      })}`}
                      className="verdant-cta-glow inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#B4EE2B] px-5 py-2 text-xs font-semibold text-[#070907] hover:bg-[#C8F75E]"
                    >
                      <span>Model {drilldownCat.category} in Predictor</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <div className="verdant-sub-surface p-3.5">
                      <div className="font-tech text-[11px] uppercase text-[#A2AD9B]">Total Waste</div>
                      <div className="mt-1 font-sans text-2xl font-semibold tabular-nums text-[#F5F7F2]">
                        <CountUpMetric value={drilldownCat.total_waste} decimals={0} duration={500} />{' '}
                        <span className="font-tech text-xs text-[#B4EE2B]">kg</span>
                      </div>
                    </div>
                    <div className="verdant-sub-surface p-3.5">
                      <div className="font-tech text-[11px] uppercase text-[#A2AD9B]">Average Waste</div>
                      <div className="mt-1 font-sans text-2xl font-semibold tabular-nums text-[#F5F7F2]">
                        <CountUpMetric value={drilldownCat.avg_waste} decimals={2} duration={500} />{' '}
                        <span className="font-tech text-xs text-[#A2AD9B]">kg</span>
                      </div>
                    </div>
                    <div className="verdant-sub-surface p-3.5">
                      <div className="font-tech text-[11px] uppercase text-[#A2AD9B]">Record Count</div>
                      <div className="mt-1 font-sans text-2xl font-semibold tabular-nums text-[#F5F7F2]">
                        <CountUpMetric value={drilldownCat.records} decimals={0} duration={500} />
                      </div>
                    </div>
                    <div className="verdant-sub-surface p-3.5">
                      <div className="font-tech text-[11px] uppercase text-[#A2AD9B]">Donation Frequency</div>
                      <div className="mt-1 font-sans text-2xl font-semibold tabular-nums text-[#B4EE2B]">
                        {drilldownCat.donation_rate_pct ??
                          (drilldownCat.records > 0
                            ? ((drilldownCat.donations / drilldownCat.records) * 100).toFixed(1)
                            : '0.0')}
                        %
                      </div>
                      <div className="mt-0.5 font-tech text-[11px] text-[#A2AD9B]">
                        {drilldownCat.donations} of {drilldownCat.records} donated
                      </div>
                    </div>
                  </div>

                  {drilldownReasons.length > 0 && (
                    <div className="mt-5 border-t border-white/[0.08] pt-4">
                      <h3 className="font-tech text-xs uppercase tracking-wider text-[#E4E9DF]">
                        Waste Reason Distribution for {drilldownCat.category}
                      </h3>
                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(160px,1fr))]">
                        {drilldownReasons.map((r) => (
                          <div key={r.reason} className="verdant-sub-surface p-3">
                            <div className="font-tech text-xs font-medium text-[#F5F7F2]">{r.reason}</div>
                            <div className="mt-1 font-tech text-xs tabular-nums text-[#B4EE2B]">
                              {r.total_waste.toLocaleString('en-US')} kg ({r.share_of_waste_pct}%)
                            </div>
                            <div className="mt-0.5 font-tech text-[11px] text-[#A2AD9B]">
                              n = {r.count.toLocaleString('en-US')} logs
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </SurfaceCard>
          )}

          {/* Lightweight Side-by-Side Comparison Mode */}
          <SegmentComparisonSection analytics={analytics} metadata={metadata} />
        </>
      )}
    </div>
  );
}
