import svrModel from './data/svr_model.json';

export const BUSINESS_TYPES = ['Cafeteria', 'Cloud Kitchen', 'Restaurant', 'Supermarket'];
export const FOOD_CATEGORIES = ['Bakery', 'Dairy', 'Fruits', 'Meat', 'Prepared Food', 'Vegetables'];
export const WEATHER_OPTIONS = ['Sunny', 'Cloudy', 'Rainy', 'Hot'];
export const INVENTORY_WEATHER_OPTIONS = [...WEATHER_OPTIONS, 'Unknown'];
export const PROMOTION_OPTIONS = ['No', 'Yes'];
export const WASTE_REASONS = ['No Waste', 'Overproduction', 'Expired', 'Low Demand', 'Storage Issue'];
export const DONATION_OPTIONS = ['No', 'Yes', 'Unknown'];
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const CATEGORY_STORAGE_GUIDELINES = {
  Bakery: {
    ideal_temp_range: '18°C – 22°C',
    temp_min: 15.0,
    temp_max: 24.0,
    handling_note: 'Keep in sealed moisture-barrier packaging away from heat sources to prevent staling.',
    donation_channel: 'Local bakeries, community pantries, and morning shelter breakfast programs',
  },
  Dairy: {
    ideal_temp_range: '1°C – 4°C',
    temp_min: 0.0,
    temp_max: 4.5,
    handling_note: 'Strict continuous cold-chain below 4°C required; verify seal integrity and use-by dates.',
    donation_channel: 'Refrigerated food banks and cold-chain equipped community kitchens',
  },
  Fruits: {
    ideal_temp_range: '4°C – 8°C',
    temp_min: 1.0,
    temp_max: 10.0,
    handling_note: 'Separate ethylene-producing fruits and inspect for bruising before packing.',
    donation_channel: 'Neighborhood produce hubs, school nutrition programs, and food rescue collectives',
  },
  Meat: {
    ideal_temp_range: '0°C – 3°C',
    temp_min: -2.0,
    temp_max: 4.0,
    handling_note: 'Highest cold-chain sensitivity; transfer only with insulated transport and verified temperature logs.',
    donation_channel: 'Licensed community kitchens and inspected cold-storage food banks',
  },
  'Prepared Food': {
    ideal_temp_range: '≤ 4°C chilled or ≥ 60°C hot-held',
    temp_min: 0.0,
    temp_max: 5.0,
    handling_note:
      'Rapid-chill unserved trays within 2 hours or distribute same-day to avoid danger-zone spoilage (5°C–60°C).',
    donation_channel: 'Same-day shelter meal services and rapid-pickup surplus redistribution partners',
  },
  Vegetables: {
    ideal_temp_range: '2°C – 7°C',
    temp_min: 1.0,
    temp_max: 9.0,
    handling_note: 'Keep high-humidity greens crisp and rotate stock strictly via FEFO (First Expired, First Out).',
    donation_channel: 'Community kitchens, soup kitchens, and regional produce redistribution hubs',
  },
};

const scalerIndexMap = Object.fromEntries(svrModel.scaler_columns.map((col, idx) => [col, idx]));

const roundTo = (v, decimals) => Number(v.toFixed(decimals));

export function classifyWasteLevel(wasteKg, purchaseQty) {
  const ratio = purchaseQty > 0 ? (wasteKg / purchaseQty) * 100 : 0.0;
  if (wasteKg >= 12.0 || ratio >= 10.0) return 'High';
  if (wasteKg >= 3.0 || ratio >= 3.5) return 'Medium';
  return 'Low';
}

function buildRecommendations({
  business_type,
  food_category,
  purchase_quantity,
  daily_demand,
  shelf_life_days,
  storage_temperature,
  promotion,
  weather,
  predicted_waste_kg,
}) {
  const recs = [];
  const surplusGap = purchase_quantity - daily_demand;
  const guide = CATEGORY_STORAGE_GUIDELINES[food_category];

  if (surplusGap > 0) {
    const suggestedOrder = roundTo(daily_demand * 1.05, 1);
    recs.push({
      priority: surplusGap > 20 ? 'High' : 'Medium',
      category: 'Procurement Alignment',
      title: 'Trim purchase buffer closer to expected demand',
      detail: `Purchase quantity exceeds daily demand by ${surplusGap.toFixed(1)} kg. Calibrating future ${business_type.toLowerCase()} orders closer to ${suggestedOrder.toFixed(1)} kg can reduce overproduction risk.`,
    });
  }

  if (storage_temperature < guide.temp_min || storage_temperature > guide.temp_max) {
    let tempDetail;
    if (food_category === 'Prepared Food' && storage_temperature > 5.0 && storage_temperature < 60.0) {
      tempDetail = `Current storage (${storage_temperature.toFixed(1)}°C) falls in the bacterial danger zone (5°C–60°C). Rapid-chill unserved ${food_category.toLowerCase()} below 4°C or maintain hot-holding ≥ 60°C.`;
    } else {
      tempDetail = `Current storage (${storage_temperature.toFixed(1)}°C) sits outside the typical ${guide.ideal_temp_range} range for ${food_category}. Adjusting storage reduces premature spoilage.`;
    }
    recs.push({
      priority: 'High',
      category: 'Temperature Control',
      title: `Normalize ${food_category.toLowerCase()} storage temperature`,
      detail: tempDetail,
    });
  }

  if (shelf_life_days <= 2 && predicted_waste_kg >= 2.0) {
    recs.push({
      priority: 'High',
      category: 'Shelf-Life Rotation',
      title: 'Activate same-day markdown or portion reallocation',
      detail: `With only ${shelf_life_days} day(s) of shelf life remaining, apply First-Expired-First-Out (FEFO) prioritization and shift excess stock to end-of-day markdowns before quality degrades.`,
    });
  }

  if (promotion === 'No' && predicted_waste_kg >= 5.0) {
    recs.push({
      priority: 'Medium',
      category: 'Demand Stimulation',
      title: 'Consider a late-day bundle or discount promotion',
      detail:
        'No promotion is active. In historical records, active promotions correlate with lower average waste (5.29 kg vs 5.89 kg) by accelerating same-day sell-through.',
    });
  }

  if (weather === 'Rainy') {
    recs.push({
      priority: 'Medium',
      category: 'Weather Demand Buffer',
      title: 'Account for rainy-day footfall slowdown',
      detail:
        'Rainy conditions show the highest average waste across historical records (12.08 kg vs 4.13 kg on sunny days). Shift prep schedules toward smaller, on-demand batches.',
    });
  }

  if (recs.length === 0) {
    recs.push({
      priority: 'Low',
      category: 'Inventory Balance',
      title: 'Maintain current order cadence and FEFO monitoring',
      detail: `Predicted waste (${predicted_waste_kg.toFixed(2)} kg) is low relative to ${purchase_quantity.toFixed(1)} kg ordered. Continue logging daily sell-through to preserve forecast accuracy.`,
    });
  }

  return recs;
}

/**
 * Evaluate deterministic cold-chain donation readiness and checklist.
 */
export function buildDonationAdvisory(rawPayload) {
  const business_type = rawPayload?.business_type ?? 'Supermarket';
  const food_category = rawPayload?.food_category ?? 'Prepared Food';
  const predicted_waste_kg = Number(rawPayload?.predicted_waste_kg);
  const purchase_quantity = rawPayload?.purchase_quantity !== undefined ? Number(rawPayload.purchase_quantity) : 120.0;
  const daily_demand = rawPayload?.daily_demand !== undefined ? Number(rawPayload.daily_demand) : 95.0;
  const shelf_life_days = rawPayload?.shelf_life_days !== undefined ? Number(rawPayload.shelf_life_days) : 2;
  const storage_temperature =
    rawPayload?.storage_temperature !== undefined ? Number(rawPayload.storage_temperature) : 4.0;

  if (!BUSINESS_TYPES.includes(business_type)) return { error: 'Invalid business_type.' };
  if (!FOOD_CATEGORIES.includes(food_category)) return { error: 'Invalid food_category.' };
  if (!Number.isFinite(predicted_waste_kg) || predicted_waste_kg < 0 || predicted_waste_kg > 2000) {
    return { error: 'predicted_waste_kg must be between 0 and 2000.' };
  }
  if (!Number.isFinite(purchase_quantity) || purchase_quantity <= 0 || purchase_quantity > 5000) {
    return { error: 'purchase_quantity must be > 0 and <= 5000.' };
  }
  if (!Number.isFinite(daily_demand) || daily_demand < 0 || daily_demand > 5000) {
    return { error: 'daily_demand must be between 0 and 5000.' };
  }
  if (!Number.isInteger(shelf_life_days) || shelf_life_days < 1 || shelf_life_days > 60) {
    return { error: 'shelf_life_days must be an integer between 1 and 60.' };
  }
  if (!Number.isFinite(storage_temperature) || storage_temperature < -25.0 || storage_temperature > 50.0) {
    return { error: 'storage_temperature must be between -25 and 50.' };
  }

  const guide = CATEGORY_STORAGE_GUIDELINES[food_category];
  let inSafeBand = storage_temperature >= guide.temp_min && storage_temperature <= guide.temp_max;
  if (food_category === 'Prepared Food' && storage_temperature >= 60.0) {
    inSafeBand = true;
  }

  const recoverableRatio = inSafeBand && shelf_life_days >= 2 ? 0.72 : inSafeBand ? 0.55 : 0.0;
  const estimatedRecoverableKg = roundTo(predicted_waste_kg * recoverableRatio, 2);
  const estMealLow = Math.round(estimatedRecoverableKg / 0.55);
  const estMealHigh = Math.round(estimatedRecoverableKg / 0.4);

  let readinessTier;
  let readinessSummary;
  let eligibleForReview;

  if (predicted_waste_kg < 2.5) {
    readinessTier = 'Source Reduction Priority';
    readinessSummary =
      'Predicted surplus is minimal (< 2.5 kg). Focus on internal portion reuse or next-day order adjustment rather than external redistribution logistics.';
    eligibleForReview = false;
  } else if (!inSafeBand) {
    readinessTier = 'Temperature Review Required';
    readinessSummary = `Storage temperature (${storage_temperature.toFixed(1)}°C) falls outside the recommended ${guide.ideal_temp_range} band for ${food_category}. Verify food safety compliance before considering donation.`;
    eligibleForReview = false;
  } else if (shelf_life_days <= 1) {
    readinessTier = 'Time-Critical Same-Day Advisory';
    readinessSummary = `High urgency: ~${predicted_waste_kg.toFixed(1)} kg projected surplus with 1-day shelf life. Only safe for donation if local food-rescue coordination and temperature verification happen immediately.`;
    eligibleForReview = true;
  } else {
    readinessTier = 'Recommended for Redistribution Planning';
    readinessSummary = `Projected surplus (${predicted_waste_kg.toFixed(2)} kg) with ${shelf_life_days} day(s) of shelf life under appropriate temperature (${storage_temperature.toFixed(1)}°C) makes this batch a strong candidate for donation review.`;
    eligibleForReview = true;
  }

  const checklist = [
    {
      step: 'Inspect & Segregate Unserved Stock',
      detail: `Separate intact, unserved ${food_category.toLowerCase()} items from spoiled or plate-returned food before packaging.`,
    },
    {
      step: 'Verify Storage & Cold-Chain Integrity',
      detail: guide.handling_note,
    },
    {
      step: 'Label Preparation Date, Category & Allergens',
      detail: `Document ${business_type} batch timestamp, storage temperature (${storage_temperature.toFixed(1)}°C), and allergen notes prior to handover.`,
    },
    {
      step: 'Coordinate With Local Recipient Organization',
      detail: `Suggested pathway: ${guide.donation_channel}. Confirm active intake capacity and local food-donation regulations before dispatch.`,
    },
  ];

  return {
    data: {
      readiness_tier: readinessTier,
      eligible_for_review: eligibleForReview,
      readiness_summary: readinessSummary,
      estimated_recoverable_kg: estimatedRecoverableKg,
      estimated_meal_range: estimatedRecoverableKg > 0 ? `${estMealLow}–${estMealHigh}` : '0',
      ideal_temp_range: guide.ideal_temp_range,
      in_safe_temp_band: inSafeBand,
      suggested_channel: guide.donation_channel,
      checklist,
      disclaimer:
        'Advisory guidance only: actual donation eligibility, pickup availability, and food safety compliance must be verified on-site with recipient organizations and local health guidelines.',
      input_context: {
        business_type,
        food_category,
        predicted_waste_kg: roundTo(predicted_waste_kg, 2),
        purchase_quantity,
        daily_demand,
        shelf_life_days,
        storage_temperature,
      },
    },
  };
}

/**
 * Validate input, compute RBF-SVR waste prediction, and assemble recommendations + advisory.
 */
export function runPrediction(rawPayload) {
  const business_type = rawPayload?.business_type;
  const food_category = rawPayload?.food_category;
  const purchase_quantity = Number(rawPayload?.purchase_quantity);
  const daily_demand = Number(rawPayload?.daily_demand);
  const shelf_life_days = Number(rawPayload?.shelf_life_days);
  const storage_temperature = Number(rawPayload?.storage_temperature);
  const promotion = rawPayload?.promotion;
  const weather = rawPayload?.weather;
  const prediction_date = String(rawPayload?.prediction_date || '');

  if (!BUSINESS_TYPES.includes(business_type)) return { error: 'Invalid business_type.' };
  if (!FOOD_CATEGORIES.includes(food_category)) return { error: 'Invalid food_category.' };
  if (!WEATHER_OPTIONS.includes(weather)) return { error: 'Invalid weather.' };
  if (!PROMOTION_OPTIONS.includes(promotion)) return { error: 'Invalid promotion.' };
  if (!Number.isFinite(purchase_quantity) || purchase_quantity <= 0 || purchase_quantity > 5000) {
    return { error: 'purchase_quantity must be > 0 and <= 5000.' };
  }
  if (!Number.isFinite(daily_demand) || daily_demand < 0 || daily_demand > 5000) {
    return { error: 'daily_demand must be between 0 and 5000.' };
  }
  if (!Number.isInteger(shelf_life_days) || shelf_life_days < 1 || shelf_life_days > 60) {
    return { error: 'shelf_life_days must be an integer between 1 and 60.' };
  }
  if (!Number.isFinite(storage_temperature) || storage_temperature < -25.0 || storage_temperature > 50.0) {
    return { error: 'storage_temperature must be between -25 and 50.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(prediction_date)) {
    return { error: 'prediction_date must be YYYY-MM-DD.' };
  }

  const dt = new Date(`${prediction_date}T00:00:00Z`);
  if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== prediction_date) {
    return { error: 'prediction_date is not a valid calendar date.' };
  }

  // Convert JS Sunday=0..Saturday=6 into Python's Monday=0..Sunday=6
  const weekday = (dt.getUTCDay() + 6) % 7;
  const weekdaySin = roundTo(Math.sin((2 * Math.PI * weekday) / 7), 4);
  const weekdayCos = roundTo(Math.cos((2 * Math.PI * weekday) / 7), 4);

  const month = dt.getUTCMonth() + 1;
  const monthSin = roundTo(Math.sin((2 * Math.PI * (month - 1)) / 12), 4);
  const monthCos = roundTo(Math.cos((2 * Math.PI * (month - 1)) / 12), 4);

  const inputFeatures = {
    Purchase_Quantity: purchase_quantity,
    Shelf_Life_Days: shelf_life_days,
    Storage_Temperature: storage_temperature,
    Daily_Demand: daily_demand,
    Promotion: promotion === 'Yes' ? 1 : 0,
    weekday_sin: weekdaySin,
    weekday_cos: weekdayCos,
    month_sin: monthSin,
    month_cos: monthCos,
    [`Business_Type_${business_type}`]: 1,
    [`Food_Category_${food_category}`]: 1,
    [`Weather_${weather}`]: 1,
  };

  const vec = new Float64Array(svrModel.columns.length);
  for (let idx = 0; idx < svrModel.columns.length; idx++) {
    const col = svrModel.columns[idx];
    let val = inputFeatures[col] ?? 0;
    const sIdx = scalerIndexMap[col];
    if (sIdx !== undefined) {
      val = (val - svrModel.scaler_mean[sIdx]) / svrModel.scaler_scale[sIdx];
    }
    vec[idx] = val;
  }

  let rawPrediction = svrModel.intercept;
  const svs = svrModel.support_vectors;
  const dual = svrModel.dual_coef;
  const gamma = svrModel.gamma;
  const nCols = vec.length;

  for (let i = 0; i < svs.length; i++) {
    const sv = svs[i];
    let sqDist = 0;
    for (let j = 0; j < nCols; j++) {
      const diff = vec[j] - sv[j];
      sqDist += diff * diff;
    }
    rawPrediction += dual[i] * Math.exp(-gamma * sqDist);
  }

  const predictedWasteKg = roundTo(Math.max(0.0, rawPrediction), 2);
  const wastePercentage = roundTo((predictedWasteKg / purchase_quantity) * 100, 1);
  const wasteLevel = classifyWasteLevel(predictedWasteKg, purchase_quantity);

  const peerEntry = svrModel.peer_stats[`${business_type}|${food_category}`] || { avg_waste: 5.77, count: 0 };

  const recommendations = buildRecommendations({
    business_type,
    food_category,
    purchase_quantity,
    daily_demand,
    shelf_life_days,
    storage_temperature,
    promotion,
    weather,
    predicted_waste_kg: predictedWasteKg,
  });

  const advisoryResult = buildDonationAdvisory({
    business_type,
    food_category,
    predicted_waste_kg: predictedWasteKg,
    purchase_quantity,
    daily_demand,
    shelf_life_days,
    storage_temperature,
  });

  const record = {
    prediction_id: `PRD-${crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`,
    created_at: new Date().toISOString().slice(0, 19),
    prediction_date,
    weekday_name: WEEKDAY_NAMES[weekday],
    business_type,
    food_category,
    purchase_quantity,
    daily_demand,
    shelf_life_days,
    storage_temperature,
    promotion,
    weather,
    predicted_waste_kg: predictedWasteKg,
    raw_prediction_kg: roundTo(rawPrediction, 3),
    waste_percentage: wastePercentage,
    waste_level: wasteLevel,
    peer_avg_waste_kg: peerEntry.avg_waste,
    peer_sample_count: peerEntry.count,
    cyclical_features: {
      weekday_sin: weekdaySin,
      weekday_cos: weekdayCos,
      month_sin: monthSin,
      month_cos: monthCos,
    },
    recommendations,
    donation_advisory: advisoryResult.data,
  };

  return { data: record };
}
