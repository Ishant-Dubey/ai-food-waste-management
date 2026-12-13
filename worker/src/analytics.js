import recordsData from './data/records.json';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const BASELINE_MONTHS = MONTH_NAMES.map((_, i) => `2025-${String(i + 1).padStart(2, '0')}`);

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

const round1 = (v) => Math.round(v * 10) / 10;
const round2 = (v) => Math.round(v * 100) / 100;

function formatMonthLabel(monthKey) {
  const [year = '', mStr = ''] = String(monthKey).split('-');
  const idx = Number(mStr) - 1;
  const base = MONTH_NAMES[idx] || monthKey;
  return year === '2025' ? base : `${base} '${year.slice(2)}`;
}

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

function getDateIndices(dateStr) {
  const monthKey = String(dateStr || '').slice(0, 7) || '2025-01';
  const dt = new Date(`${dateStr}T00:00:00Z`);
  const wdIdx = Number.isNaN(dt.getTime()) ? 0 : (dt.getUTCDay() + 6) % 7;
  return { monthKey, wdIdx };
}

function aggregateRowSlice(rows, dicts, liveLogs = []) {
  const totalRecords = rows.length + liveLogs.length;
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

  const monthlyMap = new Map();
  const getMonthBucket = (monthKey) => {
    let bucket = monthlyMap.get(monthKey);
    if (!bucket) {
      bucket = {
        month: monthKey,
        label: formatMonthLabel(monthKey),
        records: 0,
        total_waste: 0,
        total_purchase: 0,
        donations: 0,
      };
      monthlyMap.set(monthKey, bucket);
    }
    return bucket;
  };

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

  const accumulate = (bIdx, cIdx, wIdx, pIdx, lIdx, rIdx, dIdx, monthKey, wdIdx, pq, wq, sl, st) => {
    const isDon = dIdx === 1 ? 1 : 0;

    totalWaste += wq;
    totalPurchase += pq;
    donationsCount += isDon;
    if (sl >= 0) {
      shelfSum += sl;
      shelfCount += 1;
    }

    const m = getMonthBucket(monthKey);
    m.records += 1;
    m.total_waste += wq;
    m.total_purchase += pq;
    m.donations += isDon;

    const wd = weekday[wdIdx];
    if (wd) {
      wd.records += 1;
      wd.total_waste += wq;
    }

    const c = cats[cIdx];
    if (c) {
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
      const rName = dicts.r[rIdx] || 'Overproduction';
      if (!c.reasons[rName]) c.reasons[rName] = { reason: rName, count: 0, total_waste: 0 };
      c.reasons[rName].count += 1;
      c.reasons[rName].total_waste += wq;
    }

    const b = biz[bIdx];
    if (b) {
      b.records += 1;
      b.total_waste += wq;
      b.total_purchase += pq;
      b.donations += isDon;
    }

    if (rIdx >= 0 && reasons[rIdx]) {
      reasons[rIdx].count += 1;
      reasons[rIdx].total_waste += wq;
    }

    if (wIdx >= 0 && wIdx < weather.length) {
      weather[wIdx].records += 1;
      weather[wIdx].total_waste += wq;
    }

    if (pIdx >= 0 && promo[pIdx]) {
      promo[pIdx].records += 1;
      promo[pIdx].total_waste += wq;
    }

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
  };

  for (let i = 0; i < rows.length; i++) {
    const [bIdx, cIdx, wIdx, pIdx, lIdx, rIdx, dIdx, mIdx, wdIdx, pq, wq, sl, st] = rows[i];
    accumulate(bIdx, cIdx, wIdx, pIdx, lIdx, rIdx, dIdx, BASELINE_MONTHS[mIdx] || '2025-01', wdIdx, pq, wq, sl, st);
  }

  for (let i = 0; i < liveLogs.length; i++) {
    const row = liveLogs[i];
    const bIdx = dicts.b.indexOf(row.business_type);
    const cIdx = dicts.c.indexOf(row.food_category);
    const wIdx = dicts.w.indexOf(row.weather || 'Unknown');
    const pIdx = dicts.p.indexOf(row.promotion || 'No');
    const lIdx = dicts.l.indexOf(row.waste_level);
    const rIdx = dicts.r.indexOf(row.waste_reason || 'Overproduction');
    const dIdx = dicts.d.indexOf(row.donation_made || 'No');
    const { monthKey, wdIdx } = getDateIndices(row.date);
    const pq = Number(row.purchase_quantity) || 0;
    const wq = Number(row.waste_quantity) || 0;
    const sl = row.shelf_life_days === null || row.shelf_life_days === undefined ? -1 : Number(row.shelf_life_days);
    const st =
      row.storage_temperature === null || row.storage_temperature === undefined
        ? -999
        : Number(row.storage_temperature);

    accumulate(bIdx, cIdx, wIdx, pIdx, lIdx, rIdx >= 0 ? rIdx : 3, dIdx >= 0 ? dIdx : 0, monthKey, wdIdx, pq, wq, sl, st);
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

  const monthlyTrend = Array.from(monthlyMap.values())
    .filter((m) => m.records > 0)
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => ({
      month: m.month,
      label: m.label,
      records: m.records,
      total_waste: round1(m.total_waste),
      avg_waste: round2(m.total_waste / m.records),
      total_purchase: round1(m.total_purchase),
      donations: m.donations,
      waste_rate_pct: m.total_purchase > 0 ? round2((m.total_waste / m.total_purchase) * 100) : 0,
    }));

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
    monthly_trend: monthlyTrend,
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

/**
 * Filter the 8,000 compact baseline rows plus live D1 inventory logs and return KPI & chart aggregations.
 */
export function computeAnalytics(filters = {}, liveLogs = [], options = {}) {
  const includeBaseline = options.includeBaseline !== false;
  const { dicts, rows } = recordsData;
  const bTarget = filters.business_type && filters.business_type !== 'All' ? dicts.b.indexOf(filters.business_type) : -1;
  const cTarget = filters.food_category && filters.food_category !== 'All' ? dicts.c.indexOf(filters.food_category) : -1;
  const wTarget = filters.weather && filters.weather !== 'All' ? dicts.w.indexOf(filters.weather) : -1;
  const pTarget = filters.promotion && filters.promotion !== 'All' ? dicts.p.indexOf(filters.promotion) : -1;
  const lTarget = filters.waste_level && filters.waste_level !== 'All' ? dicts.l.indexOf(filters.waste_level) : -1;

  const filtered = includeBaseline
    ? rows.filter((row) => {
        if (bTarget >= 0 && row[0] !== bTarget) return false;
        if (cTarget >= 0 && row[1] !== cTarget) return false;
        if (wTarget >= 0 && row[2] !== wTarget) return false;
        if (pTarget >= 0 && row[3] !== pTarget) return false;
        if (lTarget >= 0 && row[4] !== lTarget) return false;
        return true;
      })
    : [];

  const filteredLive = Array.isArray(liveLogs)
    ? liveLogs.filter((row) => {
        if (filters.business_type && filters.business_type !== 'All' && row.business_type !== filters.business_type) {
          return false;
        }
        if (filters.food_category && filters.food_category !== 'All' && row.food_category !== filters.food_category) {
          return false;
        }
        if (filters.weather && filters.weather !== 'All' && row.weather !== filters.weather) {
          return false;
        }
        if (filters.promotion && filters.promotion !== 'All' && row.promotion !== filters.promotion) {
          return false;
        }
        if (filters.waste_level && filters.waste_level !== 'All' && row.waste_level !== filters.waste_level) {
          return false;
        }
        return true;
      })
    : [];

  return {
    filters: {
      business_type: filters.business_type || 'All',
      food_category: filters.food_category || 'All',
      weather: filters.weather || 'All',
      promotion: filters.promotion || 'All',
      waste_level: filters.waste_level || 'All',
    },
    ...aggregateRowSlice(filtered, dicts, filteredLive),
  };
}
