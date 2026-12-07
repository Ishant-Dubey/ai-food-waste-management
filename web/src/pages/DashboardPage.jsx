import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import { useAppState } from '../context/AppContext';
import { OfflineBanner } from '../components/OfflineBanner';
import { PageHeader } from '../components/PageHeader';
import { StatusPill } from '../components/StatusPill';
import { ChartTooltip } from '../components/ChartTooltip';
import { SurfaceCard } from '../components/shared/SurfaceCard';
import { KpiCard } from '../components/shared/KpiCard';
import { ChartCard } from '../components/shared/ChartCard';
import { EmptyState } from '../components/shared/StateBlocks';
import { computeOperationalPriorities, exportRowsToCsv } from '../lib/workflow';

const PAGE_SIZE = 10;

export function DashboardPage() {
  const navigate = useNavigate();
  const { dashboardData, recentPredictions, loadingDashboard, metadata } = useAppState();
  const {
    kpis,
    monthly_trend = [],
    by_category = [],
    by_business = [],
    by_reason = [],
    recent_inventory = [],
    tier_donation_stats = [],
  } = dashboardData;

  const [trendMetric, setTrendMetric] = useState('total_waste');
  const [hoveredMonth, setHoveredMonth] = useState(null);

  // Inventory table controls
  const [searchQuery, setSearchQuery] = useState('');
  const [bizFilter, setBizFilter] = useState('All');
  const [catFilter, setCatFilter] = useState('All');
  const [tierFilter, setTierFilter] = useState('All');
  const [donationFilter, setDonationFilter] = useState('All');
  const [sortConfig, setSortConfig] = useState({ key: 'date', dir: 'desc' });
  const [currentPage, setCurrentPage] = useState(1);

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

  const meanTrendValue = useMemo(() => {
    if (!monthly_trend.length) return 0;
    const avg = monthly_trend.reduce((acc, m) => acc + (Number(m[trendMetric]) || 0), 0) / monthly_trend.length;
    return Number(avg.toFixed(trendMetric === 'total_waste' ? 0 : 2));
  }, [monthly_trend, trendMetric]);

  const maxMonthWaste = useMemo(
    () => Math.max(...monthly_trend.map((m) => Number(m.total_waste) || 0), 1),
    [monthly_trend]
  );
  const maxBusinessWaste = useMemo(
    () => Math.max(...by_business.map((b) => Number(b.total_waste) || 0), 1),
    [by_business]
  );

  const operationalPriorities = useMemo(() => computeOperationalPriorities(dashboardData), [dashboardData]);

  // Filtered & sorted inventory rows
  const filteredInventory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = (recent_inventory || []).filter((row) => {
      if (bizFilter !== 'All' && row.business_type !== bizFilter) return false;
      if (catFilter !== 'All' && row.food_category !== catFilter) return false;
      if (tierFilter !== 'All' && row.waste_level !== tierFilter) return false;
      if (donationFilter !== 'All' && row.donation_made !== donationFilter) return false;
      if (q) {
        const hay = `${row.id} ${row.date} ${row.business_type} ${row.food_category} ${row.waste_reason} ${row.waste_level}`.toLowerCase();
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
      return va.localeCompare(vb) * mult;
    });

    return sorted;
  }, [recent_inventory, searchQuery, bizFilter, catFilter, tierFilter, donationFilter, sortConfig]);

  const totalPages = Math.max(1, Math.ceil(filteredInventory.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pagedInventory = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredInventory.slice(start, start + PAGE_SIZE);
  }, [filteredInventory, safePage]);

  const hasTableFilters =
    searchQuery.trim() !== '' ||
    bizFilter !== 'All' ||
    catFilter !== 'All' ||
    tierFilter !== 'All' ||
    donationFilter !== 'All';

  const resetTableFilters = () => {
    setSearchQuery('');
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

  const wasteTone = (level) => {
    if (level === 'High') return 'coral';
    if (level === 'Medium') return 'amber';
    return 'neutral';
  };

  const sortIcon = (key) => {
    if (sortConfig.key !== key) return <ArrowUpDown className="h-3 w-3 opacity-50" aria-hidden="true" />;
    return sortConfig.dir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-[#C6FA32]" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[#C6FA32]" aria-hidden="true" />
    );
  };

  const selectClass =
    'min-h-[38px] rounded-lg border border-white/14 bg-[#0C0F08] px-3 py-1.5 font-tech text-xs text-[#F4F6EF] transition-colors hover:border-white/28 focus:border-[#C6FA32]';

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <OfflineBanner contextLabel="Displaying verified 2025 dataset snapshot" />

      <PageHeader
        eyebrow="Operational Intelligence"
        title="Food Waste"
        accent="Dashboard"
        description={`Aggregated inventory metrics across ${kpis.total_records.toLocaleString('en-US')} records (Jan–Dec 2025) and session SVR predictions.`}
        rightSlot={
          <>
            <Link
              to="/analysis"
              className="inline-flex min-h-[40px] items-center rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 font-tech text-xs text-[#E4E9DC] transition-colors hover:border-[#C6FA32]/50 hover:text-[#C6FA32]"
            >
              Deep Analysis
            </Link>
            <Link
              to="/predict"
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#C6FA32] px-5 py-2 text-xs font-semibold text-[#080A07] transition-colors hover:bg-[#D4FC65]"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              New Prediction
            </Link>
          </>
        }
      />

      {/* 4 Standardized KPI Cards */}
      <section aria-label="Key performance indicators" className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Total Recorded Waste"
          value={kpis.total_waste_kg.toLocaleString('en-US')}
          unit="kg"
          badge={`${kpis.waste_rate_pct}% of purchased`}
          scope={`Historical dataset · ${kpis.total_records.toLocaleString('en-US')} records (2025)`}
          detail={
            hoveredMonth
              ? `${hoveredMonth.label} 2025: ${hoveredMonth.total_waste.toLocaleString('en-US')} kg (${hoveredMonth.records} logs)`
              : `Out of ${kpis.total_purchase_kg.toLocaleString('en-US')} kg total procured`
          }
          footer={
            <div
              onMouseLeave={() => setHoveredMonth(null)}
              className="flex h-6 items-end gap-1"
              role="group"
              aria-label="Monthly total waste breakdown across Jan to Dec 2025"
            >
              {monthly_trend.slice(0, 12).map((m) => {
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
                      isHovered
                        ? 'bg-[#D4FC65]'
                        : isPeak
                          ? 'bg-[#C6FA32]'
                          : 'bg-white/[0.18] hover:bg-[#C6FA32]/60'
                    }`}
                  />
                );
              })}
            </div>
          }
        />

        <KpiCard
          label="Mean Waste / Record"
          value={kpis.avg_waste_kg.toFixed(2)}
          unit="kg"
          badge={`n = ${kpis.total_records.toLocaleString('en-US')}`}
          scope="Mean across all logged inventory events"
          detail={`Mean shelf life across records: ${kpis.avg_shelf_life_days} days`}
          footer={
            <div>
              <div className="mb-1.5 flex justify-between font-tech text-[11px] text-[#9CA590]">
                <span>Mean shelf-life window</span>
                <span className="tabular-nums text-[#E4E9DC]">{kpis.avg_shelf_life_days} / 14d max</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-[#8C9580]"
                  style={{ width: `${Math.min(100, (kpis.avg_shelf_life_days / 14) * 100)}%` }}
                />
              </div>
            </div>
          }
        />

        <KpiCard
          accent
          label="Primary Waste Hotspot"
          value={topCategory?.category ?? 'Prepared Food'}
          badge={`${topCategorySharePct}% of total`}
          scope={
            topCategory
              ? `${topCategory.total_waste.toLocaleString('en-US')} kg across ${topCategory.records.toLocaleString('en-US')} logs`
              : 'Category benchmark'
          }
          detail={
            topCategory
              ? `${topCategory.avg_waste} kg/record avg · ${topCategory.avg_shelf_life}d avg shelf life`
              : ''
          }
          action={
            topCategory && (
              <Link
                to={`/analysis?food_category=${encodeURIComponent(topCategory.category)}`}
                className="group inline-flex items-center gap-1.5 font-tech text-xs font-medium text-[#C6FA32] hover:underline"
              >
                <span>Inspect {topCategory.category} in Analysis</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            )
          }
        />

        <KpiCard
          label="Donations Logged"
          value={kpis.donations_recorded.toLocaleString('en-US')}
          unit="batches"
          badge={`${kpis.donation_rate_pct}% of all rows`}
          scope={`1,056 / ${kpis.total_records.toLocaleString('en-US')} total records (2025)`}
          detail={
            knownDonationPct
              ? `${knownDonationPct}% of ${knownDonationTotal.toLocaleString('en-US')} records with logged donation status`
              : 'Historical Donation_Made = Yes count'
          }
          footer={
            <div>
              <div className="mb-1.5 flex justify-between font-tech text-[11px] text-[#9CA590]">
                <span>Recovery share (all records)</span>
                <span className="tabular-nums text-[#E4E9DC]">{kpis.donation_rate_pct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-[#C6FA32]"
                  style={{ width: `${Math.min(100, Number(kpis.donation_rate_pct) || 0)}%` }}
                />
              </div>
            </div>
          }
        />
      </section>

      {/* Operational Priorities (Data-Derived) */}
      <section aria-labelledby="operational-priorities-heading" className="mb-8">
        <div className="mb-3.5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="operational-priorities-heading" className="text-lg font-semibold tracking-tight text-[#F4F6EF]">
              Operational Priorities
            </h2>
            <p className="text-[13px] text-[#9CA590]">
              Actionable opportunities computed directly from the active {kpis.total_records.toLocaleString('en-US')}-record dataset.
            </p>
          </div>
          <Link to="/analysis" className="font-tech text-xs text-[#C6FA32] hover:underline">
            Explore all slices →
          </Link>
        </div>

        {operationalPriorities.length === 0 ? (
          <EmptyState
            title="Operational priorities unavailable"
            description="Dataset breakdown arrays are currently empty. Retry loading data to compute priorities."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {operationalPriorities.map((item) => (
              <SurfaceCard
                key={item.id}
                variant={item.severity === 'high' ? 'elevated' : 'primary'}
                interactive
                className="flex flex-col justify-between p-5"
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
                  <h3 className="mt-3 text-[15px] font-semibold leading-snug text-[#F4F6EF]">{item.title}</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#A3AC97]">{item.evidence}</p>
                </div>

                <div className="mt-4 border-t border-white/[0.07] pt-3">
                  <Link
                    to={item.to}
                    className="group inline-flex items-center gap-1.5 font-tech text-xs font-medium text-[#C6FA32] hover:underline"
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
          <ChartCard
            title="Monthly Food Waste Trend"
            subtitle={
              trendMetric === 'total_waste'
                ? 'Sum of recorded waste (kg) per month with 12-month mean reference line'
                : 'Mean waste per inventory record (kg) across 12 calendar months'
            }
            unit={trendMetric === 'total_waste' ? 'Total kg' : 'Mean kg/record'}
            sampleCount={kpis.total_records}
            loading={loadingDashboard && monthly_trend.length === 0}
            isEmpty={monthly_trend.length === 0}
            tableCaption="Monthly food waste totals, averages, and record counts across 2025"
            tableColumns={[
              { key: 'label', label: 'Month' },
              { key: 'records', label: 'Records', align: 'right', render: (r) => r.records.toLocaleString('en-US') },
              { key: 'total_waste', label: 'Total (kg)', align: 'right', render: (r) => r.total_waste.toLocaleString('en-US') },
              { key: 'avg_waste', label: 'Mean (kg)', align: 'right', render: (r) => r.avg_waste.toFixed(2) },
            ]}
            tableRows={monthly_trend}
            headerRight={
              <div
                role="group"
                aria-label="Monthly trend metric"
                className="inline-flex rounded-full border border-white/12 bg-[#0A0C08] p-0.5 font-tech text-[11px]"
              >
                {[
                  { key: 'total_waste', label: 'Total kg' },
                  { key: 'avg_waste', label: 'Mean kg' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={trendMetric === opt.key}
                    onClick={() => setTrendMetric(opt.key)}
                    className={`rounded-full px-2.5 py-1 transition-colors ${
                      trendMetric === opt.key
                        ? 'bg-[#C6FA32] font-semibold text-[#080A07]'
                        : 'text-[#9CA590] hover:text-[#F4F6EF]'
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
                    Peak month: <strong className="text-[#C6FA32]">{peakMonth.label}</strong> (
                    {peakMonth[trendMetric].toLocaleString('en-US')} kg · {peakMonth.records} logs)
                  </span>
                  <span className="text-[#9CA590]">
                    12-mo mean: {meanTrendValue.toLocaleString('en-US')} kg
                  </span>
                </div>
              )
            }
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthly_trend} margin={{ top: 10, right: 14, left: 0, bottom: 4 }}>
                  <defs>
                    <linearGradient id="dashAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#C6FA32" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#C6FA32" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    minTickGap={12}
                    tick={{ fill: '#9CA590', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                    axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#9CA590', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                    axisLine={false}
                    tickLine={false}
                    width={48}
                  />
                  {meanTrendValue > 0 && (
                    <ReferenceLine
                      y={meanTrendValue}
                      stroke="rgba(198, 250, 50, 0.45)"
                      strokeDasharray="4 4"
                    />
                  )}
                  <Tooltip
                    content={<ChartTooltip />}
                    cursor={{ stroke: 'rgba(198, 250, 50, 0.35)', strokeWidth: 1, strokeDasharray: '3 3' }}
                  />
                  <Area
                    type="monotone"
                    dataKey={trendMetric}
                    name={trendMetric === 'total_waste' ? 'Total Waste' : 'Mean Waste / Record'}
                    stroke="#C6FA32"
                    strokeWidth={2.2}
                    fill="url(#dashAreaFill)"
                    isAnimationActive={false}
                    activeDot={{ r: 5, fill: '#C6FA32', stroke: '#080A07', strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>
        </div>

        <div className="lg:col-span-5">
          <ChartCard
            title="Waste by Food Category"
            subtitle="Total waste volume (kg); lime highlights top hotspot. Click a category to open Analysis."
            unit="Total kg"
            sampleCount={kpis.total_records}
            loading={loadingDashboard && by_category.length === 0}
            isEmpty={by_category.length === 0}
            tableCaption="Food waste totals, mean per record, and sample sizes by food category"
            tableColumns={[
              { key: 'category', label: 'Category' },
              { key: 'records', label: 'Logs', align: 'right', render: (r) => r.records.toLocaleString('en-US') },
              { key: 'total_waste', label: 'Total (kg)', align: 'right', render: (r) => r.total_waste.toLocaleString('en-US') },
              { key: 'avg_waste', label: 'Mean (kg)', align: 'right', render: (r) => r.avg_waste.toFixed(2) },
            ]}
            tableRows={by_category}
            footer={
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 font-tech text-[11px] text-[#9CA590]">Open in Analysis:</span>
                {by_category.map((cat) => (
                  <Link
                    key={cat.category}
                    to={`/analysis?food_category=${encodeURIComponent(cat.category)}`}
                    className="rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-0.5 font-tech text-[11px] text-[#D7DDD0] transition-colors hover:border-[#C6FA32]/50 hover:text-[#C6FA32]"
                  >
                    {cat.category}
                  </Link>
                ))}
              </div>
            }
          >
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={by_category} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fill: '#9CA590', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                    axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={102}
                    tick={{ fill: '#E4E9DC', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }} />
                  <Bar
                    dataKey="total_waste"
                    name="Total Waste"
                    radius={[0, 4, 4, 0]}
                    barSize={18}
                    isAnimationActive={false}
                    className="cursor-pointer"
                    onClick={(entry) => {
                      if (entry?.category) {
                        navigate(`/analysis?food_category=${encodeURIComponent(entry.category)}`);
                      }
                    }}
                  >
                    {by_category.map((entry, idx) => (
                      <Cell key={entry.category} fill={idx === 0 ? '#C6FA32' : '#5E6B50'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>
        </div>
      </div>

      {/* Secondary Row: Business & Reasons + Recent Inventory Table */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <SurfaceCard className="h-full space-y-6 p-5">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold tracking-tight text-[#F4F6EF]">Waste by Business Type</h2>
                  <p className="mt-0.5 text-[13px] text-[#9CA590]">
                    Total volume (kg) vs mean waste per record; click to filter Analysis
                  </p>
                </div>
                <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-tech text-[11px] text-[#9CA590]">
                  kg
                </span>
              </div>

              {by_business.length === 0 ? (
                <EmptyState className="mt-4" title="No facility breakdown available" />
              ) : (
                <div className="mt-4 space-y-2.5">
                  {by_business.map((biz, idx) => {
                    const pct = Math.max(8, Math.round((biz.total_waste / maxBusinessWaste) * 100));
                    return (
                      <Link
                        key={biz.business_type}
                        to={`/analysis?business_type=${encodeURIComponent(biz.business_type)}`}
                        className="group block rounded-xl border border-white/[0.07] bg-[#0C0F08] p-3.5 transition-colors hover:border-[#C6FA32]/35"
                      >
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <div>
                            <div className="font-medium text-[#F4F6EF] transition-colors group-hover:text-[#C6FA32]">
                              {biz.business_type}
                            </div>
                            <div className="font-tech text-[11.5px] text-[#9CA590]">
                              n = {biz.records.toLocaleString('en-US')} records · {biz.waste_rate_pct}% waste rate
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-tech text-xs font-medium tabular-nums text-[#F4F6EF]">
                              {biz.total_waste.toLocaleString('en-US')} kg total
                            </div>
                            <div className="font-tech text-[11.5px] tabular-nums text-[#9CA590]">
                              {biz.avg_waste.toFixed(2)} kg avg
                            </div>
                          </div>
                        </div>
                        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                          <div
                            className={`h-full rounded-full ${idx === 0 ? 'bg-[#C6FA32]' : 'bg-[#6A755C]'}`}
                            style={{ width: `${pct}%` }}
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
                <h3 className="text-sm font-semibold text-[#F4F6EF]">Recorded Waste Reasons</h3>
                <span className="font-tech text-[11px] text-[#9CA590]">Share of wasted kg</span>
              </div>
              <div className="mt-3 space-y-3">
                {by_reason
                  .filter((r) => r.reason !== 'No Waste')
                  .map((r, idx) => (
                    <div key={r.reason}>
                      <div className="mb-1 flex flex-wrap justify-between gap-2 font-tech text-[12px]">
                        <span className="text-[#E4E9DC]">
                          {r.reason}{' '}
                          <span className="text-[#8C9580]">(n = {r.count.toLocaleString('en-US')})</span>
                        </span>
                        <span className="tabular-nums text-[#D7DDD0]">
                          {r.total_waste.toLocaleString('en-US')} kg ({r.share_of_waste_pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                        <div
                          className={`h-full rounded-full ${idx === 0 ? 'bg-[#C6FA32]' : 'bg-[#6A755C]'}`}
                          style={{ width: `${Math.max(3, r.share_of_waste_pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </SurfaceCard>
        </div>

        <div className="min-w-0 lg:col-span-7">
          <SurfaceCard className="h-full min-w-0 p-5">
            {recentPredictions.length > 0 && (
              <div className="mb-6 border-b border-white/[0.08] pb-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold tracking-tight text-[#F4F6EF]">
                      Session SVR Predictions
                    </h2>
                    <p className="text-[13px] text-[#9CA590]">
                      Live inferences generated during this session
                    </p>
                  </div>
                  <Link
                    to="/donations"
                    className="group inline-flex items-center gap-1 font-tech text-xs text-[#C6FA32] hover:underline"
                  >
                    Open Advisory{' '}
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                </div>

                <div className="space-y-2">
                  {recentPredictions.slice(0, 4).map((p) => (
                    <div
                      key={p.prediction_id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C6FA32]/25 bg-[#151B0E] px-3.5 py-2.5"
                    >
                      <div>
                        <div className="text-sm font-medium text-[#F4F6EF]">
                          {p.business_type} · {p.food_category}
                        </div>
                        <div className="font-tech text-[11.5px] text-[#9CA590]">
                          {p.prediction_date} · Order {p.purchase_quantity} kg · Demand {p.daily_demand} kg
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-tech text-sm font-semibold tabular-nums text-[#C6FA32]">
                          {p.predicted_waste_kg} kg
                        </span>
                        <StatusPill status={wasteTone(p.waste_level)}>{p.waste_level}</StatusPill>
                        <Link
                          to="/donations"
                          state={{ prediction: p }}
                          className="font-tech text-[11px] text-[#D7DDD0] underline-offset-2 hover:text-[#C6FA32] hover:underline"
                        >
                          Advisory
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-[#F4F6EF]">Recent Inventory Activity</h2>
                <p className="text-[13px] text-[#9CA590]">
                  Latest {recent_inventory.length} records from the 2025 dataset (Dec 26–31) · Showing{' '}
                  {filteredInventory.length} matching
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to="/predict"
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#C6FA32]/35 bg-[#C6FA32]/10 px-3.5 py-1.5 font-tech text-xs text-[#C6FA32] transition-colors hover:bg-[#C6FA32]/18"
                >
                  <span>Estimate batch</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={filteredInventory.length === 0}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-1.5 font-tech text-xs text-[#E4E9DC] transition-colors hover:border-[#C6FA32]/50 hover:text-[#C6FA32] disabled:pointer-events-none disabled:opacity-45"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Export CSV ({filteredInventory.length})</span>
                </button>
              </div>
            </div>

            {/* Search, Filter, & Reset Controls */}
            <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              <div className="relative sm:col-span-2 lg:col-span-2">
                <label htmlFor="inv-search" className="sr-only">
                  Search inventory records
                </label>
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8C9580]"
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
                  placeholder="Search ID, category, reason..."
                  className="min-h-[38px] w-full rounded-lg border border-white/14 bg-[#0C0F08] pr-3 pl-8 text-xs text-[#F4F6EF] placeholder:text-[#8C9580] focus:border-[#C6FA32]"
                />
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
                  className={`w-full ${selectClass}`}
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
                  className={`w-full ${selectClass}`}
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
                  className={`w-full ${selectClass}`}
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
                <span className="font-tech text-[11.5px] text-[#9CA590]">
                  Active filters applied ({filteredInventory.length} of {recent_inventory.length} rows)
                </span>
                <button
                  type="button"
                  onClick={resetTableFilters}
                  className="inline-flex items-center gap-1 font-tech text-xs text-[#C6FA32] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Reset filters</span>
                </button>
              </div>
            )}

            {filteredInventory.length === 0 ? (
              <EmptyState
                title="No inventory records match these filters"
                description="Try clearing your search query or switching category, business type, or status filters."
                action={
                  <button
                    type="button"
                    onClick={resetTableFilters}
                    className="rounded-full border border-[#C6FA32]/40 bg-[#C6FA32]/10 px-4 py-1.5 font-tech text-xs text-[#C6FA32] hover:bg-[#C6FA32]/20"
                  >
                    Clear filters
                  </button>
                }
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.08] font-tech text-[11px] uppercase tracking-wider text-[#9CA590]">
                        <th className="py-2.5 pr-3 font-medium">
                          <button
                            type="button"
                            onClick={() => handleSort('date')}
                            className="inline-flex items-center gap-1 hover:text-[#F4F6EF]"
                          >
                            <span>ID / Date</span>
                            {sortIcon('date')}
                          </button>
                        </th>
                        <th className="py-2.5 pr-3 font-medium">
                          <button
                            type="button"
                            onClick={() => handleSort('business_type')}
                            className="inline-flex items-center gap-1 hover:text-[#F4F6EF]"
                          >
                            <span>Business</span>
                            {sortIcon('business_type')}
                          </button>
                        </th>
                        <th className="py-2.5 pr-3 font-medium">
                          <button
                            type="button"
                            onClick={() => handleSort('food_category')}
                            className="inline-flex items-center gap-1 hover:text-[#F4F6EF]"
                          >
                            <span>Category</span>
                            {sortIcon('food_category')}
                          </button>
                        </th>
                        <th className="py-2.5 pr-3 text-right font-medium">
                          <button
                            type="button"
                            onClick={() => handleSort('purchase_quantity')}
                            className="inline-flex items-center justify-end gap-1 hover:text-[#F4F6EF]"
                          >
                            <span>Order (kg)</span>
                            {sortIcon('purchase_quantity')}
                          </button>
                        </th>
                        <th className="py-2.5 pr-3 text-right font-medium">
                          <button
                            type="button"
                            onClick={() => handleSort('waste_quantity')}
                            className="inline-flex items-center justify-end gap-1 hover:text-[#F4F6EF]"
                          >
                            <span>Waste (kg)</span>
                            {sortIcon('waste_quantity')}
                          </button>
                        </th>
                        <th className="py-2.5 pr-3 font-medium">Reason</th>
                        <th className="py-2.5 text-right font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {pagedInventory.map((row) => (
                        <tr
                          key={row.id}
                          className="transition-colors duration-150 hover:bg-white/[0.03]"
                        >
                          <td className="py-2.5 pr-3 font-tech">
                            <div className="text-[#E4E9DC]">{row.id}</div>
                            <div className="text-[11px] text-[#8C9580]">{row.date}</div>
                          </td>
                          <td className="py-2.5 pr-3 text-[#E4E9DC]">{row.business_type}</td>
                          <td className="py-2.5 pr-3 text-[#D7DDD0]">
                            <Link
                              to={`/analysis?food_category=${encodeURIComponent(row.food_category)}`}
                              className="hover:text-[#C6FA32] hover:underline"
                            >
                              {row.food_category}
                            </Link>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-tech tabular-nums text-[#D7DDD0]">
                            {row.purchase_quantity} kg
                          </td>
                          <td className="py-2.5 pr-3 text-right font-tech font-medium tabular-nums text-[#F4F6EF]">
                            {row.waste_quantity} kg
                          </td>
                          <td className="py-2.5 pr-3 text-[#9CA590]">{row.waste_reason}</td>
                          <td className="py-2.5 text-right">
                            {row.donation_made === 'Yes' ? (
                              <StatusPill status="lime">Donated</StatusPill>
                            ) : (
                              <StatusPill status={wasteTone(row.waste_level)}>{row.waste_level}</StatusPill>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-3 font-tech text-xs text-[#9CA590]">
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
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-white/14 bg-white/[0.04] px-3 py-1 text-xs text-[#E4E9DC] transition hover:border-[#C6FA32]/50 hover:text-[#C6FA32] disabled:pointer-events-none disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Prev</span>
                    </button>
                    <span className="tabular-nums text-[#D7DDD0]">
                      Page {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={safePage >= totalPages}
                      aria-label="Next table page"
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-white/14 bg-white/[0.04] px-3 py-1 text-xs text-[#E4E9DC] transition hover:border-[#C6FA32]/50 hover:text-[#C6FA32] disabled:pointer-events-none disabled:opacity-40"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </SurfaceCard>
        </div>
      </div>
    </div>
  );
}
