/**
 * Shared domain constants, URL workflow serializers, CSV export, and data-derived
 * operational insights used across Dashboard, Analysis, Predictor, and Advisory.
 */

export const CATEGORY_STORAGE_GUIDELINES = {
  Bakery: {
    idealTempRange: '18°C – 22°C',
    tempMin: 15.0,
    tempMax: 24.0,
    basis: 'Ambient dry-goods storage standard (low-moisture baked goods)',
    handlingNote: 'Keep in sealed moisture-barrier packaging away from heat sources to prevent staling.',
  },
  Dairy: {
    idealTempRange: '1°C – 4°C',
    tempMin: 0.0,
    tempMax: 4.5,
    basis: 'Standard refrigerated dairy cold-chain threshold (≤ 4°C)',
    handlingNote: 'Continuous cold-chain below 4°C required; verify seal integrity and use-by dates.',
  },
  Fruits: {
    idealTempRange: '4°C – 8°C',
    tempMin: 1.0,
    tempMax: 10.0,
    basis: 'Chilled produce storage window',
    handlingNote: 'Separate ethylene-producing fruits and inspect for bruising before packing.',
  },
  Meat: {
    idealTempRange: '0°C – 3°C',
    tempMin: -2.0,
    tempMax: 4.0,
    basis: 'High-risk perishable protein cold-chain threshold (≤ 4°C)',
    handlingNote: 'Highest cold-chain sensitivity; transfer only with insulated transport and verified temperature logs.',
  },
  'Prepared Food': {
    idealTempRange: '≤ 4°C chilled or ≥ 60°C hot-held',
    tempMin: 0.0,
    tempMax: 5.0,
    basis: 'Food-safety time/temperature control outside 5°C–60°C bacterial danger zone',
    handlingNote: 'Rapid-chill unserved trays within 2 hours or distribute same-day to avoid danger-zone spoilage (5°C–60°C).',
  },
  Vegetables: {
    idealTempRange: '2°C – 7°C',
    tempMin: 1.0,
    tempMax: 9.0,
    basis: 'Chilled produce storage window',
    handlingNote: 'Keep high-humidity greens crisp and rotate stock strictly via FEFO (First Expired, First Out).',
  },
};

export const WASTE_REASONS = ['Overproduction', 'Expired', 'Low Demand', 'Storage Issue', 'No Waste'];
export const DONATION_OPTIONS = ['No', 'Yes', 'Unknown'];

export function classifyWasteLevel(wasteKg, purchaseQty) {
  const waste = Number(wasteKg) || 0;
  const purchase = Number(purchaseQty) || 0;
  const ratio = purchase > 0 ? (waste / purchase) * 100 : 0;
  if (waste >= 12.0 || ratio >= 10.0) return 'High';
  if (waste >= 3.0 || ratio >= 3.5) return 'Medium';
  return 'Low';
}

export function isTemperatureWithinRuleBand(category, tempValue) {
  const num = Number(tempValue);
  if (Number.isNaN(num)) return false;
  const guide = CATEGORY_STORAGE_GUIDELINES[category];
  if (!guide) return false;
  if (category === 'Prepared Food' && num >= 60) return true;
  return num >= guide.tempMin && num <= guide.tempMax;
}

/**
 * Derive genuine, evidence-based operational priorities strictly from available dashboard aggregations.
 * Returns an empty list if required fields are absent (never fabricates conclusions).
 */
export function computeOperationalPriorities(dashboardData) {
  if (!dashboardData?.kpis || !dashboardData.kpis.total_records) return [];

  const priorities = [];
  const totalWaste = Number(dashboardData.kpis.total_waste_kg) || 0;
  const avgDonationRate = Number(dashboardData.kpis.donation_rate_pct) || 0;
  const categories = dashboardData.by_category || [];
  const businesses = dashboardData.by_business || [];
  const reasons = (dashboardData.by_reason || []).filter((r) => r.reason !== 'No Waste');
  const weather = dashboardData.by_weather || [];
  const months = dashboardData.monthly_trend || [];

  // 1. Highest waste concentration food category
  if (categories.length > 0 && totalWaste > 0) {
    const topCat = categories[0];
    const sharePct = ((topCat.total_waste / totalWaste) * 100).toFixed(1);
    priorities.push({
      id: 'top-category-hotspot',
      severity: 'high',
      tag: 'Category Hotspot',
      title: `${topCat.category} drives ${sharePct}% of recorded waste`,
      evidence: `${topCat.total_waste.toLocaleString('en-US')} kg across ${topCat.records.toLocaleString('en-US')} logs (${topCat.avg_waste} kg/record avg; ${topCat.avg_shelf_life}d avg shelf life).`,
      actionLabel: `Slice ${topCat.category} in Analysis`,
      to: `/analysis?food_category=${encodeURIComponent(topCat.category)}`,
    });
  }

  // 2. High-volume category with lower-than-average donation rate
  if (categories.length > 0) {
    const withRates = categories.map((c) => ({
      ...c,
      donPct: c.records > 0 ? (c.donations / c.records) * 100 : 0,
    }));
    const gapCandidate = withRates
      .filter((c) => c.total_waste > 0)
      .sort((a, b) => a.donPct - b.donPct)[0];

    if (gapCandidate && gapCandidate.donPct < avgDonationRate) {
      priorities.push({
        id: 'donation-recovery-gap',
        severity: 'medium',
        tag: 'Donation Review',
        title: `Lowest donation rate in ${gapCandidate.category} (${gapCandidate.donPct.toFixed(1)}%)`,
        evidence: `Only ${gapCandidate.donations.toLocaleString('en-US')} of ${gapCandidate.records.toLocaleString('en-US')} ${gapCandidate.category} records logged a donation vs ${avgDonationRate.toFixed(1)}% dataset average.`,
        actionLabel: 'Review Advisory Rules',
        to: `/donations?food_category=${encodeURIComponent(gapCandidate.category)}`,
      });
    }
  }

  // 3. Primary operational waste driver & weather sensitivity
  if (reasons.length > 0) {
    const topReason = reasons[0];
    const rainy = weather.find((w) => w.weather === 'Rainy');
    const sunny = weather.find((w) => w.weather === 'Sunny');
    const weatherContext =
      rainy && sunny
        ? ` Rainy days average ${rainy.avg_waste} kg/record (n=${rainy.records.toLocaleString('en-US')}) vs ${sunny.avg_waste} kg on Sunny days.`
        : '';

    priorities.push({
      id: 'primary-waste-driver',
      severity: 'high',
      tag: 'Procurement & Demand',
      title: `${topReason.reason} accounts for ${topReason.share_of_waste_pct}% of waste volume`,
      evidence: `${topReason.total_waste.toLocaleString('en-US')} kg across ${topReason.count.toLocaleString('en-US')} logs (${topReason.avg_waste} kg/event avg).${weatherContext}`,
      actionLabel: rainy ? 'Model Rainy Scenario' : 'Estimate Order Scenario',
      to: rainy ? `/predict?weather=Rainy&source=dashboard` : '/predict?source=dashboard',
    });
  }

  // 4. Highest-volume facility type or peak calendar month
  if (businesses.length > 1 && months.length > 1) {
    const topBiz = businesses[0];
    const peakMonth = months.reduce((best, m) => (!best || m.total_waste > best.total_waste ? m : best), null);
    const meanMonth = months.reduce((sum, m) => sum + m.total_waste, 0) / months.length;
    if (topBiz && peakMonth && meanMonth > 0) {
      const bizShare = totalWaste > 0 ? ((topBiz.total_waste / totalWaste) * 100).toFixed(1) : '0.0';
      const spikePct = (((peakMonth.total_waste - meanMonth) / meanMonth) * 100).toFixed(1);
      priorities.push({
        id: 'facility-and-peak',
        severity: 'neutral',
        tag: 'Facility & Seasonality',
        title: `${topBiz.business_type} (${bizShare}%) and ${peakMonth.label} peak (+${spikePct}% vs monthly mean)`,
        evidence: `${topBiz.business_type} logged ${topBiz.total_waste.toLocaleString('en-US')} kg (${topBiz.avg_waste} kg/record); ${peakMonth.label} reached ${peakMonth.total_waste.toLocaleString('en-US')} kg across ${peakMonth.records} logs.`,
        actionLabel: `Filter ${topBiz.business_type}`,
        to: `/analysis?business_type=${encodeURIComponent(topBiz.business_type)}`,
      });
    }
  }

  return priorities;
}

/**
 * Compute automated evidence-based insights from currently filtered Analysis data.
 */
export function computeAnalysisInsights(analytics, totalBaselineRecords = 8000) {
  if (!analytics?.kpis || analytics.kpis.total_records === 0) return [];

  const insights = [];
  const categories = analytics.by_category || [];
  const reasons = (analytics.by_reason || []).filter((r) => r.reason !== 'No Waste');
  const weather = analytics.by_weather || [];
  const promos = analytics.by_promotion || [];

  if (categories.length > 0) {
    const highestAvg = [...categories].sort((a, b) => b.avg_waste - a.avg_waste)[0];
    if (highestAvg) {
      insights.push(
        `${highestAvg.category} has the highest average waste in this slice at ${highestAvg.avg_waste} kg/record (n = ${highestAvg.records.toLocaleString('en-US')}, ${highestAvg.waste_rate_pct}% of purchased volume).`
      );
    }
  }

  if (reasons.length > 0) {
    const topReason = reasons[0];
    insights.push(
      `Primary driver in filtered logs is ${topReason.reason} (${topReason.share_of_waste_pct}% of wasted kg, n = ${topReason.count.toLocaleString('en-US')}).`
    );
  }

  if (weather.length >= 2) {
    const sortedW = [...weather].sort((a, b) => b.avg_waste - a.avg_waste);
    const highestW = sortedW[0];
    const lowestW = sortedW[sortedW.length - 1];
    if (highestW && lowestW && highestW.weather !== lowestW.weather) {
      insights.push(
        `${highestW.weather} conditions average ${highestW.avg_waste} kg/record (n = ${highestW.records.toLocaleString('en-US')}) compared with ${lowestW.avg_waste} kg under ${lowestW.weather} conditions (n = ${lowestW.records.toLocaleString('en-US')}).`
      );
    }
  }

  const promoYes = promos.find((p) => p.promotion === 'Yes');
  const promoNo = promos.find((p) => p.promotion === 'No');
  if (promoYes && promoNo && promoNo.avg_waste > 0) {
    const diff = (((promoNo.avg_waste - promoYes.avg_waste) / promoNo.avg_waste) * 100).toFixed(1);
    insights.push(
      `Active promotions average ${promoYes.avg_waste} kg/record (n = ${promoYes.records.toLocaleString('en-US')}) vs ${promoNo.avg_waste} kg without promotions (n = ${promoNo.records.toLocaleString('en-US')}, ${Number(diff) >= 0 ? `${diff}% lower` : `${Math.abs(Number(diff))}% higher`}).`
    );
  }

  if (insights.length === 0) {
    insights.push(
      `Filtered slice covers ${analytics.kpis.total_records.toLocaleString('en-US')} of ${totalBaselineRecords.toLocaleString('en-US')} records with ${analytics.kpis.avg_waste_kg} kg average waste.`
    );
  }

  return insights;
}

export function exportRowsToCsv(filename, columns, rows) {
  const escapeCell = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headerLine = columns.map((c) => escapeCell(c.label)).join(',');
  const dataLines = rows.map((row) =>
    columns.map((c) => escapeCell(typeof c.accessor === 'function' ? c.accessor(row) : row[c.key])).join(',')
  );
  const csvContent = [headerLine, ...dataLines].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildSearchString(paramsObj) {
  const sp = new URLSearchParams();
  Object.entries(paramsObj).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== 'All') {
      sp.set(k, String(v));
    }
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}
