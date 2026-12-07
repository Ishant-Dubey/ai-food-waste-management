/**
 * Client-side aggregator for Offline Snapshot Mode.
 * Lazy-loads the 8,000-record compact historical dataset only when offline filtering
 * or cross-slice comparison is requested, keeping initial Landing/Dashboard bundles lean.
 */

let datasetPromise = null;

async function loadOfflineDataset() {
  if (!datasetPromise) {
    datasetPromise = import('../data/offlineRecords.json').then((mod) => mod.default || mod);
  }
  return datasetPromise;
}

const MONTH_META = [
  { month: '2025-01', label: 'Jan' },
  { month: '2025-02', label: 'Feb' },
  { month: '2025-03', label: 'Mar' },
  { month: '2025-04', label: 'Apr' },
  { month: '2025-05', label: 'May' },
  { month: '2025-06', label: 'Jun' },
  { month: '2025-07', label: 'Jul' },
  { month: '2025-08', label: 'Aug' },
  { month: '2025-09', label: 'Sep' },
  { month: '2025-10', label: 'Oct' },
  { month: '2025-11', label: 'Nov' },
  { month: '2025-12', label: 'Dec' },
];

const WEEKDAY_META = [
  { weekday: 'Mon', full_day: 'Monday' },
  { weekday: 'Tue', full_day: 'Tuesday' },
  { weekday: 'Wed', full_day: 'Wednesday' },
  { weekday: 'Thu', full_day: 'Thursday' },
  { weekday: 'Fri', full_day: 'Friday' },
  { weekday: 'Sat', full_day: 'Saturday' },
  { weekday: 'Sun', full_day: 'Sunday' },
];

const TEMP_BANDS = ['< 0°C', '0–4°C', '4–10°C', '10–20°C', '> 20°C'];
const SHELF_BANDS = ['1–2 days', '3–4 days', '5–7 days', '8+ days'];

function getTempBandIdx(t) {
  if (t <= -900) return -1;
  if (t <= 0) return 0;
  if (t <= 4) return 1;
  if (t <= 10) return 2;
  if (t <= 20) return 3;
  return 4;
}

function getShelfBandIdx(s) {
  if (s < 0) return -1;
  if (s <= 2) return 0;
  if (s <= 4) return 1;
  if (s <= 7) return 2;
  return 3;
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

function round2(v) {
  return Math.round(v * 100) / 100;
}

function aggregateRowSlice(rows, dicts) {
  const totalRecords = rows.length;
  if (totalRecords === 0) {
    return {
      kpis: {
        total_records: 0,
        total_waste_kg: 0,
        avg_waste_kg: 0,
        total_purchase_kg: 0,
        waste_rate_pct: 0,
        donations_recorded: 0,
        donation_rate_pct: 0,
        avg_shelf_life_days: 0,
      },
      monthly_trend: [],
      by_category: [],
      by_business: [],
      by_reason: [],
      by_weather: [],
      by_promotion: [],
      by_weekday: [],
      by_temp_band: [],
      by_shelf_life: [],
      category_reasons: {},
      tier_donation_stats: [],
    };
  }

  let totalWaste = 0;
  let totalPurchase = 0;
  let donationsCount = 0;
  let shelfSum = 0;
  let shelfCount = 0;

  const monthly = MONTH_META.map((m) => ({
    ...m,
    records: 0,
    total_waste: 0,
    total_purchase: 0,
    donations: 0,
  }));
  const weekday = WEEKDAY_META.map((w) => ({ ...w, records: 0, total_waste: 0 }));
  const cats = dicts.c.map((name) => ({
    category: name,
    records: 0,
    total_waste: 0,
    total_purchase: 0,
    shelfSum: 0,
    shelfCount: 0,
    tempSum: 0,
    tempCount: 0,
    donations: 0,
    reasons: {},
  }));
  const biz = dicts.b.map((name) => ({
    business_type: name,
    records: 0,
    total_waste: 0,
    total_purchase: 0,
    donations: 0,
  }));
  const reasons = dicts.r.map((name) => ({ reason: name, count: 0, total_waste: 0 }));
  const weather = dicts.w
    .filter((w) => w !== 'Unknown')
    .map((name) => ({ weather: name, records: 0, total_waste: 0 }));
  const promo = dicts.p.map((name) => ({ promotion: name, records: 0, total_waste: 0 }));
  const tempBands = TEMP_BANDS.map((band) => ({ band, records: 0, total_waste: 0 }));
  const shelfBands = SHELF_BANDS.map((band) => ({ band, records: 0, total_waste: 0 }));
  const tierStats = {
    High: { total: 0, known: 0, donated: 0 },
    Medium: { total: 0, known: 0, donated: 0 },
    Low: { total: 0, known: 0, donated: 0 },
  };

  for (let i = 0; i < totalRecords; i++) {
    const [bIdx, cIdx, wIdx, pIdx, lIdx, rIdx, dIdx, mIdx, wdIdx, pq, wq, sl, st] = rows[i];
    const isDon = dIdx === 1 ? 1 : 0;

    totalWaste += wq;
    totalPurchase += pq;
    donationsCount += isDon;
    if (sl >= 0) {
      shelfSum += sl;
      shelfCount += 1;
    }

    const m = monthly[mIdx];
    m.records += 1;
    m.total_waste += wq;
    m.total_purchase += pq;
    m.donations += isDon;

    const wd = weekday[wdIdx];
    wd.records += 1;
    wd.total_waste += wq;

    const c = cats[cIdx];
    c.records += 1;
    c.total_waste += wq;
    c.total_purchase += pq;
    c.donations += isDon;
    if (sl >= 0) {
      c.shelfSum += sl;
      c.shelfCount += 1;
    }
    if (st > -900) {
      c.tempSum += st;
      c.tempCount += 1;
    }
    const rName = dicts.r[rIdx];
    if (!c.reasons[rName]) c.reasons[rName] = { reason: rName, count: 0, total_waste: 0 };
    c.reasons[rName].count += 1;
    c.reasons[rName].total_waste += wq;

    const b = biz[bIdx];
    b.records += 1;
    b.total_waste += wq;
    b.total_purchase += pq;
    b.donations += isDon;

    reasons[rIdx].count += 1;
    reasons[rIdx].total_waste += wq;

    if (wIdx < 4) {
      weather[wIdx].records += 1;
      weather[wIdx].total_waste += wq;
    }

    promo[pIdx].records += 1;
    promo[pIdx].total_waste += wq;

    const tb = getTempBandIdx(st);
    if (tb >= 0) {
      tempBands[tb].records += 1;
      tempBands[tb].total_waste += wq;
    }

    const sb = getShelfBandIdx(sl);
    if (sb >= 0) {
      shelfBands[sb].records += 1;
      shelfBands[sb].total_waste += wq;
    }

    const tierLabel = dicts.l[lIdx];
    if (tierStats[tierLabel]) {
      tierStats[tierLabel].total += 1;
      if (dIdx === 0 || dIdx === 1) {
        tierStats[tierLabel].known += 1;
        if (dIdx === 1) tierStats[tierLabel].donated += 1;
      }
    }
  }

  const categoryReasons = {};
  const byCategory = cats
    .filter((c) => c.records > 0)
    .map((c) => {
      categoryReasons[c.category] = Object.values(c.reasons)
        .sort((a, b) => b.total_waste - a.total_waste)
        .map((rr) => ({
          reason: rr.reason,
          count: rr.count,
          total_waste: round1(rr.total_waste),
          share_of_waste_pct: c.total_waste > 0 ? round1((rr.total_waste / c.total_waste) * 100) : 0,
        }));

      return {
        category: c.category,
        records: c.records,
        total_waste: round1(c.total_waste),
        avg_waste: round2(c.total_waste / c.records),
        total_purchase: round1(c.total_purchase),
        waste_rate_pct: c.total_purchase > 0 ? round2((c.total_waste / c.total_purchase) * 100) : 0,
        avg_shelf_life: c.shelfCount > 0 ? round2(c.shelfSum / c.shelfCount) : 0,
        avg_temp: c.tempCount > 0 ? round1(c.tempSum / c.tempCount) : 0,
        donations: c.donations,
        donation_rate_pct: round1((c.donations / c.records) * 100),
      };
    })
    .sort((a, b) => b.total_waste - a.total_waste);

  return {
    kpis: {
      total_records: totalRecords,
      total_waste_kg: round1(totalWaste),
      avg_waste_kg: round2(totalWaste / totalRecords),
      total_purchase_kg: round1(totalPurchase),
      waste_rate_pct: totalPurchase > 0 ? round2((totalWaste / totalPurchase) * 100) : 0,
      donations_recorded: donationsCount,
      donation_rate_pct: round2((donationsCount / totalRecords) * 100),
      avg_shelf_life_days: shelfCount > 0 ? round2(shelfSum / shelfCount) : 0,
    },
    monthly_trend: monthly
      .filter((m) => m.records > 0)
      .map((m) => ({
        month: m.month,
        label: m.label,
        records: m.records,
        total_waste: round1(m.total_waste),
        avg_waste: round2(m.total_waste / m.records),
        total_purchase: round1(m.total_purchase),
        donations: m.donations,
        waste_rate_pct: m.total_purchase > 0 ? round2((m.total_waste / m.total_purchase) * 100) : 0,
      })),
    by_category: byCategory,
    by_business: biz
      .filter((b) => b.records > 0)
      .map((b) => ({
        business_type: b.business_type,
        records: b.records,
        total_waste: round1(b.total_waste),
        avg_waste: round2(b.total_waste / b.records),
        total_purchase: round1(b.total_purchase),
        waste_rate_pct: b.total_purchase > 0 ? round2((b.total_waste / b.total_purchase) * 100) : 0,
        donations: b.donations,
        donation_rate_pct: round1((b.donations / b.records) * 100),
      }))
      .sort((a, b) => b.total_waste - a.total_waste),
    by_reason: reasons
      .filter((r) => r.count > 0)
      .map((r) => ({
        reason: r.reason,
        count: r.count,
        total_waste: round1(r.total_waste),
        avg_waste: round2(r.total_waste / r.count),
        share_of_waste_pct: totalWaste > 0 ? round1((r.total_waste / totalWaste) * 100) : 0,
      }))
      .sort((a, b) => b.total_waste - a.total_waste),
    by_weather: weather
      .filter((w) => w.records > 0)
      .map((w) => ({
        weather: w.weather,
        records: w.records,
        total_waste: round1(w.total_waste),
        avg_waste: round2(w.total_waste / w.records),
      }))
      .sort((a, b) => b.avg_waste - a.avg_waste),
    by_promotion: promo
      .filter((p) => p.records > 0)
      .map((p) => ({
        promotion: p.promotion,
        records: p.records,
        total_waste: round1(p.total_waste),
        avg_waste: round2(p.total_waste / p.records),
      })),
    by_weekday: weekday
      .filter((w) => w.records > 0)
      .map((w) => ({
        weekday: w.weekday,
        full_day: w.full_day,
        records: w.records,
        total_waste: round1(w.total_waste),
        avg_waste: round2(w.total_waste / w.records),
      })),
    by_temp_band: tempBands.map((t) => ({
      band: t.band,
      records: t.records,
      avg_waste: t.records > 0 ? round2(t.total_waste / t.records) : 0,
      total_waste: round1(t.total_waste),
    })),
    by_shelf_life: shelfBands.map((s) => ({
      band: s.band,
      records: s.records,
      avg_waste: s.records > 0 ? round2(s.total_waste / s.records) : 0,
      total_waste: round1(s.total_waste),
    })),
    category_reasons: categoryReasons,
    tier_donation_stats: ['High', 'Medium', 'Low'].map((tier) => {
      const s = tierStats[tier];
      return {
        tier,
        total_records: s.total,
        known_status_records: s.known,
        donated_records: s.donated,
        pct_of_known: s.known > 0 ? round1((s.donated / s.known) * 100) : 0,
        pct_of_all: s.total > 0 ? round1((s.donated / s.total) * 100) : 0,
      };
    }),
  };
}

function filterCompactRows(dataset, filters = {}, extra = {}) {
  const { dicts, rows } = dataset;
  const bTarget = filters.business_type && filters.business_type !== 'All' ? dicts.b.indexOf(filters.business_type) : -1;
  const cTarget = filters.food_category && filters.food_category !== 'All' ? dicts.c.indexOf(filters.food_category) : -1;
  const wTarget = filters.weather && filters.weather !== 'All' ? dicts.w.indexOf(filters.weather) : -1;
  const pTarget = filters.promotion && filters.promotion !== 'All' ? dicts.p.indexOf(filters.promotion) : -1;
  const lTarget = filters.waste_level && filters.waste_level !== 'All' ? dicts.l.indexOf(filters.waste_level) : -1;

  return rows.filter((row) => {
    if (bTarget >= 0 && row[0] !== bTarget) return false;
    if (cTarget >= 0 && row[1] !== cTarget) return false;
    if (wTarget >= 0 && row[2] !== wTarget) return false;
    if (pTarget >= 0 && row[3] !== pTarget) return false;
    if (lTarget >= 0 && row[4] !== lTarget) return false;
    if (extra.halfYear === 'H1' && row[7] > 5) return false;
    if (extra.halfYear === 'H2' && row[7] < 6) return false;
    if (typeof extra.monthIndex === 'number' && row[7] !== extra.monthIndex) return false;
    return true;
  });
}

export async function computeOfflineAnalytics(filters = {}) {
  const dataset = await loadOfflineDataset();
  const filtered = filterCompactRows(dataset, filters);
  return {
    filters: {
      business_type: filters.business_type || 'All',
      food_category: filters.food_category || 'All',
      weather: filters.weather || 'All',
      promotion: filters.promotion || 'All',
      waste_level: filters.waste_level || 'All',
    },
    ...aggregateRowSlice(filtered, dataset.dicts),
  };
}

export async function computeTimePeriodComparison(filters = {}, periodA = 'H1', periodB = 'H2') {
  const dataset = await loadOfflineDataset();
  const resolveExtra = (p) => {
    if (p === 'H1' || p === 'H2') return { halfYear: p };
    const idx = MONTH_META.findIndex((m) => m.label === p);
    return idx >= 0 ? { monthIndex: idx } : {};
  };

  const rowsA = filterCompactRows(dataset, filters, resolveExtra(periodA));
  const rowsB = filterCompactRows(dataset, filters, resolveExtra(periodB));
  return {
    a: aggregateRowSlice(rowsA, dataset.dicts).kpis,
    b: aggregateRowSlice(rowsB, dataset.dicts).kpis,
  };
}
