import { lazy, memo, Suspense, useCallback, useDeferredValue, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useReducedMotion } from 'motion/react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  HeartHandshake,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuthState, useDataState, useStatusState } from '../context/AppContext';
import { OfflineBanner } from '../components/OfflineBanner';
import { DatasetScopeToggle } from '../components/DatasetScopeToggle';
import { PageHeader } from '../components/PageHeader';
import { StatusPill } from '../components/StatusPill';
import { ChartTooltip } from '../components/ChartTooltip';
import { SurfaceCard } from '../components/shared/SurfaceCard';
import { KpiCard } from '../components/shared/KpiCard';
import { ChartCard } from '../components/shared/ChartCard';
import { EmptyState } from '../components/shared/StateBlocks';
import { AnimatedProgressBar, CountUpMetric } from '../components/motion/MotionPrimitives';
import { buildSearchString, computeOperationalPriorities, exportRowsToCsv } from '../lib/workflow';

const loadInventoryLogModal = () => import('../components/dashboard/InventoryLogModal');
const InventoryLogModal = lazy(() =>
  loadInventoryLogModal().then((m) => ({ default: m.InventoryLogModal }))
);

const PAGE_SIZE = 10;

const SELECT_CLASS =
  'verdant-select min-h-[38px] rounded-lg border border-white/14 bg-[#0D100B] px-3 py-1.5 font-tech text-xs text-[#F5F7F2] transition-colors hover:border-white/28 focus:border-[#B4EE2B] focus:outline-none focus:ring-2 focus:ring-[#B4EE2B]/20';

function wasteTone(level) {
  if (level === 'High') return 'coral';
  if (level === 'Medium') return 'amber';
  return 'neutral';
}

function handoverStatusTone(status) {
  if (status === 'dispatched') return 'lime';
  if (status === 'verified') return 'limeOutline';
  if (status === 'in_review') return 'amber';
  return 'neutral';
}

function handoverStatusLabel(status) {
  if (status === 'dispatched') return 'Dispatched';
  if (status === 'verified') return 'Verified';
  if (status === 'in_review') return 'In Review';
  return 'Pending';
}

const MonthlyTrendChartCard = memo(function MonthlyTrendChartCard({
  monthlyTrend,
  trendMetric,
  onTrendMetricChange,
  totalRecords,
  loadingDashboard,
  prefersReduced,
}) {
  const peakMonth = useMemo(
    () =>
      monthlyTrend.reduce(
        (best, item) => (!best || item[trendMetric] > best[trendMetric] ? item : best),
        null
      ),
    [monthlyTrend, trendMetric]
  );

  const meanTrendValue = useMemo(() => {
    if (!monthlyTrend.length) return 0;
    const avg = monthlyTrend.reduce((acc, m) => acc + (Number(m[trendMetric]) || 0), 0) / monthlyTrend.length;
    return Number(avg.toFixed(trendMetric === 'total_waste' ? 0 : 2));
  }, [monthlyTrend, trendMetric]);

  return (
    <ChartCard
      title="Monthly Food Waste Trend"
      subtitle={
        trendMetric === 'total_waste'
          ? 'Sum of recorded waste (kg) per month with period mean reference line'
          : 'Mean waste per inventory record (kg) across active calendar months'
      }
      unit={trendMetric === 'total_waste' ? 'Total kg' : 'Mean kg/record'}
      sampleCount={totalRecords}
      loading={loadingDashboard && monthlyTrend.length === 0}
      isEmpty={monthlyTrend.length === 0}
      emptyTitle="No monthly waste trend yet"
      emptyDescription="Log inventory batches to chart monthly waste totals and averages."
      tableCaption="Monthly food waste totals, averages, and record counts"
      tableColumns={[
        { key: 'label', label: 'Month' },
        { key: 'records', label: 'Records', align: 'right', render: (r) => r.records.toLocaleString('en-US') },
        { key: 'total_waste', label: 'Total (kg)', align: 'right', render: (r) => r.total_waste.toLocaleString('en-US') },
        { key: 'avg_waste', label: 'Mean (kg)', align: 'right', render: (r) => r.avg_waste.toFixed(2) },
      ]}
      tableRows={monthlyTrend}
      headerRight={
        <div
          role="group"
          aria-label="Monthly trend metric"
          className="inline-flex rounded-full border border-white/12 bg-[#0A0D08]/55 p-0.5 font-tech text-[11px]"
        >
          {[
            { key: 'total_waste', label: 'Total kg' },
            { key: 'avg_waste', label: 'Mean kg' },
          ].map((opt) => (
            <button
              key={opt.key}
              type="button"
              aria-pressed={trendMetric === opt.key}
              onClick={() => onTrendMetricChange(opt.key)}
              className={`rounded-full px-2.5 py-1 transition-colors ${
                trendMetric === opt.key
                  ? 'bg-[#B4EE2B] font-semibold text-[#070907]'
                  : 'text-[#A2AD9B] hover:text-[#F5F7F2]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      }
      footer={
        peakMonth && (
          <div className="flex flex-wrap items-center justify-between gap-2 font-tech text-xs">
            <span>
              {monthlyTrend.length === 1 ? (
                <>
                  Active month: <strong className="text-[#B4EE2B]">{peakMonth.label}</strong> (
                  {peakMonth[trendMetric].toLocaleString('en-US')} kg · {peakMonth.records} logs)
                </>
              ) : (
                <>
                  Peak month: <strong className="text-[#B4EE2B]">{peakMonth.label}</strong> (
                  {peakMonth[trendMetric].toLocaleString('en-US')} kg · {peakMonth.records} logs)
                </>
              )}
            </span>
            <span className="text-[#A2AD9B]">
              {monthlyTrend.length === 1
                ? 'Log across more dates to reveal seasonality'
                : `Period mean: ${meanTrendValue.toLocaleString('en-US')} kg`}
            </span>
          </div>
        )
      }
    >
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={monthlyTrend} margin={{ top: 10, right: 14, left: 0, bottom: 4 }}>
            <defs>
              <linearGradient id="dashAreaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#B4EE2B" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#B4EE2B" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
            <XAxis
              dataKey="label"
              minTickGap={12}
              tick={{ fill: '#A2AD9B', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
              axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: '#A2AD9B', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
              axisLine={false}
              tickLine={false}
              width={48}
            />
            {meanTrendValue > 0 && (
              <ReferenceLine
                y={meanTrendValue}
                stroke="rgba(180, 238, 43, 0.45)"
                strokeDasharray="4 4"
              />
            )}
            <Tooltip
              content={<ChartTooltip />}
              cursor={{ stroke: 'rgba(180, 238, 43, 0.35)', strokeWidth: 1, strokeDasharray: '3 3' }}
            />
            <Area
              type="monotone"
              dataKey={trendMetric}
              name={trendMetric === 'total_waste' ? 'Total Waste' : 'Mean Waste / Record'}
              stroke="#B4EE2B"
              strokeWidth={2.2}
              fill="url(#dashAreaFill)"
              isAnimationActive={!prefersReduced}
              animationDuration={680}
              animationEasing="ease-out"
              dot={monthlyTrend.length <= 2 ? { r: 5, fill: '#B4EE2B', stroke: '#070907', strokeWidth: 1.5 } : false}
              activeDot={{ r: 5, fill: '#B4EE2B', stroke: '#070907', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
});

const CategoryBreakdownChartCard = memo(function CategoryBreakdownChartCard({
  byCategory,
  totalRecords,
  loadingDashboard,
  prefersReduced,
  onSelectCategory,
}) {
  return (
    <ChartCard
      title="Waste by Food Category"
      subtitle="Total waste volume (kg); lime highlights top hotspot. Click a category to open Analysis."
      unit="Total kg"
      sampleCount={totalRecords}
      loading={loadingDashboard && byCategory.length === 0}
      isEmpty={byCategory.length === 0}
      emptyTitle="No category waste recorded yet"
      emptyDescription="Log inventory batches to compare food categories and identify hotspots."
      tableCaption="Food waste totals, mean per record, and sample sizes by food category"
      tableColumns={[
        { key: 'category', label: 'Category' },
        { key: 'records', label: 'Logs', align: 'right', render: (r) => r.records.toLocaleString('en-US') },
        { key: 'total_waste', label: 'Total (kg)', align: 'right', render: (r) => r.total_waste.toLocaleString('en-US') },
        { key: 'avg_waste', label: 'Mean (kg)', align: 'right', render: (r) => r.avg_waste.toFixed(2) },
      ]}
      tableRows={byCategory}
      footer={
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 font-tech text-[11px] text-[#A2AD9B]">Open:</span>
          {byCategory.map((cat) => (
            <Link
              key={cat.category}
              to={`/analysis?food_category=${encodeURIComponent(cat.category)}`}
              className="rounded-full border border-white/12 bg-white/[0.04] px-2 py-0.5 font-tech text-[10.5px] whitespace-nowrap text-[#D5DCCF] transition-colors hover:border-[#B4EE2B]/50 hover:text-[#B4EE2B]"
            >
              {cat.category}
            </Link>
          ))}
        </div>
      }
    >
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={byCategory} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
            <CartesianGrid stroke="rgba(255,255,255,0.06)" horizontal={false} />
            <XAxis
              type="number"
              tick={{ fill: '#A2AD9B', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
              axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="category"
              width={102}
              tick={{ fill: '#E4E9DF', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }} />
            <Bar
              dataKey="total_waste"
              name="Total Waste"
              radius={[0, 4, 4, 0]}
              barSize={18}
              isAnimationActive={!prefersReduced}
              animationDuration={650}
              animationEasing="ease-out"
              className="cursor-pointer"
              onClick={(entry) => {
                if (entry?.category) {
                  onSelectCategory(entry.category);
                }
              }}
            >
              {byCategory.map((entry, idx) => (
                <Cell key={entry.category} fill={idx === 0 ? '#B4EE2B' : '#505E43'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
});

const SecondaryDashboardRow = memo(function SecondaryDashboardRow({
  byBusiness,
  maxBusinessWaste,
  byReason,
  recentHandovers,
  recentPredictions,
  apiStatus,
  busyRowId,
  onMarkHandoverDispatched,
  onOpenModalForPrediction,
  onDeletePrediction,
}) {
  const [showAllPredictions, setShowAllPredictions] = useState(false);
  const [showAllHandovers, setShowAllHandovers] = useState(false);
  const [confirmPredDeleteId, setConfirmPredDeleteId] = useState(null);

  const visiblePredictions = showAllPredictions ? recentPredictions : recentPredictions.slice(0, 4);
  const visibleHandovers = showAllHandovers ? recentHandovers : recentHandovers.slice(0, 4);

  const handleConfirmDeletePrediction = async (predictionId) => {
    const ok = await onDeletePrediction(predictionId);
    if (ok) setConfirmPredDeleteId(null);
  };

  return (
    <div className="verdant-deferred-section grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="lg:col-span-6">
        <SurfaceCard className="h-full space-y-6 p-5">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-[#F5F7F2]">Waste by Business Type</h2>
                <p className="mt-0.5 text-[13px] text-[#A2AD9B]">
                  Total volume (kg) vs mean waste per record; click to filter Analysis
                </p>
              </div>
              <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-tech text-[11px] text-[#A2AD9B]">
                kg
              </span>
            </div>

            {byBusiness.length === 0 ? (
              <EmptyState
                className="mt-4 min-h-[130px]"
                title="No facility breakdown yet"
                description="Log batches for your business to compare volume and waste rate."
              />
            ) : (
              <div className="mt-4 space-y-2.5">
                {byBusiness.map((biz, idx) => {
                  const pct = Math.max(8, Math.round((biz.total_waste / maxBusinessWaste) * 100));
                  return (
                    <Link
                      key={biz.business_type}
                      to={`/analysis?business_type=${encodeURIComponent(biz.business_type)}`}
                      className="verdant-sub-surface group block p-3.5 transition-colors hover:border-[#B4EE2B]/35"
                    >
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <div>
                          <div className="font-medium text-[#F5F7F2] transition-colors group-hover:text-[#B4EE2B]">
                            {biz.business_type}
                          </div>
                          <div className="font-tech text-[11.5px] text-[#A2AD9B]">
                            n = {biz.records.toLocaleString('en-US')} records · {biz.waste_rate_pct}% waste rate
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-tech text-xs font-medium tabular-nums text-[#F5F7F2]">
                            {biz.total_waste.toLocaleString('en-US')} kg total
                          </div>
                          <div className="font-tech text-[11.5px] tabular-nums text-[#A2AD9B]">
                            {biz.avg_waste.toFixed(2)} kg avg
                          </div>
                        </div>
                      </div>
                      <div className="mt-2.5">
                        <AnimatedProgressBar
                          percentage={pct}
                          delay={idx * 0.05}
                          className={idx === 0 ? 'bg-[#B4EE2B]' : 'bg-[#5F6E51]'}
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border-t border-white/[0.08] pt-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#F5F7F2]">Recorded Waste Reasons</h3>
              <span className="font-tech text-[11px] text-[#A2AD9B]">Share of wasted kg</span>
            </div>
            {(() => {
              const reasonDrivers = byReason.filter((r) => r.reason !== 'No Waste');
              if (reasonDrivers.length === 0) {
                return (
                  <EmptyState
                    className="mt-3 min-h-[116px] p-4"
                    title={byReason.length > 0 ? 'No waste reasons flagged' : 'No waste reasons recorded yet'}
                    description={
                      byReason.length > 0
                        ? 'All recorded batches in this scope reported No Waste.'
                        : 'Log inventory batches with a waste reason to see your main loss drivers.'
                    }
                  />
                );
              }
              return (
                <div className="mt-3 space-y-3">
                  {reasonDrivers.map((r, idx) => (
                    <div key={r.reason}>
                      <div className="mb-1 flex flex-wrap justify-between gap-2 font-tech text-[12px]">
                        <span className="text-[#E4E9DF]">
                          {r.reason}{' '}
                          <span className="text-[#8E9886]">(n = {r.count.toLocaleString('en-US')})</span>
                        </span>
                        <span className="tabular-nums text-[#D5DCCF]">
                          {r.total_waste.toLocaleString('en-US')} kg ({r.share_of_waste_pct}%)
                        </span>
                      </div>
                      <AnimatedProgressBar
                        percentage={Math.max(3, r.share_of_waste_pct)}
                        delay={idx * 0.05}
                        className={idx === 0 ? 'bg-[#B4EE2B]' : 'bg-[#5F6E51]'}
                      />
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </SurfaceCard>
      </div>

      <div className="space-y-6 lg:col-span-6">
        <SurfaceCard className={`p-5 ${recentPredictions.length === 0 ? 'flex h-full flex-col' : ''}`}>
          <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold tracking-tight text-[#F5F7F2]">
                  Donation Handovers
                </h2>
                <StatusPill status={apiStatus === 'online' ? 'limeOutline' : 'neutral'}>
                  {recentHandovers.length} saved
                </StatusPill>
              </div>
              <p className="mt-0.5 text-[13px] text-[#A2AD9B]">
                Verified cold-chain checklists and surplus dispatches
              </p>
            </div>
            <Link
              to="/donations"
              className="inline-flex items-center gap-1 font-tech text-xs text-[#B4EE2B] hover:underline"
            >
              <span>Open Advisory</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {recentHandovers.length === 0 ? (
            <EmptyState
              className="min-h-[140px]"
              title="No donation handovers saved yet"
              description="Evaluate a surplus batch in Donation Advisory and save its verification checklist to track it here."
              action={
                <Link
                  to="/donations"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#B4EE2B]/40 bg-[#B4EE2B]/10 px-4 py-1.5 font-tech text-xs text-[#B4EE2B] hover:bg-[#B4EE2B]/20"
                >
                  <span>Start Donation Triage</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {visibleHandovers.map((h) => (
                <div
                  key={h.handover_id}
                  className="verdant-sub-surface p-3.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-tech text-[11px] text-[#B4EE2B]">{h.handover_id}</span>
                        <span className="text-sm font-medium text-[#F5F7F2]">
                          {h.business_type} · {h.food_category}
                        </span>
                      </div>
                      <div className="mt-0.5 font-tech text-[11px] text-[#A2AD9B]">
                        {h.estimated_recoverable_kg} kg recoverable ({h.estimated_meal_range} meals) · Checklist{' '}
                        {h.verified_count}/{h.total_steps}
                      </div>
                      {(h.responsible_person || h.recipient_org) && (
                        <div className="mt-1 text-[11.5px] text-[#B2BCAA]">
                          {h.responsible_person ? `Reviewer: ${h.responsible_person}` : ''}
                          {h.responsible_person && h.recipient_org ? ' · ' : ''}
                          {h.recipient_org ? `Recipient: ${h.recipient_org}` : ''}
                        </div>
                      )}
                    </div>
                    <StatusPill status={handoverStatusTone(h.status)}>
                      {handoverStatusLabel(h.status)}
                    </StatusPill>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                    <span className="font-tech text-[10.5px] text-[#8E9886]">
                      Updated {String(h.updated_at || h.created_at || '').replace('T', ' ')}
                    </span>
                    <div className="flex items-center gap-2">
                      {h.status === 'verified' && apiStatus === 'online' && (
                        <button
                          type="button"
                          disabled={busyRowId === h.handover_id}
                          onClick={() => onMarkHandoverDispatched(h.handover_id)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#B4EE2B]/40 bg-[#B4EE2B]/12 px-2.5 py-0.5 font-tech text-[11px] text-[#B4EE2B] hover:bg-[#B4EE2B]/22 disabled:opacity-50"
                        >
                          <Check className="h-3 w-3" aria-hidden="true" />
                          <span>Mark Dispatched</span>
                        </button>
                      )}
                      <Link
                        to={`/donations?handover_id=${encodeURIComponent(h.handover_id)}`}
                        className="font-tech text-[11px] text-[#D5DCCF] underline-offset-2 hover:text-[#B4EE2B] hover:underline"
                      >
                        Inspect Checklist
                      </Link>
                    </div>
                  </div>
                </div>
              ))}

              {recentHandovers.length > 4 && (
                <button
                  type="button"
                  onClick={() => setShowAllHandovers((v) => !v)}
                  className="w-full rounded-lg border border-white/10 bg-white/[0.03] py-1.5 font-tech text-[11px] text-[#A2AD9B] hover:border-white/25 hover:text-[#F5F7F2]"
                >
                  {showAllHandovers ? 'Show fewer handovers' : `Show all ${recentHandovers.length} handovers`}
                </button>
              )}
            </div>
          )}
        </SurfaceCard>

        {recentPredictions.length > 0 && (
          <SurfaceCard className="p-5">
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold tracking-tight text-[#F5F7F2]">
                      Saved SVR Predictions
                    </h2>
                    <StatusPill status={apiStatus === 'online' ? 'limeOutline' : 'neutral'}>
                      {apiStatus === 'online' ? 'Saved' : 'Session'} · {recentPredictions.length}
                    </StatusPill>
                  </div>
                  <p className="text-[13px] text-[#A2AD9B]">
                    Recent saved forecasts — convert any forecast into an operational log
                  </p>
                </div>
                <Link
                  to="/donations"
                  className="group inline-flex items-center gap-1 font-tech text-xs text-[#B4EE2B] hover:underline"
                >
                  Open Advisory{' '}
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="space-y-2">
                {visiblePredictions.map((p) => (
                  <div
                    key={p.prediction_id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B4EE2B]/25 bg-[#B4EE2B]/[0.07] px-3.5 py-2.5"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-tech text-[11px] text-[#B4EE2B]">{p.prediction_id}</span>
                        <span className="text-sm font-medium text-[#F5F7F2]">
                          {p.business_type} · {p.food_category}
                        </span>
                      </div>
                      <div className="font-tech text-[11.5px] text-[#A2AD9B]">
                        {p.prediction_date} · Order {p.purchase_quantity} kg · Demand {p.daily_demand} kg
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-tech text-sm font-semibold tabular-nums text-[#B4EE2B]">
                        {p.predicted_waste_kg} kg
                      </span>
                      <StatusPill status={wasteTone(p.waste_level)}>{p.waste_level}</StatusPill>
                      {p.logged_inventory_id ? (
                        <StatusPill status="neutral">Logged {p.logged_inventory_id}</StatusPill>
                      ) : (
                        <button
                          type="button"
                          onMouseEnter={() => { loadInventoryLogModal(); }}
                          onFocus={() => { loadInventoryLogModal(); }}
                          onClick={() => onOpenModalForPrediction(p)}
                          className="rounded-full border border-[#B4EE2B]/35 bg-[#B4EE2B]/10 px-2.5 py-0.5 font-tech text-[11px] text-[#B4EE2B] hover:bg-[#B4EE2B]/20"
                        >
                          Log Batch
                        </button>
                      )}
                      <Link
                        to="/donations"
                        state={{ prediction: p }}
                        className="font-tech text-[11px] text-[#D5DCCF] underline-offset-2 hover:text-[#B4EE2B] hover:underline"
                      >
                        Advisory
                      </Link>
                      {apiStatus === 'online' &&
                        (confirmPredDeleteId === p.prediction_id ? (
                          <button
                            type="button"
                            disabled={busyRowId === p.prediction_id}
                            onClick={() => handleConfirmDeletePrediction(p.prediction_id)}
                            className="rounded-full border border-[#E86F51]/50 bg-[#E86F51]/15 px-2 py-0.5 font-tech text-[10.5px] text-[#F39F8B] hover:bg-[#E86F51]/25"
                          >
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Delete prediction ${p.prediction_id}`}
                            onClick={() => setConfirmPredDeleteId(p.prediction_id)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#8E9886] hover:bg-white/[0.06] hover:text-[#F39F8B]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        ))}
                    </div>
                  </div>
                ))}
              </div>

              {recentPredictions.length > 4 && (
                <button
                  type="button"
                  onClick={() => setShowAllPredictions((v) => !v)}
                  className="mt-2.5 w-full rounded-lg border border-white/10 bg-white/[0.03] py-1.5 font-tech text-[11px] text-[#A2AD9B] hover:border-white/25 hover:text-[#F5F7F2]"
                >
                  {showAllPredictions
                    ? 'Show fewer predictions'
                    : `Show all ${recentPredictions.length} predictions`}
                </button>
              )}
            </div>
          </SurfaceCard>
        )}
      </div>
    </div>
  );
});

const InventoryTableSection = memo(function InventoryTableSection({
  recentInventory,
  liveInventoryCount,
  baselineRecentCount,
  dashboardDataScope,
  metadata,
  apiStatus,
  busyRowId,
  onOpenCreate,
  onOpenEdit,
  onToggleDonation,
  onDeleteInventoryRow,
}) {
  const isLiveOnly = dashboardDataScope === 'live';
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = useDeferredValue(searchQuery);
  const [sourceFilter, setSourceFilter] = useState('All');
  const [bizFilter, setBizFilter] = useState('All');
  const [catFilter, setCatFilter] = useState('All');
  const [tierFilter, setTierFilter] = useState('All');
  const [donationFilter, setDonationFilter] = useState('All');
  const [sortConfig, setSortConfig] = useState({ key: 'date', dir: 'desc' });
  const [currentPage, setCurrentPage] = useState(1);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const filteredInventory = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const list = (recentInventory || []).filter((row) => {
      const rowSource = row.source === 'live' ? 'live' : 'baseline';
      if (sourceFilter !== 'All' && rowSource !== sourceFilter) return false;
      if (bizFilter !== 'All' && row.business_type !== bizFilter) return false;
      if (catFilter !== 'All' && row.food_category !== catFilter) return false;
      if (tierFilter !== 'All' && row.waste_level !== tierFilter) return false;
      if (donationFilter !== 'All' && row.donation_made !== donationFilter) return false;
      if (q) {
        const hay = `${row.id} ${row.date} ${row.business_type} ${row.food_category} ${row.waste_reason} ${row.waste_level} ${row.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list].sort((a, b) => {
      const { key, dir } = sortConfig;
      const mult = dir === 'asc' ? 1 : -1;
      if (key === 'purchase_quantity' || key === 'waste_quantity') {
        return ((Number(a[key]) || 0) - (Number(b[key]) || 0)) * mult;
      }
      const va = String(a[key] ?? '');
      const vb = String(b[key] ?? '');
      const cmp = va.localeCompare(vb) * mult;
      if (cmp !== 0) return cmp;
      if (a.source !== b.source) return a.source === 'live' ? -1 : 1;
      return String(b.created_at || b.id).localeCompare(String(a.created_at || a.id));
    });

    return sorted;
  }, [recentInventory, deferredSearch, sourceFilter, bizFilter, catFilter, tierFilter, donationFilter, sortConfig]);

  const totalPages = Math.max(1, Math.ceil(filteredInventory.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pagedInventory = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredInventory.slice(start, start + PAGE_SIZE);
  }, [filteredInventory, safePage]);

  const hasTableFilters =
    searchQuery.trim() !== '' ||
    sourceFilter !== 'All' ||
    bizFilter !== 'All' ||
    catFilter !== 'All' ||
    tierFilter !== 'All' ||
    donationFilter !== 'All';

  const resetTableFilters = () => {
    setSearchQuery('');
    setSourceFilter('All');
    setBizFilter('All');
    setCatFilter('All');
    setTierFilter('All');
    setDonationFilter('All');
    setCurrentPage(1);
  };

  const handleSort = (key) => {
    setSortConfig((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' }
    );
    setCurrentPage(1);
  };

  const handleExportCsv = () => {
    exportRowsToCsv(
      `verdant-inventory-${filteredInventory.length}-rows.csv`,
      [
        { key: 'id', label: 'Inventory_ID' },
        { key: 'source', label: 'Source', accessor: (r) => (r.source === 'live' ? 'Live Log' : '2025 Baseline') },
        { key: 'date', label: 'Date' },
        { key: 'business_type', label: 'Business_Type' },
        { key: 'food_category', label: 'Food_Category' },
        { key: 'purchase_quantity', label: 'Purchase_Quantity_kg' },
        { key: 'daily_demand', label: 'Daily_Demand_kg' },
        { key: 'waste_quantity', label: 'Waste_Quantity_kg' },
        { key: 'waste_level', label: 'Waste_Level' },
        { key: 'waste_reason', label: 'Waste_Reason' },
        { key: 'donation_made', label: 'Donation_Made' },
      ],
      filteredInventory
    );
  };

  const sortIcon = (key) => {
    if (sortConfig.key !== key) return <ArrowUpDown className="h-3 w-3 opacity-50" aria-hidden="true" />;
    return sortConfig.dir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-[#B4EE2B]" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[#B4EE2B]" aria-hidden="true" />
    );
  };

  const handleConfirmDelete = async (rowId) => {
    const ok = await onDeleteInventoryRow(rowId);
    if (ok) setConfirmDeleteId(null);
  };

  return (
    <SurfaceCard className="verdant-deferred-table mt-6 min-w-0 p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-[#F5F7F2]">Recent Inventory Activity</h2>
          <p className="text-[13px] text-[#A2AD9B]">
            {isLiveOnly
              ? `${liveInventoryCount} live ${liveInventoryCount === 1 ? 'log' : 'logs'} · Showing ${filteredInventory.length} matching`
              : liveInventoryCount > 0
                ? `${liveInventoryCount} saved log(s) + ${baselineRecentCount} latest 2025 baseline rows · Showing ${filteredInventory.length} matching`
                : `Latest ${recentInventory.length} records from the 2025 baseline · Showing ${filteredInventory.length} matching`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onMouseEnter={() => { loadInventoryLogModal(); }}
            onFocus={() => { loadInventoryLogModal(); }}
            onClick={onOpenCreate}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#B4EE2B] px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap text-[#070907] transition-colors hover:bg-[#C8F75E]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Log Batch</span>
          </button>
          <Link
            to="/predict"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#B4EE2B]/35 bg-[#B4EE2B]/10 px-3.5 py-1.5 font-tech text-xs whitespace-nowrap text-[#B4EE2B] transition-colors hover:bg-[#B4EE2B]/18"
          >
            <span>Estimate batch</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredInventory.length === 0}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-1.5 font-tech text-xs whitespace-nowrap text-[#E4E9DF] transition-colors hover:border-[#B4EE2B]/50 hover:text-[#B4EE2B] disabled:pointer-events-none disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV ({filteredInventory.length})</span>
          </button>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative sm:col-span-2 lg:col-span-2">
          <label htmlFor="inv-search" className="sr-only">
            Search inventory records
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8E9886]"
            aria-hidden="true"
          />
          <input
            id="inv-search"
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search ID, category, reason, notes..."
            className="min-h-[38px] w-full rounded-lg border border-white/14 bg-[#0D100B] pr-3 pl-8 text-xs text-[#F5F7F2] placeholder:text-[#8E9886] transition-colors hover:border-white/28 focus:border-[#B4EE2B] focus:outline-none focus:ring-2 focus:ring-[#B4EE2B]/20"
          />
        </div>

        <div>
          <label htmlFor="inv-source" className="sr-only">
            Filter by data source
          </label>
          <select
            id="inv-source"
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setCurrentPage(1);
            }}
            className={`w-full ${SELECT_CLASS}`}
          >
            <option value="All">All Sources</option>
            <option value="live">My Logs ({liveInventoryCount})</option>
            {!isLiveOnly && <option value="baseline">2025 Baseline ({baselineRecentCount})</option>}
          </select>
        </div>

        <div>
          <label htmlFor="inv-biz" className="sr-only">
            Filter by business type
          </label>
          <select
            id="inv-biz"
            value={bizFilter}
            onChange={(e) => {
              setBizFilter(e.target.value);
              setCurrentPage(1);
            }}
            className={`w-full ${SELECT_CLASS}`}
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
          <label htmlFor="inv-cat" className="sr-only">
            Filter by food category
          </label>
          <select
            id="inv-cat"
            value={catFilter}
            onChange={(e) => {
              setCatFilter(e.target.value);
              setCurrentPage(1);
            }}
            className={`w-full ${SELECT_CLASS}`}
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
          <label htmlFor="inv-tier" className="sr-only">
            Filter by waste tier or donation
          </label>
          <select
            id="inv-tier"
            value={tierFilter !== 'All' ? `tier:${tierFilter}` : donationFilter !== 'All' ? `don:${donationFilter}` : 'All'}
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'All') {
                setTierFilter('All');
                setDonationFilter('All');
              } else if (val.startsWith('tier:')) {
                setTierFilter(val.slice(5));
                setDonationFilter('All');
              } else if (val.startsWith('don:')) {
                setDonationFilter(val.slice(4));
                setTierFilter('All');
              }
              setCurrentPage(1);
            }}
            className={`w-full ${SELECT_CLASS}`}
          >
            <option value="All">All Statuses</option>
            <option value="tier:High">Waste: High</option>
            <option value="tier:Medium">Waste: Medium</option>
            <option value="tier:Low">Waste: Low</option>
            <option value="don:Yes">Donated: Yes</option>
            <option value="don:No">Donated: No</option>
          </select>
        </div>
      </div>

      {hasTableFilters && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-tech text-[11.5px] text-[#A2AD9B]">
            Active filters applied ({filteredInventory.length} of {recentInventory.length} rows)
          </span>
          <button
            type="button"
            onClick={resetTableFilters}
            className="inline-flex items-center gap-1 font-tech text-xs text-[#B4EE2B] hover:underline"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Reset filters</span>
          </button>
        </div>
      )}

      {filteredInventory.length === 0 ? (
        recentInventory.length === 0 && !hasTableFilters ? (
          <EmptyState
            title="No inventory logs recorded yet"
            description={
              isLiveOnly
                ? 'Log your first batch to start tracking waste, reasons, and donations for your business.'
                : 'No inventory records are currently loaded in this view.'
            }
            action={
              <button
                type="button"
                onMouseEnter={() => { loadInventoryLogModal(); }}
                onFocus={() => { loadInventoryLogModal(); }}
                onClick={onOpenCreate}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#B4EE2B] px-4 py-1.5 text-xs font-semibold text-[#070907] hover:bg-[#C8F75E]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Log First Batch</span>
              </button>
            }
          />
        ) : (
          <EmptyState
            title="No inventory records match these filters"
            description="Try clearing your search query or switching source, category, business type, or status filters."
            action={
              <button
                type="button"
                onClick={resetTableFilters}
                className="rounded-full border border-[#B4EE2B]/40 bg-[#B4EE2B]/10 px-4 py-1.5 font-tech text-xs text-[#B4EE2B] hover:bg-[#B4EE2B]/20"
              >
                Clear filters
              </button>
            }
          />
        )
      ) : (
        <>
          <div
            tabIndex={0}
            role="region"
            aria-label="Recent inventory activity table"
            className="verdant-sub-surface overflow-x-auto overscroll-contain px-3"
          >
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] font-tech text-[11px] uppercase tracking-wider text-[#A2AD9B]">
                  <th scope="col" className="py-2.5 pr-3 font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort('date')}
                      className="inline-flex items-center gap-1 hover:text-[#F5F7F2]"
                    >
                      <span>ID / Date</span>
                      {sortIcon('date')}
                    </button>
                  </th>
                  <th scope="col" className="py-2.5 pr-3 font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort('business_type')}
                      className="inline-flex items-center gap-1 hover:text-[#F5F7F2]"
                    >
                      <span>Business</span>
                      {sortIcon('business_type')}
                    </button>
                  </th>
                  <th scope="col" className="py-2.5 pr-3 font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort('food_category')}
                      className="inline-flex items-center gap-1 hover:text-[#F5F7F2]"
                    >
                      <span>Category</span>
                      {sortIcon('food_category')}
                    </button>
                  </th>
                  <th scope="col" className="py-2.5 pr-3 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort('purchase_quantity')}
                      className="inline-flex items-center justify-end gap-1 hover:text-[#F5F7F2]"
                    >
                      <span>Order (kg)</span>
                      {sortIcon('purchase_quantity')}
                    </button>
                  </th>
                  <th scope="col" className="py-2.5 pr-3 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort('waste_quantity')}
                      className="inline-flex items-center justify-end gap-1 hover:text-[#F5F7F2]"
                    >
                      <span>Waste (kg)</span>
                      {sortIcon('waste_quantity')}
                    </button>
                  </th>
                  <th scope="col" className="py-2.5 pr-3 font-medium">Reason</th>
                  <th scope="col" className="py-2.5 pr-3 text-right font-medium">Status</th>
                  <th scope="col" className="py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {pagedInventory.map((row) => {
                  const isLive = row.source === 'live';
                  const isBusy = busyRowId === row.id;
                  const advisoryHref = `/donations${buildSearchString({
                    source: 'dashboard',
                    inventory_id: row.id,
                    business_type: row.business_type,
                    food_category: row.food_category,
                    predicted_waste_kg: row.waste_quantity,
                    purchase_quantity: row.purchase_quantity,
                    daily_demand: row.daily_demand ?? undefined,
                    shelf_life_days: row.shelf_life_days ?? undefined,
                    storage_temperature: row.storage_temperature ?? undefined,
                  })}`;

                  return (
                    <tr
                      key={row.id}
                      className={`transition-colors duration-150 hover:bg-white/[0.03] ${
                        isLive ? 'bg-[#B4EE2B]/[0.025]' : ''
                      }`}
                    >
                      <td className="py-2.5 pr-3 font-tech">
                        <div className="flex items-center gap-1.5 text-[#E4E9DF]">
                          <span>{row.id}</span>
                          {isLive && (
                            <span className="inline-flex items-center gap-1 rounded border border-[#B4EE2B]/40 bg-[#B4EE2B]/10 px-1.5 py-0.5 text-[9.5px] leading-none text-[#B4EE2B]">
                              <span className="verdant-live-dot h-1 w-1 bg-[#B4EE2B] text-[#B4EE2B]" aria-hidden="true" />
                              <span>Live</span>
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#8E9886]">{row.date}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-[#E4E9DF]">{row.business_type}</td>
                      <td className="py-2.5 pr-3 text-[#D5DCCF]">
                        <Link
                          to={`/analysis?food_category=${encodeURIComponent(row.food_category)}`}
                          className="hover:text-[#B4EE2B] hover:underline"
                        >
                          {row.food_category}
                        </Link>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-tech tabular-nums text-[#D5DCCF]">
                        {row.purchase_quantity} kg
                      </td>
                      <td className="py-2.5 pr-3 text-right font-tech font-medium tabular-nums text-[#F5F7F2]">
                        {row.waste_quantity} kg
                      </td>
                      <td className="py-2.5 pr-3 text-[#A2AD9B]" title={row.notes || undefined}>
                        {row.waste_reason}
                      </td>
                      <td className="py-2.5 pr-3 text-right">
                        {row.donation_made === 'Yes' ? (
                          <StatusPill status="lime">Donated</StatusPill>
                        ) : (
                          <StatusPill status={wasteTone(row.waste_level)}>{row.waste_level}</StatusPill>
                        )}
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {isLive ? (
                            <>
                              <button
                                type="button"
                                disabled={isBusy || apiStatus !== 'online'}
                                onClick={() => onToggleDonation(row)}
                                title={row.donation_made === 'Yes' ? 'Mark Not Donated' : 'Mark as Donated'}
                                aria-label={
                                  row.donation_made === 'Yes'
                                    ? `Unmark donation for ${row.id}`
                                    : `Mark ${row.id} as donated`
                                }
                                className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition ${
                                  row.donation_made === 'Yes'
                                    ? 'border-[#B4EE2B]/45 bg-[#B4EE2B]/15 text-[#B4EE2B]'
                                    : 'border-white/10 text-[#A2AD9B] hover:border-[#B4EE2B]/40 hover:text-[#B4EE2B]'
                                } disabled:opacity-40`}
                              >
                                <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={isBusy || apiStatus !== 'online'}
                                onMouseEnter={() => { loadInventoryLogModal(); }}
                                onFocus={() => { loadInventoryLogModal(); }}
                                onClick={() => onOpenEdit(row)}
                                title="Edit batch"
                                aria-label={`Edit ${row.id}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/10 text-[#A2AD9B] transition hover:border-white/25 hover:text-[#F5F7F2] disabled:opacity-40"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              {confirmDeleteId === row.id ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleConfirmDelete(row.id)}
                                  className="rounded-md border border-[#E86F51]/50 bg-[#E86F51]/18 px-2 py-1 font-tech text-[10.5px] text-[#F39F8B] hover:bg-[#E86F51]/28"
                                >
                                  Delete?
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isBusy || apiStatus !== 'online'}
                                  onClick={() => setConfirmDeleteId(row.id)}
                                  title="Delete log"
                                  aria-label={`Delete ${row.id}`}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/10 text-[#8E9886] transition hover:border-[#E86F51]/45 hover:text-[#F39F8B] disabled:opacity-40"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </>
                          ) : row.waste_quantity >= 2.5 ? (
                            <Link
                              to={advisoryHref}
                              className="font-tech text-[11px] text-[#A2AD9B] hover:text-[#B4EE2B] hover:underline"
                            >
                              Triage
                            </Link>
                          ) : (
                            <span className="font-tech text-[10.5px] text-[#858F7D]">2025</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-3 font-tech text-xs text-[#A2AD9B]">
            <span className="tabular-nums">
              Showing {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filteredInventory.length)} of {filteredInventory.length} records
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                aria-label="Previous table page"
                className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-white/14 bg-white/[0.04] px-3 py-1 text-xs text-[#E4E9DF] transition hover:border-[#B4EE2B]/50 hover:text-[#B4EE2B] disabled:pointer-events-none disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Prev</span>
              </button>
              <span className="tabular-nums text-[#D5DCCF]">
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                aria-label="Next table page"
                className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-white/14 bg-white/[0.04] px-3 py-1 text-xs text-[#E4E9DF] transition hover:border-[#B4EE2B]/50 hover:text-[#B4EE2B] disabled:pointer-events-none disabled:opacity-40"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </>
      )}
    </SurfaceCard>
  );
});

const TotalWasteKpiCard = memo(function TotalWasteKpiCard({
  kpis,
  dashboardDataScope,
  liveTotal,
  baselineTotal,
  dateWindow,
  sparklineMonths,
  maxMonthWaste,
  peakMonth,
  trendMetric,
}) {
  const [hoveredMonth, setHoveredMonth] = useState(null);

  return (
    <KpiCard
      label="Total Recorded Waste"
      value={kpis.total_records > 0 ? <CountUpMetric value={kpis.total_waste_kg} decimals={0} duration={850} /> : '—'}
      unit={kpis.total_records > 0 ? 'kg' : undefined}
      badge={kpis.total_records > 0 ? `${kpis.waste_rate_pct}% waste` : 'n = 0'}
      scope={
        dashboardDataScope === 'live'
          ? `My Business Live · ${kpis.total_records.toLocaleString('en-US')} ${kpis.total_records === 1 ? 'log' : 'logs'}`
          : liveTotal > 0
            ? `${baselineTotal.toLocaleString('en-US')} baseline + ${liveTotal.toLocaleString('en-US')} live`
            : `2025 baseline · ${kpis.total_records.toLocaleString('en-US')} records (${dateWindow})`
      }
      detail={
        hoveredMonth
          ? `${hoveredMonth.label} (${hoveredMonth.month}): ${hoveredMonth.total_waste.toLocaleString('en-US')} kg (${hoveredMonth.records} logs)`
          : kpis.total_records > 0
            ? `Out of ${kpis.total_purchase_kg.toLocaleString('en-US')} kg total procured`
            : 'No procurement batches logged yet'
      }
      footer={
        sparklineMonths.length === 0 ? (
          <div className="flex h-6 items-center font-tech text-[11px] text-[#8E9886]">
            Log batches to plot monthly waste
          </div>
        ) : (
          <div
            onMouseLeave={() => setHoveredMonth(null)}
            className="flex h-6 items-end gap-1"
            role="group"
            aria-label="Recent monthly total waste breakdown"
          >
            {sparklineMonths.map((m) => {
              const isPeak = peakMonth?.month === m.month && trendMetric === 'total_waste';
              const isHovered = hoveredMonth?.month === m.month;
              return (
                <button
                  key={m.month}
                  type="button"
                  onMouseEnter={() => setHoveredMonth(m)}
                  onFocus={() => setHoveredMonth(m)}
                  onBlur={() => setHoveredMonth(null)}
                  aria-label={`${m.label}: ${m.total_waste.toLocaleString('en-US')} kg waste`}
                  style={{ height: `${Math.max(24, Math.round((m.total_waste / maxMonthWaste) * 100))}%` }}
                  className={`flex-1 rounded-[2px] transition-colors ${
                    sparklineMonths.length === 1 ? 'max-w-[44px]' : ''
                  } ${
                    isHovered
                      ? 'bg-[#C8F75E]'
                      : isPeak
                        ? 'bg-[#B4EE2B]'
                        : 'bg-white/[0.18] hover:bg-[#B4EE2B]/60'
                  }`}
                />
              );
            })}
          </div>
        )
      }
    />
  );
});

export function DashboardPage() {
  const navigate = useNavigate();
  const prefersReduced = useReducedMotion();
  const { apiStatus, loadingDashboard } = useStatusState();
  const { user, businesses, activeBusiness, businessScopeFilter, switchBusiness } = useAuthState();
  const {
    dashboardDataScope,
    dashboardData,
    recentPredictions,
    recentHandovers,
    liveMetrics,
    dbStatus,
    metadata,
    createInventoryLog,
    updateInventoryLog,
    deleteInventoryLog,
    deletePrediction,
    saveHandover,
  } = useDataState();

  const {
    kpis,
    monthly_trend = [],
    by_category = [],
    by_business = [],
    by_reason = [],
    recent_inventory = [],
    tier_donation_stats = [],
    dataset_meta = {},
  } = dashboardData;

  const [trendMetric, setTrendMetric] = useState('total_waste');

  // Modal & row action states
  const [modalState, setModalState] = useState({ open: false, mode: 'create', record: null, seedPrediction: null });
  const [busyRowId, setBusyRowId] = useState(null);
  const [actionError, setActionError] = useState('');

  const liveInventoryCount = useMemo(
    () => recent_inventory.filter((r) => r.source === 'live').length,
    [recent_inventory]
  );
  const baselineRecentCount = recent_inventory.length - liveInventoryCount;
  const baselineTotal = Number(dataset_meta?.baseline_records ?? (dashboardDataScope === 'live' ? 0 : 8000));
  const liveTotal = Number(dataset_meta?.live_records ?? liveMetrics?.live_inventory_count ?? liveInventoryCount);
  const dateWindow =
    dataset_meta?.min_date && dataset_meta?.max_date
      ? `${dataset_meta.min_date.slice(0, 7)} – ${dataset_meta.max_date.slice(0, 7)}`
      : dashboardDataScope === 'live'
        ? 'Live logs'
        : 'Jan–Dec 2025';

  const topCategory = by_category[0];
  const topCategorySharePct =
    topCategory && kpis.total_waste_kg > 0
      ? ((topCategory.total_waste / kpis.total_waste_kg) * 100).toFixed(1)
      : '0.0';

  const knownDonationTotal = tier_donation_stats.reduce((sum, t) => sum + (Number(t.known_status_records) || 0), 0);
  const knownDonationPct =
    knownDonationTotal > 0 ? ((kpis.donations_recorded / knownDonationTotal) * 100).toFixed(1) : null;

  const peakMonth = useMemo(
    () =>
      monthly_trend.reduce(
        (best, item) => (!best || item[trendMetric] > best[trendMetric] ? item : best),
        null
      ),
    [monthly_trend, trendMetric]
  );

  const sparklineMonths = useMemo(() => monthly_trend.slice(-12), [monthly_trend]);
  const maxMonthWaste = useMemo(
    () => Math.max(...sparklineMonths.map((m) => Number(m.total_waste) || 0), 1),
    [sparklineMonths]
  );
  const maxBusinessWaste = useMemo(
    () => Math.max(...by_business.map((b) => Number(b.total_waste) || 0), 1),
    [by_business]
  );

  const operationalPriorities = useMemo(() => computeOperationalPriorities(dashboardData), [dashboardData]);

  const handleModalSave = useCallback(
    async (payload) => {
      setActionError('');
      if (modalState.mode === 'edit' && modalState.record) {
        await updateInventoryLog(modalState.record.id, payload);
      } else {
        await createInventoryLog(payload);
      }
    },
    [modalState.mode, modalState.record, updateInventoryLog, createInventoryLog]
  );

  const handleToggleDonation = useCallback(
    async (row) => {
      if (apiStatus !== 'online') return;
      const nextVal = row.donation_made === 'Yes' ? 'No' : 'Yes';
      setBusyRowId(row.id);
      setActionError('');
      try {
        await updateInventoryLog(row.id, { donation_made: nextVal });
      } catch (err) {
        setActionError(err.message || 'Failed to update donation status.');
      } finally {
        setBusyRowId(null);
      }
    },
    [apiStatus, updateInventoryLog]
  );

  const handleDeleteInventoryRow = useCallback(
    async (rowId) => {
      if (apiStatus !== 'online') return false;
      setBusyRowId(rowId);
      setActionError('');
      try {
        await deleteInventoryLog(rowId);
        return true;
      } catch (err) {
        setActionError(err.message || 'Failed to delete inventory log.');
        return false;
      } finally {
        setBusyRowId(null);
      }
    },
    [apiStatus, deleteInventoryLog]
  );

  const handleDeletePrediction = useCallback(
    async (predictionId) => {
      if (apiStatus !== 'online') return false;
      setBusyRowId(predictionId);
      setActionError('');
      try {
        await deletePrediction(predictionId);
        return true;
      } catch (err) {
        setActionError(err.message || 'Failed to remove saved prediction.');
        return false;
      } finally {
        setBusyRowId(null);
      }
    },
    [apiStatus, deletePrediction]
  );

  const handleMarkHandoverDispatched = useCallback(
    async (handoverId) => {
      if (apiStatus !== 'online') return;
      setBusyRowId(handoverId);
      setActionError('');
      try {
        await saveHandover({ status: 'dispatched' }, handoverId);
      } catch (err) {
        setActionError(err.message || 'Failed to mark handover dispatched.');
      } finally {
        setBusyRowId(null);
      }
    },
    [apiStatus, saveHandover]
  );

  const handleOpenCreateModal = useCallback(() => {
    setModalState({ open: true, mode: 'create', record: null, seedPrediction: null });
  }, []);

  const handleOpenEditModal = useCallback((row) => {
    setModalState({ open: true, mode: 'edit', record: row, seedPrediction: null });
  }, []);

  const handleOpenPredictionModal = useCallback((pred) => {
    setModalState({ open: true, mode: 'create', record: null, seedPrediction: pred });
  }, []);

  const handleSelectCategory = useCallback(
    (category) => {
      navigate(`/analysis?food_category=${encodeURIComponent(category)}`);
    },
    [navigate]
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <OfflineBanner
        contextLabel="Viewing 2025 baseline snapshot (saving paused offline)"
        liveOnlyNote="Logging new inventory batches, saving forecasts, and updating donation checklists require an online connection."
      />

      <PageHeader
        eyebrow={
          businessScopeFilter === 'all'
            ? `Authorized Businesses (${businesses.length})`
            : activeBusiness
              ? `${activeBusiness.name} · ${activeBusiness.business_type}`
              : 'Operational Intelligence'
        }
        title="Food Waste"
        accent="Dashboard"
        description={
          dashboardDataScope === 'live'
            ? `Live view across ${liveTotal.toLocaleString('en-US')} operational logs for ${
                businessScopeFilter === 'all' ? 'all authorized businesses' : activeBusiness?.name || 'your business'
              }.`
            : liveTotal > 0
              ? `Live business metrics (${liveTotal.toLocaleString('en-US')} saved logs) alongside the ${baselineTotal.toLocaleString('en-US')}-row 2025 historical baseline (${dateWindow}).`
              : `${baselineTotal.toLocaleString('en-US')}-record 2025 historical baseline (${dateWindow}) paired with live tracking for ${activeBusiness?.name || 'your business'}.`
        }
        rightSlot={
          <>
            <StatusPill
              status={apiStatus === 'online' && dbStatus?.connected ? 'limeOutline' : 'amber'}
              className="min-h-[38px] whitespace-nowrap"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  apiStatus === 'online' && dbStatus?.connected
                    ? 'verdant-live-dot bg-[#B4EE2B] text-[#B4EE2B]'
                    : 'bg-[#EAB308]'
                }`}
                aria-hidden="true"
              />
              <Database className="h-3 w-3" aria-hidden="true" />
              <span>
                {apiStatus === 'online' && dbStatus?.connected
                  ? `Online · ${liveTotal} logs`
                  : 'Offline Mode'}
              </span>
            </StatusPill>
            <Link
              to="/business"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-1.5 font-tech text-xs whitespace-nowrap text-[#E4E9DF] transition-colors hover:border-[#B4EE2B]/50 hover:text-[#B4EE2B]"
            >
              <Building2 className="h-3.5 w-3.5 text-[#B4EE2B]" aria-hidden="true" />
              <span>Business &amp; Team</span>
            </Link>
            <Link
              to="/predict"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#B4EE2B]/35 bg-[#B4EE2B]/10 px-3.5 py-1.5 font-tech text-xs font-medium whitespace-nowrap text-[#B4EE2B] transition-colors hover:bg-[#B4EE2B]/18"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Prediction</span>
            </Link>
            <button
              type="button"
              onMouseEnter={() => { loadInventoryLogModal(); }}
              onFocus={() => { loadInventoryLogModal(); }}
              onClick={handleOpenCreateModal}
              className="verdant-cta-glow inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#B4EE2B] px-4 py-1.5 text-xs font-semibold whitespace-nowrap text-[#070907] hover:bg-[#C8F75E]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Log Batch</span>
            </button>
          </>
        }
      />

      {/* Business Workspace Scope + Live D1 SQL Telemetry Strip */}
      <SurfaceCard variant="elevated" className="mb-8 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-tech text-xs uppercase tracking-[0.12em] text-[#B4EE2B]">
              Authorized Workspace
            </span>
            {user && (
              <span className="font-tech text-xs text-[#A2AD9B]">
                Signed in as <strong className="text-[#F5F7F2]">{user.full_name}</strong>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {businesses.length > 0 && (
              <div className="flex items-center gap-2">
                <label htmlFor="dash-biz-scope" className="font-tech text-[11px] uppercase text-[#A2AD9B]">
                  Business
                </label>
                <select
                  id="dash-biz-scope"
                  value={businessScopeFilter || activeBusiness?.business_id || ''}
                  onChange={(e) => switchBusiness(e.target.value)}
                  className={SELECT_CLASS}
                >
                  {businesses.map((b) => (
                    <option key={b.business_id} value={b.business_id}>
                      {b.name} ({b.business_type})
                    </option>
                  ))}
                  {businesses.length > 1 && <option value="all">All My Businesses ({businesses.length})</option>}
                </select>
              </div>
            )}

            <DatasetScopeToggle
              ariaLabel="Dashboard dataset scope"
              onError={setActionError}
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="verdant-sub-surface p-3.5">
            <div className="font-tech text-[10.5px] uppercase text-[#A2AD9B]">Live Business Logs</div>
            <div className="mt-1 font-sans text-xl font-semibold tabular-nums text-[#F5F7F2]">
              <CountUpMetric value={liveMetrics?.live_inventory_count ?? liveTotal} duration={700} />
            </div>
            <div className="font-tech text-[11px] text-[#A2AD9B]">
              {(liveMetrics?.live_waste_kg ?? 0).toLocaleString('en-US')} kg waste ·{' '}
              {(liveMetrics?.live_donations_count ?? 0).toLocaleString('en-US')} donated
            </div>
          </div>
          <div className="verdant-sub-surface p-3.5">
            <div className="font-tech text-[10.5px] uppercase text-[#A2AD9B]">Saved SVR Forecasts</div>
            <div className="mt-1 font-sans text-xl font-semibold tabular-nums text-[#F5F7F2]">
              <CountUpMetric value={liveMetrics?.saved_predictions_count ?? recentPredictions.length} duration={700} />
            </div>
            <div className="font-tech text-[11px] text-[#A2AD9B]">
              {(liveMetrics?.high_risk_predictions_count ?? 0).toLocaleString('en-US')} high-tier ·{' '}
              {(liveMetrics?.avg_predicted_waste_kg ?? 0).toFixed(2)} kg mean
            </div>
          </div>
          <div className="verdant-sub-surface p-3.5">
            <div className="font-tech text-[10.5px] uppercase text-[#A2AD9B]">Donation Handovers</div>
            <div className="mt-1 font-sans text-xl font-semibold tabular-nums text-[#B4EE2B]">
              <CountUpMetric value={liveMetrics?.verified_handovers_count ?? 0} duration={700} /> verified
            </div>
            <div className="font-tech text-[11px] text-[#A2AD9B]">
              {(liveMetrics?.handovers_count ?? recentHandovers.length).toLocaleString('en-US')} total ·{' '}
              {(liveMetrics?.dispatched_handovers_count ?? 0).toLocaleString('en-US')} dispatched
            </div>
          </div>
          <div className="verdant-sub-surface p-3.5">
            <div className="font-tech text-[10.5px] uppercase text-[#A2AD9B]">Verified Recoverable</div>
            <div className="mt-1 font-sans text-xl font-semibold tabular-nums text-[#F5F7F2]">
              <CountUpMetric value={liveMetrics?.verified_recoverable_kg ?? 0} decimals={1} duration={700} /> kg
            </div>
            <div className="font-tech text-[11px] text-[#A2AD9B]">
              From verified &amp; dispatched handovers
            </div>
          </div>
        </div>
      </SurfaceCard>

      {actionError && (
        <div
          role="alert"
          className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-[#E86F51]/40 bg-[#E86F51]/10 px-4 py-2.5 text-xs text-[#F6BEB0]"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError('')}
            className="font-tech text-[11px] text-[#F5F7F2] hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4 Standardized KPI Cards */}
      <section aria-label="Key performance indicators" className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <TotalWasteKpiCard
          kpis={kpis}
          dashboardDataScope={dashboardDataScope}
          liveTotal={liveTotal}
          baselineTotal={baselineTotal}
          dateWindow={dateWindow}
          sparklineMonths={sparklineMonths}
          maxMonthWaste={maxMonthWaste}
          peakMonth={peakMonth}
          trendMetric={trendMetric}
        />

        <KpiCard
          label="Mean Waste / Record"
          value={kpis.total_records > 0 ? <CountUpMetric value={kpis.avg_waste_kg} decimals={2} duration={800} /> : '—'}
          unit={kpis.total_records > 0 ? 'kg' : undefined}
          badge={`n = ${kpis.total_records.toLocaleString('en-US')}`}
          scope={
            kpis.total_records > 0
              ? 'Mean across all logged inventory events'
              : 'No inventory logs recorded yet'
          }
          detail={
            kpis.total_records > 0
              ? `Mean shelf life across records: ${kpis.avg_shelf_life_days} days`
              : 'Add your first batch to compute averages'
          }
          footer={
            <div>
              <div className="mb-1.5 flex justify-between font-tech text-[11px] text-[#A2AD9B]">
                <span>Mean shelf-life window</span>
                <span className="tabular-nums text-[#E4E9DF]">
                  {kpis.total_records > 0 ? `${kpis.avg_shelf_life_days} / 14d max` : '—'}
                </span>
              </div>
              <AnimatedProgressBar
                percentage={kpis.total_records > 0 ? (kpis.avg_shelf_life_days / 14) * 100 : 0}
                className="bg-[#8E9886]"
              />
            </div>
          }
        />

        <KpiCard
          accent
          label="Primary Waste Hotspot"
          value={topCategory?.category ?? 'No data yet'}
          badge={topCategory ? `${topCategorySharePct}% of total` : 'n = 0'}
          scope={
            topCategory
              ? `${topCategory.total_waste.toLocaleString('en-US')} kg across ${topCategory.records.toLocaleString('en-US')} logs`
              : 'No categories logged yet'
          }
          detail={
            topCategory
              ? `${topCategory.avg_waste} kg/record avg · ${topCategory.avg_shelf_life}d avg shelf life`
              : 'Log batches to identify your top category hotspot'
          }
          action={
            topCategory ? (
              <Link
                to={`/analysis?food_category=${encodeURIComponent(topCategory.category)}`}
                className="group inline-flex items-center gap-1.5 font-tech text-xs font-medium text-[#B4EE2B] hover:underline"
              >
                <span>Inspect {topCategory.category} in Analysis</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="group inline-flex items-center gap-1.5 font-tech text-xs font-medium text-[#B4EE2B] hover:underline"
              >
                <span>Log your first batch</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </button>
            )
          }
        />

        <KpiCard
          label="Donations Logged"
          value={kpis.total_records > 0 ? <CountUpMetric value={kpis.donations_recorded} decimals={0} duration={850} /> : '—'}
          unit={kpis.total_records > 0 ? 'batches' : undefined}
          badge={kpis.total_records > 0 ? `${kpis.donation_rate_pct}% of all rows` : 'n = 0'}
          scope={
            kpis.total_records > 0
              ? `${kpis.donations_recorded.toLocaleString('en-US')} / ${kpis.total_records.toLocaleString('en-US')} total records`
              : 'No batches logged yet'
          }
          detail={
            kpis.total_records === 0
              ? 'Donation rate will calculate once batches are logged'
              : dbStatus?.verified_handovers_count > 0
                ? `${knownDonationPct ?? kpis.donation_rate_pct}% of logged · ${dbStatus.verified_handovers_count} verified handovers`
                : knownDonationPct
                  ? `${knownDonationPct}% of ${knownDonationTotal.toLocaleString('en-US')} records with logged donation status`
                  : 'Donation_Made = Yes count'
          }
          footer={
            <div>
              <div className="mb-1.5 flex justify-between font-tech text-[11px] text-[#A2AD9B]">
                <span>Recovery share (all records)</span>
                <span className="tabular-nums text-[#E4E9DF]">
                  {kpis.total_records > 0 ? `${kpis.donation_rate_pct}%` : '—'}
                </span>
              </div>
              <AnimatedProgressBar
                percentage={kpis.total_records > 0 ? Number(kpis.donation_rate_pct) || 0 : 0}
                delay={0.1}
              />
            </div>
          }
        />
      </section>

      {/* Operational Priorities (Data-Derived) */}
      <section aria-labelledby="operational-priorities-heading" className="mb-8">
        <div className="mb-3.5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="operational-priorities-heading" className="text-lg font-semibold tracking-tight text-[#F5F7F2]">
              Operational Priorities
            </h2>
            <p className="text-[13px] text-[#A2AD9B]">
              Actionable opportunities computed directly from the active {kpis.total_records.toLocaleString('en-US')}-record dataset.
            </p>
          </div>
          <Link to="/analysis" className="font-tech text-xs text-[#B4EE2B] hover:underline">
            Explore all slices →
          </Link>
        </div>

        {operationalPriorities.length === 0 ? (
          <EmptyState
            title={
              kpis.total_records === 0
                ? dashboardDataScope === 'live'
                  ? 'No live logs yet'
                  : 'Operational priorities unavailable'
                : 'Not enough waste variance yet'
            }
            description={
              kpis.total_records === 0
                ? dashboardDataScope === 'live'
                  ? 'Log your first inventory batch (or switch back to With 2025 Baseline) to surface category hotspots and recovery gaps.'
                  : 'Dataset breakdown arrays are currently empty. Retry loading data to compute priorities.'
                : 'Log additional batches with waste quantities and reasons to unlock category hotspot and driver insights.'
            }
            action={
              dashboardDataScope === 'live' && (
                <button
                  type="button"
                  onClick={handleOpenCreateModal}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#B4EE2B] px-4 py-1.5 text-xs font-semibold text-[#070907] hover:bg-[#C8F75E]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Log Batch</span>
                </button>
              )
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {operationalPriorities.map((item) => (
              <SurfaceCard
                key={item.id}
                variant={item.severity === 'high' ? 'elevated' : 'primary'}
                interactive
                className={`flex h-full flex-col justify-between border-l-2 p-5 ${
                  item.severity === 'high'
                    ? 'border-l-[#EAB308]/70'
                    : item.severity === 'medium'
                      ? 'border-l-[#B4EE2B]/65'
                      : 'border-l-white/25'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <StatusPill
                      status={
                        item.severity === 'high' ? 'amber' : item.severity === 'medium' ? 'limeOutline' : 'neutral'
                      }
                    >
                      {item.tag}
                    </StatusPill>
                  </div>
                  <h3 className="mt-3 text-[15px] font-semibold leading-snug text-[#F5F7F2]">{item.title}</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#A9B3A1]">{item.evidence}</p>
                </div>

                <div className="mt-4 border-t border-white/[0.07] pt-3">
                  <Link
                    to={item.to}
                    className="group inline-flex items-center gap-1.5 font-tech text-xs font-medium text-[#B4EE2B] hover:underline"
                  >
                    <span>{item.actionLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                </div>
              </SurfaceCard>
            ))}
          </div>
        )}
      </section>

      {/* Primary Charts Row */}
      <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <MonthlyTrendChartCard
            monthlyTrend={monthly_trend}
            trendMetric={trendMetric}
            onTrendMetricChange={setTrendMetric}
            totalRecords={kpis.total_records}
            loadingDashboard={loadingDashboard}
            prefersReduced={prefersReduced}
          />
        </div>

        <div className="lg:col-span-5">
          <CategoryBreakdownChartCard
            byCategory={by_category}
            totalRecords={kpis.total_records}
            loadingDashboard={loadingDashboard}
            prefersReduced={prefersReduced}
            onSelectCategory={handleSelectCategory}
          />
        </div>
      </div>

      {/* Secondary Row: Business & Reasons + Donation Handovers & Saved Forecasts */}
      <SecondaryDashboardRow
        byBusiness={by_business}
        maxBusinessWaste={maxBusinessWaste}
        byReason={by_reason}
        recentHandovers={recentHandovers}
        recentPredictions={recentPredictions}
        apiStatus={apiStatus}
        busyRowId={busyRowId}
        onMarkHandoverDispatched={handleMarkHandoverDispatched}
        onOpenModalForPrediction={handleOpenPredictionModal}
        onDeletePrediction={handleDeletePrediction}
      />

      {/* Full-Width Inventory Activity Table */}
      <InventoryTableSection
        recentInventory={recent_inventory}
        liveInventoryCount={liveInventoryCount}
        baselineRecentCount={baselineRecentCount}
        dashboardDataScope={dashboardDataScope}
        metadata={metadata}
        apiStatus={apiStatus}
        busyRowId={busyRowId}
        onOpenCreate={handleOpenCreateModal}
        onOpenEdit={handleOpenEditModal}
        onToggleDonation={handleToggleDonation}
        onDeleteInventoryRow={handleDeleteInventoryRow}
      />

      {modalState.open && (
        <Suspense fallback={null}>
          <InventoryLogModal
            open={modalState.open}
            mode={modalState.mode}
            initialRecord={modalState.record}
            seedPrediction={modalState.seedPrediction}
            metadata={metadata}
            businesses={businesses}
            activeBusiness={activeBusiness}
            apiStatus={apiStatus}
            onClose={() => setModalState({ open: false, mode: 'create', record: null, seedPrediction: null })}
            onSave={handleModalSave}
          />
        </Suspense>
      )}
    </div>
  );
}
