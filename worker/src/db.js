import {
  BUSINESS_TYPES,
  DONATION_OPTIONS,
  FOOD_CATEGORIES,
  INVENTORY_WEATHER_OPTIONS,
  PROMOTION_OPTIONS,
  WASTE_REASONS,
  buildDonationAdvisory,
  classifyWasteLevel,
} from './predict.js';
import { getUserBusinessRole } from './auth.js';
import { ensureSchema } from './schema.js';

const HANDOVER_STATUSES = ['pending', 'in_review', 'verified', 'dispatched'];

function nowIsoSeconds() {
  return new Date().toISOString().slice(0, 19);
}

function todayDateStr() {
  return new Date().toISOString().slice(0, 10);
}

function isValidCalendarDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const dt = new Date(`${dateStr}T00:00:00Z`);
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === dateStr;
}

function safeJsonParse(raw, fallback) {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function toNullableNumber(val) {
  if (val === undefined || val === null || val === '') return null;
  return Number(val);
}

function buildInClause(businessIds, startIndex = 1) {
  const clean = Array.isArray(businessIds) ? businessIds.filter(Boolean) : [];
  if (clean.length === 0) return null;
  const placeholders = clean.map((_, idx) => `?${startIndex + idx}`).join(', ');
  return { placeholders, bindings: clean, nextIndex: startIndex + clean.length };
}

function normalizeInventoryInput(raw, existing = null) {
  const merged = existing ? { ...existing, ...raw } : { ...raw };

  const date = String(merged.date || todayDateStr()).trim();
  const business_type = merged.business_type;
  const food_category = merged.food_category;
  const purchase_quantity = Number(merged.purchase_quantity);
  const daily_demand = toNullableNumber(merged.daily_demand);
  const waste_quantity = Number(merged.waste_quantity);
  const shelf_life_days = toNullableNumber(merged.shelf_life_days);
  const storage_temperature = toNullableNumber(merged.storage_temperature);
  const promotion = merged.promotion || 'No';
  const weather = merged.weather || 'Sunny';
  const donation_made = merged.donation_made || 'No';
  const notes = String(merged.notes ?? '').trim().slice(0, 500);
  const prediction_id = merged.prediction_id ? String(merged.prediction_id).trim().slice(0, 32) : null;

  if (!isValidCalendarDate(date)) return { error: 'date must be a valid YYYY-MM-DD calendar date.' };
  if (!BUSINESS_TYPES.includes(business_type)) return { error: 'Invalid business_type.' };
  if (!FOOD_CATEGORIES.includes(food_category)) return { error: 'Invalid food_category.' };
  if (!Number.isFinite(purchase_quantity) || purchase_quantity <= 0 || purchase_quantity > 5000) {
    return { error: 'purchase_quantity must be > 0 and <= 5000.' };
  }
  if (daily_demand !== null && (!Number.isFinite(daily_demand) || daily_demand < 0 || daily_demand > 5000)) {
    return { error: 'daily_demand must be between 0 and 5000.' };
  }
  if (!Number.isFinite(waste_quantity) || waste_quantity < 0 || waste_quantity > 5000) {
    return { error: 'waste_quantity must be between 0 and 5000.' };
  }
  if (
    shelf_life_days !== null &&
    (!Number.isInteger(shelf_life_days) || shelf_life_days < 1 || shelf_life_days > 60)
  ) {
    return { error: 'shelf_life_days must be an integer between 1 and 60.' };
  }
  if (
    storage_temperature !== null &&
    (!Number.isFinite(storage_temperature) || storage_temperature < -25.0 || storage_temperature > 50.0)
  ) {
    return { error: 'storage_temperature must be between -25 and 50.' };
  }
  if (!PROMOTION_OPTIONS.includes(promotion)) return { error: 'Invalid promotion.' };
  if (!INVENTORY_WEATHER_OPTIONS.includes(weather)) return { error: 'Invalid weather.' };
  if (!DONATION_OPTIONS.includes(donation_made)) return { error: 'Invalid donation_made.' };

  let waste_reason = merged.waste_reason || (waste_quantity === 0 ? 'No Waste' : 'Overproduction');
  if (!WASTE_REASONS.includes(waste_reason)) return { error: 'Invalid waste_reason.' };
  if (waste_quantity === 0 && raw.waste_reason === undefined) {
    waste_reason = 'No Waste';
  } else if (waste_quantity > 0 && waste_reason === 'No Waste' && raw.waste_reason === undefined) {
    waste_reason = 'Overproduction';
  }

  const roundedPurchase = Math.round(purchase_quantity * 100) / 100;
  const roundedWaste = Math.round(waste_quantity * 100) / 100;
  const roundedDemand = daily_demand === null ? null : Math.round(daily_demand * 100) / 100;
  const roundedTemp = storage_temperature === null ? null : Math.round(storage_temperature * 10) / 10;
  const waste_level = classifyWasteLevel(roundedWaste, roundedPurchase);

  return {
    data: {
      date,
      business_type,
      food_category,
      purchase_quantity: roundedPurchase,
      daily_demand: roundedDemand,
      waste_quantity: roundedWaste,
      shelf_life_days,
      storage_temperature: roundedTemp,
      promotion,
      weather,
      waste_level,
      waste_reason,
      donation_made,
      notes,
      prediction_id,
    },
  };
}

export function mapInventoryRow(row) {
  return {
    id: row.id,
    business_id: row.business_id || null,
    business_name: row.business_name || null,
    date: row.date,
    business_type: row.business_type,
    food_category: row.food_category,
    purchase_quantity: Number(row.purchase_quantity),
    daily_demand: row.daily_demand === null || row.daily_demand === undefined ? null : Number(row.daily_demand),
    waste_quantity: Number(row.waste_quantity),
    shelf_life_days:
      row.shelf_life_days === null || row.shelf_life_days === undefined ? null : Number(row.shelf_life_days),
    storage_temperature:
      row.storage_temperature === null || row.storage_temperature === undefined
        ? null
        : Number(row.storage_temperature),
    promotion: row.promotion,
    weather: row.weather,
    waste_level: row.waste_level,
    waste_reason: row.waste_reason,
    donation_made: row.donation_made,
    notes: row.notes || '',
    prediction_id: row.prediction_id || null,
    created_by_user_id: row.created_by_user_id || null,
    source: 'live',
    read_only: false,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function listLiveInventoryForBusinesses(db, businessIds, limit = 500) {
  if (!db) return [];
  await ensureSchema(db);
  const clause = buildInClause(businessIds, 1);
  if (!clause) return [];

  const { results } = await db
    .prepare(
      `SELECT i.*, b.name AS business_name
       FROM inventory_logs i
       INNER JOIN businesses b ON b.business_id = i.business_id
       WHERE i.business_id IN (${clause.placeholders})
       ORDER BY i.date DESC, i.created_at DESC
       LIMIT ?${clause.nextIndex}`
    )
    .bind(...clause.bindings, limit)
    .all();

  return (results || []).map(mapInventoryRow);
}

async function getAuthorizedInventoryById(db, id, userId) {
  await ensureSchema(db);
  const row = await db
    .prepare(
      `SELECT i.*, b.name AS business_name
       FROM inventory_logs i
       LEFT JOIN businesses b ON b.business_id = i.business_id
       WHERE i.id = ?1`
    )
    .bind(id)
    .first();

  if (!row) return { notFound: true };
  const role = await getUserBusinessRole(db, userId, row.business_id);
  if (!role) return { forbidden: 'You are not authorized to access this inventory record.' };
  return { row, role };
}

export async function createInventoryLogForBusiness(db, auth, businessId, rawPayload) {
  await ensureSchema(db);
  const role = await getUserBusinessRole(db, auth.user.user_id, businessId);
  if (!role) return { status: 403, error: 'You are not authorized to create inventory records for this business.' };

  const validated = normalizeInventoryInput(rawPayload);
  if (validated.error) return { status: 422, error: validated.error };

  const data = validated.data;
  if (data.prediction_id) {
    const pred = await db
      .prepare('SELECT prediction_id, business_id FROM predictions WHERE prediction_id = ?1')
      .bind(data.prediction_id)
      .first();
    if (!pred) return { status: 404, error: `Referenced prediction ${data.prediction_id} was not found.` };
    if (pred.business_id !== businessId) {
      return { status: 403, error: 'Referenced prediction belongs to a different business.' };
    }
  }

  const now = nowIsoSeconds();
  const id = `LOG-${crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`;

  await db
    .prepare(
      `INSERT INTO inventory_logs (
        id, date, business_type, food_category, purchase_quantity, daily_demand,
        waste_quantity, shelf_life_days, storage_temperature, promotion, weather,
        waste_level, waste_reason, donation_made, notes, prediction_id,
        business_id, created_by_user_id, updated_by_user_id, created_at, updated_at
      ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21)`
    )
    .bind(
      id,
      data.date,
      data.business_type,
      data.food_category,
      data.purchase_quantity,
      data.daily_demand,
      data.waste_quantity,
      data.shelf_life_days,
      data.storage_temperature,
      data.promotion,
      data.weather,
      data.waste_level,
      data.waste_reason,
      data.donation_made,
      data.notes,
      data.prediction_id,
      businessId,
      auth.user.user_id,
      auth.user.user_id,
      now,
      now
    )
    .run();

  if (data.prediction_id) {
    await db
      .prepare('UPDATE predictions SET logged_inventory_id = ?1 WHERE prediction_id = ?2 AND business_id = ?3')
      .bind(id, data.prediction_id, businessId)
      .run();
  }

  const created = await getAuthorizedInventoryById(db, id, auth.user.user_id);
  return { status: 201, data: mapInventoryRow(created.row) };
}

export async function updateInventoryLogForUser(db, auth, id, patchPayload) {
  if (/^INV\d+$/i.test(id)) {
    return { status: 403, error: 'Historical 2025 baseline dataset records are read-only.' };
  }

  const found = await getAuthorizedInventoryById(db, id, auth.user.user_id);
  if (found.notFound) return { status: 404, error: `Inventory record ${id} not found.` };
  if (found.forbidden) return { status: 403, error: found.forbidden };

  const existing = mapInventoryRow(found.row);
  if (patchPayload?.business_id && patchPayload.business_id !== existing.business_id) {
    return { status: 403, error: 'Moving inventory records across businesses is not permitted.' };
  }

  const validated = normalizeInventoryInput(patchPayload, existing);
  if (validated.error) return { status: 422, error: validated.error };

  const data = validated.data;
  const now = nowIsoSeconds();

  await db
    .prepare(
      `UPDATE inventory_logs
       SET date = ?1, business_type = ?2, food_category = ?3, purchase_quantity = ?4,
           daily_demand = ?5, waste_quantity = ?6, shelf_life_days = ?7, storage_temperature = ?8,
           promotion = ?9, weather = ?10, waste_level = ?11, waste_reason = ?12,
           donation_made = ?13, notes = ?14, updated_by_user_id = ?15, updated_at = ?16
       WHERE id = ?17 AND business_id = ?18`
    )
    .bind(
      data.date,
      data.business_type,
      data.food_category,
      data.purchase_quantity,
      data.daily_demand,
      data.waste_quantity,
      data.shelf_life_days,
      data.storage_temperature,
      data.promotion,
      data.weather,
      data.waste_level,
      data.waste_reason,
      data.donation_made,
      data.notes,
      auth.user.user_id,
      now,
      id,
      existing.business_id
    )
    .run();

  const updated = await getAuthorizedInventoryById(db, id, auth.user.user_id);
  return { status: 200, data: mapInventoryRow(updated.row) };
}

export async function deleteInventoryLogForUser(db, auth, id) {
  if (/^INV\d+$/i.test(id)) {
    return { status: 403, error: 'Historical 2025 baseline dataset records are read-only.' };
  }

  const found = await getAuthorizedInventoryById(db, id, auth.user.user_id);
  if (found.notFound) return { status: 404, error: `Inventory record ${id} not found.` };
  if (found.forbidden) return { status: 403, error: found.forbidden };

  const businessId = found.row.business_id;
  await db.batch([
    db
      .prepare('UPDATE predictions SET logged_inventory_id = NULL WHERE logged_inventory_id = ?1 AND business_id = ?2')
      .bind(id, businessId),
    db.prepare('DELETE FROM inventory_logs WHERE id = ?1 AND business_id = ?2').bind(id, businessId),
  ]);

  return { status: 200, data: { deleted: true, id } };
}

function mapPredictionRow(row) {
  return {
    prediction_id: row.prediction_id,
    business_id: row.business_id || null,
    business_name: row.business_name || null,
    created_by_user_id: row.created_by_user_id || null,
    created_at: row.created_at,
    prediction_date: row.prediction_date,
    weekday_name: row.weekday_name,
    business_type: row.business_type,
    food_category: row.food_category,
    purchase_quantity: Number(row.purchase_quantity),
    daily_demand: Number(row.daily_demand),
    shelf_life_days: Number(row.shelf_life_days),
    storage_temperature: Number(row.storage_temperature),
    promotion: row.promotion,
    weather: row.weather,
    predicted_waste_kg: Number(row.predicted_waste_kg),
    raw_prediction_kg: Number(row.raw_prediction_kg),
    waste_percentage: Number(row.waste_percentage),
    waste_level: row.waste_level,
    peer_avg_waste_kg: Number(row.peer_avg_waste_kg),
    peer_sample_count: Number(row.peer_sample_count),
    cyclical_features: safeJsonParse(row.cyclical_features_json, {}),
    recommendations: safeJsonParse(row.recommendations_json, []),
    donation_advisory: safeJsonParse(row.donation_advisory_json, {}),
    logged_inventory_id: row.logged_inventory_id || null,
  };
}

export async function savePredictionForBusiness(db, auth, businessId, record) {
  await ensureSchema(db);
  const role = await getUserBusinessRole(db, auth.user.user_id, businessId);
  if (!role) return { status: 403, error: 'You are not authorized to save predictions for this business.' };

  await db
    .prepare(
      `INSERT OR REPLACE INTO predictions (
        prediction_id, created_at, prediction_date, weekday_name, business_type, food_category,
        purchase_quantity, daily_demand, shelf_life_days, storage_temperature, promotion, weather,
        predicted_waste_kg, raw_prediction_kg, waste_percentage, waste_level, peer_avg_waste_kg,
        peer_sample_count, cyclical_features_json, recommendations_json, donation_advisory_json,
        logged_inventory_id, business_id, created_by_user_id
      ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24)`
    )
    .bind(
      record.prediction_id,
      record.created_at,
      record.prediction_date,
      record.weekday_name,
      record.business_type,
      record.food_category,
      record.purchase_quantity,
      record.daily_demand,
      record.shelf_life_days,
      record.storage_temperature,
      record.promotion,
      record.weather,
      record.predicted_waste_kg,
      record.raw_prediction_kg,
      record.waste_percentage,
      record.waste_level,
      record.peer_avg_waste_kg,
      record.peer_sample_count,
      JSON.stringify(record.cyclical_features || {}),
      JSON.stringify(record.recommendations || []),
      JSON.stringify(record.donation_advisory || {}),
      record.logged_inventory_id || null,
      businessId,
      auth.user.user_id
    )
    .run();

  const row = await db
    .prepare(
      `SELECT p.*, b.name AS business_name
       FROM predictions p
       LEFT JOIN businesses b ON b.business_id = p.business_id
       WHERE p.prediction_id = ?1`
    )
    .bind(record.prediction_id)
    .first();

  return { status: 200, data: row ? mapPredictionRow(row) : { ...record, business_id: businessId } };
}

export async function listPredictionsForBusinesses(db, businessIds, limit = 25) {
  if (!db) return [];
  await ensureSchema(db);
  const clause = buildInClause(businessIds, 1);
  if (!clause) return [];

  const { results } = await db
    .prepare(
      `SELECT p.*, b.name AS business_name
       FROM predictions p
       INNER JOIN businesses b ON b.business_id = p.business_id
       WHERE p.business_id IN (${clause.placeholders})
       ORDER BY p.created_at DESC
       LIMIT ?${clause.nextIndex}`
    )
    .bind(...clause.bindings, limit)
    .all();

  return (results || []).map(mapPredictionRow);
}

export async function deletePredictionForUser(db, auth, predictionId) {
  await ensureSchema(db);
  const existing = await db
    .prepare('SELECT prediction_id, business_id FROM predictions WHERE prediction_id = ?1')
    .bind(predictionId)
    .first();
  if (!existing) return { status: 404, error: `Prediction ${predictionId} not found.` };

  const role = await getUserBusinessRole(db, auth.user.user_id, existing.business_id);
  if (!role) return { status: 403, error: 'You are not authorized to delete this prediction.' };

  await db
    .prepare('DELETE FROM predictions WHERE prediction_id = ?1 AND business_id = ?2')
    .bind(predictionId, existing.business_id)
    .run();
  return { status: 200, data: { deleted: true, prediction_id: predictionId } };
}

function normalizeChecklist(rawChecklist, baseSteps) {
  const byStep = new Map();
  if (Array.isArray(rawChecklist)) {
    for (const item of rawChecklist) {
      if (item?.step) byStep.set(item.step, item);
    }
  } else if (rawChecklist && typeof rawChecklist === 'object') {
    for (const [step, item] of Object.entries(rawChecklist)) {
      byStep.set(step, { step, ...(item || {}) });
    }
  }

  const normalized = baseSteps.map((base) => {
    const incoming = byStep.get(base.step) || {};
    const verified = Boolean(incoming.verified);
    return {
      step: base.step,
      detail: base.detail || incoming.detail || '',
      verified,
      timestamp: verified ? String(incoming.timestamp || '') : '',
      person: verified ? String(incoming.person || '').trim().slice(0, 120) : '',
      note: String(incoming.note || '').trim().slice(0, 300),
    };
  });

  const verifiedCount = normalized.filter((s) => s.verified).length;
  return {
    checklist: normalized,
    verified_count: verifiedCount,
    total_steps: normalized.length,
  };
}

function deriveHandoverStatus(requestedStatus, verifiedCount, totalSteps) {
  if (requestedStatus === 'dispatched') return 'dispatched';
  if (totalSteps > 0 && verifiedCount >= totalSteps) return 'verified';
  if (verifiedCount > 0) return 'in_review';
  return 'pending';
}

function mapHandoverRow(row) {
  return {
    handover_id: row.handover_id,
    business_id: row.business_id || null,
    business_name: row.business_name || null,
    created_by_user_id: row.created_by_user_id || null,
    verified_by_user_id: row.verified_by_user_id || null,
    verified_at: row.verified_at || null,
    dispatched_at: row.dispatched_at || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    prediction_id: row.prediction_id || null,
    inventory_id: row.inventory_id || null,
    business_type: row.business_type,
    food_category: row.food_category,
    predicted_waste_kg: Number(row.predicted_waste_kg),
    estimated_recoverable_kg: Number(row.estimated_recoverable_kg),
    estimated_meal_range: row.estimated_meal_range,
    purchase_quantity: Number(row.purchase_quantity),
    daily_demand: Number(row.daily_demand),
    shelf_life_days: Number(row.shelf_life_days),
    storage_temperature: Number(row.storage_temperature),
    readiness_tier: row.readiness_tier,
    eligible_for_review: Boolean(row.eligible_for_review),
    in_safe_temp_band: Boolean(row.in_safe_temp_band),
    suggested_channel: row.suggested_channel,
    responsible_person: row.responsible_person || '',
    recipient_org: row.recipient_org || '',
    handover_notes: row.handover_notes || '',
    checklist: safeJsonParse(row.checklist_json, []),
    verified_count: Number(row.verified_count),
    total_steps: Number(row.total_steps),
    status: row.status,
  };
}

async function getAuthorizedHandoverById(db, handoverId, userId) {
  await ensureSchema(db);
  const row = await db
    .prepare(
      `SELECT h.*, b.name AS business_name
       FROM donation_handovers h
       LEFT JOIN businesses b ON b.business_id = h.business_id
       WHERE h.handover_id = ?1`
    )
    .bind(handoverId)
    .first();

  if (!row) return { notFound: true };
  const role = await getUserBusinessRole(db, userId, row.business_id);
  if (!role) return { forbidden: 'You are not authorized to access this donation handover.' };
  return { row, role };
}

export async function listHandoversForBusinesses(db, businessIds, limit = 50) {
  if (!db) return [];
  await ensureSchema(db);
  const clause = buildInClause(businessIds, 1);
  if (!clause) return [];

  const { results } = await db
    .prepare(
      `SELECT h.*, b.name AS business_name
       FROM donation_handovers h
       INNER JOIN businesses b ON b.business_id = h.business_id
       WHERE h.business_id IN (${clause.placeholders})
       ORDER BY h.updated_at DESC, h.created_at DESC
       LIMIT ?${clause.nextIndex}`
    )
    .bind(...clause.bindings, limit)
    .all();

  return (results || []).map(mapHandoverRow);
}

export async function createHandoverForBusiness(db, auth, businessId, rawPayload) {
  await ensureSchema(db);
  const role = await getUserBusinessRole(db, auth.user.user_id, businessId);
  if (!role) return { status: 403, error: 'You are not authorized to record handovers for this business.' };

  const advisoryResult = buildDonationAdvisory(rawPayload);
  if (advisoryResult.error) return { status: 422, error: advisoryResult.error };

  const predictionId = rawPayload?.prediction_id ? String(rawPayload.prediction_id).trim().slice(0, 32) : null;
  const inventoryId = rawPayload?.inventory_id ? String(rawPayload.inventory_id).trim().slice(0, 32) : null;

  if (predictionId) {
    const pred = await db
      .prepare('SELECT prediction_id, business_id FROM predictions WHERE prediction_id = ?1')
      .bind(predictionId)
      .first();
    if (!pred) return { status: 404, error: `Referenced prediction ${predictionId} was not found.` };
    if (pred.business_id !== businessId) return { status: 403, error: 'Referenced prediction belongs to another business.' };
  }

  if (inventoryId) {
    if (/^INV\d+$/i.test(inventoryId)) {
      // Linking to a read-only 2025 baseline row is informational only (never modifies baseline)
    } else {
      const inv = await db
        .prepare('SELECT id, business_id FROM inventory_logs WHERE id = ?1')
        .bind(inventoryId)
        .first();
      if (!inv) return { status: 404, error: `Referenced inventory record ${inventoryId} was not found.` };
      if (inv.business_id !== businessId) return { status: 403, error: 'Referenced inventory record belongs to another business.' };
    }
  }

  const adv = advisoryResult.data;
  const ctx = adv.input_context;
  const requestedStatus = HANDOVER_STATUSES.includes(rawPayload?.status) ? rawPayload.status : undefined;
  const { checklist, verified_count, total_steps } = normalizeChecklist(rawPayload?.checklist, adv.checklist);
  const status = deriveHandoverStatus(requestedStatus, verified_count, total_steps);

  const handoverId = `DON-${crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`;
  const now = nowIsoSeconds();
  const responsiblePerson = String(rawPayload?.responsible_person ?? '').trim().slice(0, 120);
  const recipientOrg = String(rawPayload?.recipient_org ?? '').trim().slice(0, 160);
  const handoverNotes = String(rawPayload?.handover_notes ?? '').trim().slice(0, 500);
  const verifiedByUserId = status === 'verified' || status === 'dispatched' ? auth.user.user_id : null;
  const verifiedAt = status === 'verified' || status === 'dispatched' ? now : null;
  const dispatchedAt = status === 'dispatched' ? now : null;

  await db
    .prepare(
      `INSERT INTO donation_handovers (
        handover_id, created_at, updated_at, prediction_id, inventory_id,
        business_type, food_category, predicted_waste_kg, estimated_recoverable_kg,
        estimated_meal_range, purchase_quantity, daily_demand, shelf_life_days,
        storage_temperature, readiness_tier, eligible_for_review, in_safe_temp_band,
        suggested_channel, responsible_person, recipient_org, handover_notes,
        checklist_json, verified_count, total_steps, status,
        business_id, created_by_user_id, updated_by_user_id,
        verified_by_user_id, verified_at, dispatched_at
      ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26, ?27, ?28, ?29, ?30, ?31)`
    )
    .bind(
      handoverId,
      now,
      now,
      predictionId,
      inventoryId,
      ctx.business_type,
      ctx.food_category,
      ctx.predicted_waste_kg,
      adv.estimated_recoverable_kg,
      adv.estimated_meal_range,
      ctx.purchase_quantity,
      ctx.daily_demand,
      ctx.shelf_life_days,
      ctx.storage_temperature,
      adv.readiness_tier,
      adv.eligible_for_review ? 1 : 0,
      adv.in_safe_temp_band ? 1 : 0,
      adv.suggested_channel,
      responsiblePerson,
      recipientOrg,
      handoverNotes,
      JSON.stringify(checklist),
      verified_count,
      total_steps,
      status,
      businessId,
      auth.user.user_id,
      auth.user.user_id,
      verifiedByUserId,
      verifiedAt,
      dispatchedAt
    )
    .run();

  if (inventoryId && !/^INV\d+$/i.test(inventoryId) && (status === 'verified' || status === 'dispatched')) {
    await db
      .prepare(
        "UPDATE inventory_logs SET donation_made = 'Yes', updated_by_user_id = ?1, updated_at = ?2 WHERE id = ?3 AND business_id = ?4"
      )
      .bind(auth.user.user_id, now, inventoryId, businessId)
      .run();
  }

  const created = await getAuthorizedHandoverById(db, handoverId, auth.user.user_id);
  return { status: 201, data: mapHandoverRow(created.row) };
}

export async function updateHandoverForUser(db, auth, handoverId, patchPayload) {
  const found = await getAuthorizedHandoverById(db, handoverId, auth.user.user_id);
  if (found.notFound) return { status: 404, error: `Donation handover ${handoverId} not found.` };
  if (found.forbidden) return { status: 403, error: found.forbidden };

  const existing = mapHandoverRow(found.row);
  if (patchPayload?.status !== undefined && !HANDOVER_STATUSES.includes(patchPayload.status)) {
    return { status: 422, error: 'Invalid handover status.' };
  }

  const responsiblePerson =
    patchPayload?.responsible_person !== undefined
      ? String(patchPayload.responsible_person).trim().slice(0, 120)
      : existing.responsible_person;
  const recipientOrg =
    patchPayload?.recipient_org !== undefined
      ? String(patchPayload.recipient_org).trim().slice(0, 160)
      : existing.recipient_org;
  const handoverNotes =
    patchPayload?.handover_notes !== undefined
      ? String(patchPayload.handover_notes).trim().slice(0, 500)
      : existing.handover_notes;

  const { checklist, verified_count, total_steps } =
    patchPayload?.checklist !== undefined
      ? normalizeChecklist(patchPayload.checklist, existing.checklist)
      : {
          checklist: existing.checklist,
          verified_count: existing.verified_count,
          total_steps: existing.total_steps,
        };

  const requestedStatus = patchPayload?.status ?? (existing.status === 'dispatched' ? 'dispatched' : undefined);
  const status = deriveHandoverStatus(requestedStatus, verified_count, total_steps);
  const now = nowIsoSeconds();
  const verifiedByUserId =
    status === 'verified' || status === 'dispatched' ? existing.verified_by_user_id || auth.user.user_id : null;
  const verifiedAt = status === 'verified' || status === 'dispatched' ? existing.verified_at || now : null;
  const dispatchedAt = status === 'dispatched' ? existing.dispatched_at || now : null;

  await db
    .prepare(
      `UPDATE donation_handovers
       SET updated_at = ?1, responsible_person = ?2, recipient_org = ?3,
           handover_notes = ?4, checklist_json = ?5, verified_count = ?6,
           total_steps = ?7, status = ?8, updated_by_user_id = ?9,
           verified_by_user_id = ?10, verified_at = ?11, dispatched_at = ?12
       WHERE handover_id = ?13 AND business_id = ?14`
    )
    .bind(
      now,
      responsiblePerson,
      recipientOrg,
      handoverNotes,
      JSON.stringify(checklist),
      verified_count,
      total_steps,
      status,
      auth.user.user_id,
      verifiedByUserId,
      verifiedAt,
      dispatchedAt,
      handoverId,
      existing.business_id
    )
    .run();

  if (existing.inventory_id && !/^INV\d+$/i.test(existing.inventory_id) && (status === 'verified' || status === 'dispatched')) {
    await db
      .prepare(
        "UPDATE inventory_logs SET donation_made = 'Yes', updated_by_user_id = ?1, updated_at = ?2 WHERE id = ?3 AND business_id = ?4"
      )
      .bind(auth.user.user_id, now, existing.inventory_id, existing.business_id)
      .run();
  }

  const updated = await getAuthorizedHandoverById(db, handoverId, auth.user.user_id);
  return { status: 200, data: mapHandoverRow(updated.row) };
}

export async function deleteHandoverForUser(db, auth, handoverId) {
  const found = await getAuthorizedHandoverById(db, handoverId, auth.user.user_id);
  if (found.notFound) return { status: 404, error: `Donation handover ${handoverId} not found.` };
  if (found.forbidden) return { status: 403, error: found.forbidden };

  await db
    .prepare('DELETE FROM donation_handovers WHERE handover_id = ?1 AND business_id = ?2')
    .bind(handoverId, found.row.business_id)
    .run();
  return { status: 200, data: { deleted: true, handover_id: handoverId } };
}

/**
 * Compute live business metrics via parameterized D1 SQL aggregate queries scoped to authorized businesses.
 */
export async function queryLiveDashboardMetrics(db, businessIds) {
  const empty = {
    connected: Boolean(db),
    provider: 'Cloudflare D1',
    live_inventory_count: 0,
    live_waste_kg: 0,
    live_avg_waste_kg: 0,
    live_purchase_kg: 0,
    live_donations_count: 0,
    saved_predictions_count: 0,
    avg_predicted_waste_kg: 0,
    high_risk_predictions_count: 0,
    handovers_count: 0,
    in_review_handovers_count: 0,
    verified_handovers_count: 0,
    dispatched_handovers_count: 0,
    verified_recoverable_kg: 0,
    sql_by_category: [],
    sql_monthly_trend: [],
  };
  if (!db) return empty;
  await ensureSchema(db);
  const clause = buildInClause(businessIds, 1);
  if (!clause) return empty;

  const [invRow, predRow, handRow, catRes, monthRes] = await Promise.all([
    db
      .prepare(
        `SELECT
          COUNT(*) AS live_inventory_count,
          COALESCE(ROUND(SUM(waste_quantity), 1), 0) AS live_waste_kg,
          COALESCE(ROUND(AVG(waste_quantity), 2), 0) AS live_avg_waste_kg,
          COALESCE(ROUND(SUM(purchase_quantity), 1), 0) AS live_purchase_kg,
          COALESCE(SUM(CASE WHEN donation_made = 'Yes' THEN 1 ELSE 0 END), 0) AS live_donations_count
         FROM inventory_logs
         WHERE business_id IN (${clause.placeholders})`
      )
      .bind(...clause.bindings)
      .first(),
    db
      .prepare(
        `SELECT
          COUNT(*) AS saved_predictions_count,
          COALESCE(ROUND(AVG(predicted_waste_kg), 2), 0) AS avg_predicted_waste_kg,
          COALESCE(SUM(CASE WHEN waste_level = 'High' THEN 1 ELSE 0 END), 0) AS high_risk_predictions_count
         FROM predictions
         WHERE business_id IN (${clause.placeholders})`
      )
      .bind(...clause.bindings)
      .first(),
    db
      .prepare(
        `SELECT
          COUNT(*) AS handovers_count,
          COALESCE(SUM(CASE WHEN status = 'in_review' THEN 1 ELSE 0 END), 0) AS in_review_handovers_count,
          COALESCE(SUM(CASE WHEN status IN ('verified', 'dispatched') THEN 1 ELSE 0 END), 0) AS verified_handovers_count,
          COALESCE(SUM(CASE WHEN status = 'dispatched' THEN 1 ELSE 0 END), 0) AS dispatched_handovers_count,
          COALESCE(ROUND(SUM(CASE WHEN status IN ('verified', 'dispatched') THEN estimated_recoverable_kg ELSE 0 END), 2), 0) AS verified_recoverable_kg
         FROM donation_handovers
         WHERE business_id IN (${clause.placeholders})`
      )
      .bind(...clause.bindings)
      .first(),
    db
      .prepare(
        `SELECT
          food_category AS category,
          COUNT(*) AS records,
          ROUND(SUM(waste_quantity), 1) AS total_waste,
          ROUND(AVG(waste_quantity), 2) AS avg_waste
         FROM inventory_logs
         WHERE business_id IN (${clause.placeholders})
         GROUP BY food_category
         ORDER BY total_waste DESC`
      )
      .bind(...clause.bindings)
      .all(),
    db
      .prepare(
        `SELECT
          substr(date, 1, 7) AS month,
          COUNT(*) AS records,
          ROUND(SUM(waste_quantity), 1) AS total_waste,
          ROUND(AVG(waste_quantity), 2) AS avg_waste
         FROM inventory_logs
         WHERE business_id IN (${clause.placeholders})
         GROUP BY substr(date, 1, 7)
         ORDER BY month ASC`
      )
      .bind(...clause.bindings)
      .all(),
  ]);

  return {
    connected: true,
    provider: 'Cloudflare D1',
    live_inventory_count: Number(invRow?.live_inventory_count || 0),
    live_waste_kg: Number(invRow?.live_waste_kg || 0),
    live_avg_waste_kg: Number(invRow?.live_avg_waste_kg || 0),
    live_purchase_kg: Number(invRow?.live_purchase_kg || 0),
    live_donations_count: Number(invRow?.live_donations_count || 0),
    saved_predictions_count: Number(predRow?.saved_predictions_count || 0),
    avg_predicted_waste_kg: Number(predRow?.avg_predicted_waste_kg || 0),
    high_risk_predictions_count: Number(predRow?.high_risk_predictions_count || 0),
    handovers_count: Number(handRow?.handovers_count || 0),
    in_review_handovers_count: Number(handRow?.in_review_handovers_count || 0),
    verified_handovers_count: Number(handRow?.verified_handovers_count || 0),
    dispatched_handovers_count: Number(handRow?.dispatched_handovers_count || 0),
    verified_recoverable_kg: Number(handRow?.verified_recoverable_kg || 0),
    sql_by_category: catRes?.results || [],
    sql_monthly_trend: monthRes?.results || [],
  };
}

const NGO_CONTACT_CHANNELS = ['call', 'email', 'website', 'pickup_request', 'message_copy', 'selected'];

function mapNgoContactRow(row) {
  return {
    contact_id: row.contact_id,
    created_at: row.created_at,
    business_id: row.business_id,
    business_name: row.business_name || null,
    created_by_user_id: row.created_by_user_id,
    handover_id: row.handover_id || null,
    ngo_id: row.ngo_id,
    ngo_name: row.ngo_name,
    ngo_source: row.ngo_source || '',
    contact_channel: row.contact_channel,
    food_category: row.food_category || '',
    quantity_kg: row.quantity_kg === null || row.quantity_kg === undefined ? null : Number(row.quantity_kg),
    pickup_location: row.pickup_location || '',
    message_text: row.message_text || '',
    consent_confirmed: Boolean(row.consent_confirmed),
  };
}

export async function listNgoContactLogsForBusinesses(db, businessIds, limit = 30) {
  if (!db) return [];
  await ensureSchema(db);
  const clause = buildInClause(businessIds, 1);
  if (!clause) return [];

  const { results } = await db
    .prepare(
      `SELECT n.*, b.name AS business_name
       FROM ngo_contact_logs n
       INNER JOIN businesses b ON b.business_id = n.business_id
       WHERE n.business_id IN (${clause.placeholders})
       ORDER BY n.created_at DESC
       LIMIT ?${clause.nextIndex}`
    )
    .bind(...clause.bindings, limit)
    .all();

  return (results || []).map(mapNgoContactRow);
}

export async function createNgoContactLogForBusiness(db, auth, businessId, rawPayload) {
  await ensureSchema(db);
  const role = await getUserBusinessRole(db, auth.user.user_id, businessId);
  if (!role) return { status: 403, error: 'You are not authorized to record NGO contacts for this business.' };

  const ngoId = String(rawPayload?.ngo_id || '').trim().slice(0, 120);
  const ngoName = String(rawPayload?.ngo_name || '').trim().slice(0, 180);
  const ngoSource = String(rawPayload?.ngo_source || '').trim().slice(0, 80);
  const contactChannel = String(rawPayload?.contact_channel || '').trim();
  const foodCategory = String(rawPayload?.food_category || '').trim().slice(0, 60);
  const quantityKg = toNullableNumber(rawPayload?.quantity_kg);
  const pickupLocation = String(rawPayload?.pickup_location || '').trim().slice(0, 200);
  const messageText = String(rawPayload?.message_text || '').trim().slice(0, 1500);
  const handoverId = rawPayload?.handover_id ? String(rawPayload.handover_id).trim().slice(0, 32) : null;
  const consentConfirmed = Boolean(rawPayload?.consent_confirmed);

  if (!ngoId || !ngoName) return { status: 422, error: 'ngo_id and ngo_name are required.' };
  if (!NGO_CONTACT_CHANNELS.includes(contactChannel)) {
    return { status: 422, error: 'Invalid contact_channel.' };
  }
  if (quantityKg !== null && (!Number.isFinite(quantityKg) || quantityKg < 0 || quantityKg > 5000)) {
    return { status: 422, error: 'quantity_kg must be between 0 and 5000.' };
  }

  if (handoverId) {
    const handover = await db
      .prepare('SELECT handover_id, business_id FROM donation_handovers WHERE handover_id = ?1')
      .bind(handoverId)
      .first();
    if (!handover) return { status: 404, error: `Referenced handover ${handoverId} was not found.` };
    if (handover.business_id !== businessId) {
      return { status: 403, error: 'Referenced handover belongs to another business.' };
    }
  }

  const contactId = `NGC-${crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`;
  const now = nowIsoSeconds();

  await db
    .prepare(
      `INSERT INTO ngo_contact_logs (
        contact_id, created_at, business_id, created_by_user_id, handover_id,
        ngo_id, ngo_name, ngo_source, contact_channel, food_category,
        quantity_kg, pickup_location, message_text, consent_confirmed
      ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)`
    )
    .bind(
      contactId,
      now,
      businessId,
      auth.user.user_id,
      handoverId,
      ngoId,
      ngoName,
      ngoSource,
      contactChannel,
      foodCategory,
      quantityKg,
      pickupLocation,
      messageText,
      consentConfirmed ? 1 : 0
    )
    .run();

  const created = await db
    .prepare(
      `SELECT n.*, b.name AS business_name
       FROM ngo_contact_logs n
       LEFT JOIN businesses b ON b.business_id = n.business_id
       WHERE n.contact_id = ?1`
    )
    .bind(contactId)
    .first();

  return { status: 201, data: mapNgoContactRow(created) };
}
