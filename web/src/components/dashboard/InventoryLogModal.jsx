import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Loader2, Sparkles, X } from 'lucide-react';
import { api } from '../../lib/api';
import { EASE_EDITORIAL } from '../../lib/motion';
import { StatusPill } from '../StatusPill';
import {
  CATEGORY_STORAGE_GUIDELINES,
  DONATION_OPTIONS,
  WASTE_REASONS,
  classifyWasteLevel,
} from '../../lib/workflow';

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildInitialForm(initialRecord, seedPrediction, metadata, activeBusiness) {
  if (initialRecord) {
    const preset = metadata.category_presets?.[initialRecord.food_category];
    return {
      business_id: initialRecord.business_id || activeBusiness?.business_id || '',
      date: initialRecord.date || getTodayDateString(),
      business_type: initialRecord.business_type || 'Supermarket',
      food_category: initialRecord.food_category || 'Prepared Food',
      purchase_quantity: String(initialRecord.purchase_quantity ?? 100),
      daily_demand: initialRecord.daily_demand !== null && initialRecord.daily_demand !== undefined ? String(initialRecord.daily_demand) : '',
      waste_quantity: String(initialRecord.waste_quantity ?? 0),
      shelf_life_days:
        initialRecord.shelf_life_days !== null && initialRecord.shelf_life_days !== undefined
          ? String(initialRecord.shelf_life_days)
          : String(preset?.median_shelf_life ?? 2),
      storage_temperature:
        initialRecord.storage_temperature !== null && initialRecord.storage_temperature !== undefined
          ? String(Number(Number(initialRecord.storage_temperature).toFixed(1)))
          : String(Number(Number(preset?.median_temp ?? 4.0).toFixed(1))),
      weather: initialRecord.weather || 'Sunny',
      promotion: initialRecord.promotion || 'No',
      waste_reason: initialRecord.waste_reason || 'Overproduction',
      donation_made: initialRecord.donation_made || 'No',
      notes: initialRecord.notes || '',
      prediction_id: initialRecord.prediction_id || '',
    };
  }

  if (seedPrediction) {
    return {
      business_id: seedPrediction.business_id || activeBusiness?.business_id || '',
      date: seedPrediction.prediction_date || getTodayDateString(),
      business_type: seedPrediction.business_type || 'Supermarket',
      food_category: seedPrediction.food_category || 'Prepared Food',
      purchase_quantity: String(seedPrediction.purchase_quantity ?? 120),
      daily_demand: String(seedPrediction.daily_demand ?? 95),
      waste_quantity: String(seedPrediction.predicted_waste_kg ?? 0),
      shelf_life_days: String(seedPrediction.shelf_life_days ?? 2),
      storage_temperature: String(Number(Number(seedPrediction.storage_temperature ?? 4.0).toFixed(1))),
      weather: seedPrediction.weather || 'Sunny',
      promotion: seedPrediction.promotion || 'No',
      waste_reason: Number(seedPrediction.predicted_waste_kg) > 0 ? 'Overproduction' : 'No Waste',
      donation_made: 'No',
      notes: `Logged from SVR prediction ${seedPrediction.prediction_id}`,
      prediction_id: seedPrediction.prediction_id || '',
    };
  }

  const defaultCat = 'Prepared Food';
  const preset = metadata.category_presets?.[defaultCat];
  return {
    business_id: activeBusiness?.business_id || '',
    date: getTodayDateString(),
    business_type: activeBusiness?.business_type || 'Supermarket',
    food_category: defaultCat,
    purchase_quantity: String(preset?.median_purchase ?? 102),
    daily_demand: String(preset?.median_demand ?? 92),
    waste_quantity: '6',
    shelf_life_days: String(preset?.median_shelf_life ?? 2),
    storage_temperature: String(Number(Number(preset?.median_temp ?? 4.0).toFixed(1))),
    weather: 'Sunny',
    promotion: 'No',
    waste_reason: 'Overproduction',
    donation_made: 'No',
    notes: '',
    prediction_id: '',
  };
}

export function InventoryLogModal({
  open,
  mode = 'create',
  initialRecord = null,
  seedPrediction = null,
  metadata,
  businesses = [],
  activeBusiness = null,
  apiStatus,
  onClose,
  onSave,
}) {
  const prefersReduced = useReducedMotion();
  const closeBtnRef = useRef(null);
  const previousFocusRef = useRef(null);
  const [form, setForm] = useState(() => buildInitialForm(initialRecord, seedPrediction, metadata, activeBusiness));
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [estimating, setEstimating] = useState(false);
  const [apiError, setApiError] = useState('');

  useEffect(() => {
    if (!open) return;
    setForm(buildInitialForm(initialRecord, seedPrediction, metadata, activeBusiness));
    setErrors({});
    setApiError('');
  }, [open, initialRecord, seedPrediction, metadata, activeBusiness]);

  useEffect(() => {
    if (!open) return undefined;
    previousFocusRef.current = document.activeElement;
    window.requestAnimationFrame(() => closeBtnRef.current?.focus());

    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [open, submitting, onClose]);

  if (typeof document === 'undefined') return null;

  const isEdit = mode === 'edit' && Boolean(initialRecord);
  const previewLevel = classifyWasteLevel(form.waste_quantity, form.purchase_quantity);
  const levelTone = previewLevel === 'High' ? 'coral' : previewLevel === 'Medium' ? 'amber' : 'lime';
  const categoryGuide = CATEGORY_STORAGE_GUIDELINES[form.food_category];
  const weatherChoices = metadata.weather_options || ['Sunny', 'Cloudy', 'Rainy', 'Hot'];
  const reasonChoices = metadata.waste_reasons || WASTE_REASONS;
  const donationChoices = metadata.donation_options || DONATION_OPTIONS;

  const handleChange = (field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (!isEdit && field === 'food_category') {
        const preset = metadata.category_presets?.[value];
        if (preset) {
          next.shelf_life_days = String(preset.median_shelf_life);
          next.storage_temperature = String(Number(Number(preset.median_temp).toFixed(1)));
        }
      }
      if (field === 'waste_quantity') {
        const w = Number(value);
        if (w === 0) next.waste_reason = 'No Waste';
        else if (w > 0 && prev.waste_reason === 'No Waste') next.waste_reason = 'Overproduction';
      }
      return next;
    });
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    setApiError('');
  };

  const validate = () => {
    const nextErrors = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) {
      nextErrors.date = 'Select a valid date (YYYY-MM-DD).';
    }
    const purchase = Number(form.purchase_quantity);
    if (form.purchase_quantity === '' || Number.isNaN(purchase) || purchase <= 0 || purchase > 5000) {
      nextErrors.purchase_quantity = 'Purchase quantity must be > 0 and <= 5,000 kg.';
    }
    if (form.daily_demand !== '') {
      const demand = Number(form.daily_demand);
      if (Number.isNaN(demand) || demand < 0 || demand > 5000) {
        nextErrors.daily_demand = 'Daily demand must be between 0 and 5,000 kg.';
      }
    }
    const waste = Number(form.waste_quantity);
    if (form.waste_quantity === '' || Number.isNaN(waste) || waste < 0 || waste > 5000) {
      nextErrors.waste_quantity = 'Waste quantity must be between 0 and 5,000 kg.';
    }
    if (form.shelf_life_days !== '') {
      const shelf = Number(form.shelf_life_days);
      if (Number.isNaN(shelf) || !Number.isInteger(shelf) || shelf < 1 || shelf > 60) {
        nextErrors.shelf_life_days = 'Shelf life must be a whole integer between 1 and 60 days.';
      }
    }
    if (form.storage_temperature !== '') {
      const temp = Number(form.storage_temperature);
      if (Number.isNaN(temp) || temp < -25 || temp > 50) {
        nextErrors.storage_temperature = 'Temperature must be between -25°C and 50°C.';
      }
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleEstimateWaste = async () => {
    if (apiStatus !== 'online') {
      setApiError('SVR estimation requires an online backend connection.');
      return;
    }
    const purchase = Number(form.purchase_quantity);
    const demand = form.daily_demand === '' ? purchase * 0.85 : Number(form.daily_demand);
    const shelf = form.shelf_life_days === '' ? 2 : Number(form.shelf_life_days);
    const temp = form.storage_temperature === '' ? 4 : Number(form.storage_temperature);
    if (!Number.isFinite(purchase) || purchase <= 0) {
      setErrors((prev) => ({ ...prev, purchase_quantity: 'Enter purchase quantity before estimating.' }));
      return;
    }

    setEstimating(true);
    setApiError('');
    try {
      const pred = await api.predictWaste({
        business_id: form.business_id || activeBusiness?.business_id || undefined,
        business_type: form.business_type,
        food_category: form.food_category,
        purchase_quantity: purchase,
        daily_demand: demand,
        shelf_life_days: Math.max(1, Math.round(shelf)),
        storage_temperature: temp,
        promotion: form.promotion,
        weather: form.weather === 'Unknown' ? 'Sunny' : form.weather,
        prediction_date: form.date || getTodayDateString(),
      });
      setForm((prev) => ({
        ...prev,
        waste_quantity: String(pred.predicted_waste_kg),
        daily_demand: prev.daily_demand === '' ? String(demand) : prev.daily_demand,
        waste_reason: pred.predicted_waste_kg > 0 && prev.waste_reason === 'No Waste' ? 'Overproduction' : prev.waste_reason,
        prediction_id: pred.prediction_id,
      }));
    } catch (err) {
      setApiError(err.message || 'Unable to run SVR waste estimate.');
    } finally {
      setEstimating(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    if (apiStatus !== 'online') {
      setApiError('Saving batch logs requires an online connection.');
      return;
    }

    setSubmitting(true);
    setApiError('');
    try {
      const payload = {
        ...(form.business_id && !isEdit ? { business_id: form.business_id } : {}),
        date: form.date,
        business_type: form.business_type,
        food_category: form.food_category,
        purchase_quantity: Number(form.purchase_quantity),
        daily_demand: form.daily_demand === '' ? null : Number(form.daily_demand),
        waste_quantity: Number(form.waste_quantity),
        shelf_life_days: form.shelf_life_days === '' ? null : Number(form.shelf_life_days),
        storage_temperature: form.storage_temperature === '' ? null : Number(form.storage_temperature),
        weather: form.weather,
        promotion: form.promotion,
        waste_reason: form.waste_reason,
        donation_made: form.donation_made,
        notes: form.notes.trim(),
        prediction_id: form.prediction_id || null,
      };
      await onSave(payload);
      onClose();
    } catch (err) {
      setApiError(err.message || 'Failed to save inventory log. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const fieldClass =
    'min-h-[38px] w-full rounded-lg border border-white/14 bg-[#0C0F08] px-3 py-1.5 text-xs text-[#F4F6EF] placeholder:text-[#848D78] transition-colors hover:border-white/28 focus:border-[#C6FA32] focus:outline-none focus:ring-2 focus:ring-[#C6FA32]/20';

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16, ease: EASE_EDITORIAL }}
          className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/75 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="inv-modal-title"
            initial={prefersReduced ? false : { opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: EASE_EDITORIAL }}
            className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-2xl border border-[#C6FA32]/28 bg-[#11150C] p-6 shadow-[0_24px_64px_rgba(0,0,0,0.85)]"
          >
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-tech text-[11px] uppercase tracking-wider text-[#C6FA32]">
                {isEdit ? `Edit Log · ${initialRecord.id}` : 'New Batch Entry'}
              </span>
              <StatusPill status={levelTone}>{previewLevel} Tier Preview</StatusPill>
            </div>
            <h2 id="inv-modal-title" className="mt-1 text-lg font-semibold tracking-tight text-[#F4F6EF]">
              {isEdit ? 'Update Operational Inventory Batch' : 'Log Inventory & Waste Batch'}
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#9CA590]">
              Saves directly to your workspace and recalculates live Dashboard &amp; Analysis metrics alongside the 2025 baseline.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close inventory modal"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-[#9CA590] transition hover:border-white/25 hover:text-[#F4F6EF]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          {!isEdit && businesses.length > 1 && (
            <div>
              <label htmlFor="log-business-profile" className="mb-1 block font-tech text-[11px] uppercase text-[#9CA590]">
                Business Profile
              </label>
              <select
                id="log-business-profile"
                value={form.business_id}
                onChange={(e) => {
                  const chosen = businesses.find((b) => b.business_id === e.target.value);
                  setForm((prev) => ({
                    ...prev,
                    business_id: e.target.value,
                    business_type: chosen?.business_type || prev.business_type,
                  }));
                }}
                className={`verdant-select ${fieldClass} font-tech`}
              >
                {businesses.map((b) => (
                  <option key={b.business_id} value={b.business_id}>
                    {b.name} ({b.business_type})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <label htmlFor="log-date" className="mb-1 block font-tech text-[11px] uppercase text-[#9CA590]">
                Batch Date
              </label>
              <input
                id="log-date"
                type="date"
                value={form.date}
                onChange={(e) => handleChange('date', e.target.value)}
                className={`${fieldClass} font-tech`}
              />
              {errors.date && <p className="mt-1 text-[11px] text-[#F49A87]">{errors.date}</p>}
            </div>

            <div>
              <label htmlFor="log-biz" className="mb-1 block font-tech text-[11px] uppercase text-[#9CA590]">
                Business Type
              </label>
              <select
                id="log-biz"
                value={form.business_type}
                onChange={(e) => handleChange('business_type', e.target.value)}
                className={`verdant-select ${fieldClass} font-tech`}
              >
                {metadata.business_types.map((bt) => (
                  <option key={bt} value={bt}>
                    {bt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="log-cat" className="mb-1 block font-tech text-[11px] uppercase text-[#9CA590]">
                Food Category
              </label>
              <select
                id="log-cat"
                value={form.food_category}
                onChange={(e) => handleChange('food_category', e.target.value)}
                className={`verdant-select ${fieldClass} font-tech`}
              >
                {metadata.food_categories.map((fc) => (
                  <option key={fc} value={fc}>
                    {fc}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <label htmlFor="log-purchase" className="mb-1 block font-tech text-[11px] uppercase text-[#9CA590]">
                Purchase Qty (kg)
              </label>
              <input
                id="log-purchase"
                type="number"
                step="0.5"
                min="0.5"
                max="5000"
                value={form.purchase_quantity}
                onChange={(e) => handleChange('purchase_quantity', e.target.value)}
                className={`${fieldClass} font-tech tabular-nums`}
              />
              {errors.purchase_quantity && (
                <p className="mt-1 text-[11px] text-[#F49A87]">{errors.purchase_quantity}</p>
              )}
            </div>

            <div>
              <label htmlFor="log-demand" className="mb-1 block font-tech text-[11px] uppercase text-[#9CA590]">
                Daily Demand (kg)
              </label>
              <input
                id="log-demand"
                type="number"
                step="0.5"
                min="0"
                max="5000"
                value={form.daily_demand}
                onChange={(e) => handleChange('daily_demand', e.target.value)}
                placeholder="Optional"
                className={`${fieldClass} font-tech tabular-nums`}
              />
              {errors.daily_demand && <p className="mt-1 text-[11px] text-[#F49A87]">{errors.daily_demand}</p>}
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-1">
                <label htmlFor="log-waste" className="font-tech text-[11px] uppercase text-[#9CA590]">
                  Waste Qty (kg)
                </label>
                {!isEdit && (
                  <button
                    type="button"
                    onClick={handleEstimateWaste}
                    disabled={estimating || apiStatus !== 'online'}
                    className="inline-flex items-center gap-1 font-tech text-[10.5px] text-[#C6FA32] hover:underline disabled:opacity-45"
                  >
                    {estimating ? (
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>SVR Fill</span>
                  </button>
                )}
              </div>
              <input
                id="log-waste"
                type="number"
                step="0.1"
                min="0"
                max="5000"
                value={form.waste_quantity}
                onChange={(e) => handleChange('waste_quantity', e.target.value)}
                className={`${fieldClass} font-tech tabular-nums`}
              />
              {errors.waste_quantity && <p className="mt-1 text-[11px] text-[#F49A87]">{errors.waste_quantity}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-4">
            <div>
              <label htmlFor="log-shelf" className="mb-1 block font-tech text-[11px] uppercase text-[#9CA590]">
                Shelf Life (days)
              </label>
              <input
                id="log-shelf"
                type="number"
                step="1"
                min="1"
                max="60"
                value={form.shelf_life_days}
                onChange={(e) => handleChange('shelf_life_days', e.target.value)}
                className={`${fieldClass} font-tech tabular-nums`}
              />
              {errors.shelf_life_days && <p className="mt-1 text-[11px] text-[#F49A87]">{errors.shelf_life_days}</p>}
            </div>

            <div>
              <label htmlFor="log-temp" className="mb-1 block font-tech text-[11px] uppercase text-[#9CA590]">
                Storage Temp (°C)
              </label>
              <input
                id="log-temp"
                type="number"
                step="0.1"
                min="-25"
                max="50"
                value={form.storage_temperature}
                onChange={(e) => handleChange('storage_temperature', e.target.value)}
                className={`${fieldClass} font-tech tabular-nums`}
              />
              {errors.storage_temperature && (
                <p className="mt-1 text-[11px] text-[#F49A87]">{errors.storage_temperature}</p>
              )}
            </div>

            <div>
              <label htmlFor="log-weather" className="mb-1 block font-tech text-[11px] uppercase text-[#9CA590]">
                Weather
              </label>
              <select
                id="log-weather"
                value={form.weather}
                onChange={(e) => handleChange('weather', e.target.value)}
                className={`verdant-select ${fieldClass} font-tech`}
              >
                {weatherChoices.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="log-promo" className="mb-1 block font-tech text-[11px] uppercase text-[#9CA590]">
                Promotion
              </label>
              <select
                id="log-promo"
                value={form.promotion}
                onChange={(e) => handleChange('promotion', e.target.value)}
                className={`verdant-select ${fieldClass} font-tech`}
              >
                {(metadata.promotion_options || ['No', 'Yes']).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="log-reason" className="mb-1 block font-tech text-[11px] uppercase text-[#9CA590]">
                Waste Reason
              </label>
              <select
                id="log-reason"
                value={form.waste_reason}
                onChange={(e) => handleChange('waste_reason', e.target.value)}
                className={`verdant-select ${fieldClass} font-tech`}
              >
                {reasonChoices.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="log-donation" className="mb-1 block font-tech text-[11px] uppercase text-[#9CA590]">
                Donation Status
              </label>
              <select
                id="log-donation"
                value={form.donation_made}
                onChange={(e) => handleChange('donation_made', e.target.value)}
                className={`verdant-select ${fieldClass} font-tech`}
              >
                {donationChoices.map((d) => (
                  <option key={d} value={d}>
                    {d === 'Yes' ? 'Yes — Surplus Donated' : d === 'No' ? 'No — Not Donated' : 'Unknown'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="log-notes" className="mb-1 block font-tech text-[11px] uppercase text-[#9CA590]">
              Operational Notes (optional)
            </label>
            <input
              id="log-notes"
              type="text"
              maxLength={500}
              value={form.notes}
              onChange={(e) => handleChange('notes', e.target.value)}
              placeholder={`Ref temp for ${form.food_category}: ${categoryGuide?.idealTempRange || 'Standard'}`}
              className={fieldClass}
            />
          </div>

          {apiError && (
            <div
              role="alert"
              className="rounded-xl border border-[#E86A50]/40 bg-[#E86A50]/10 px-3.5 py-2.5 text-xs text-[#F4B4A6]"
            >
              {apiError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
            <span className="font-tech text-[11px] text-[#9CA590]">
              {form.prediction_id ? `Linked forecast: ${form.prediction_id}` : `Ref band: ${categoryGuide?.idealTempRange || 'Standard'}`}
            </span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="min-h-[38px] rounded-full border border-white/15 bg-white/[0.04] px-4 py-1.5 font-tech text-xs text-[#D7DDD0] hover:border-white/30 hover:text-[#F4F6EF]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || apiStatus !== 'online'}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#C6FA32] px-5 py-1.5 text-xs font-semibold text-[#080A07] transition-colors hover:bg-[#D4FC65] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>{isEdit ? 'Save Changes' : 'Save Batch'}</span>
              </button>
            </div>
          </div>
        </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
