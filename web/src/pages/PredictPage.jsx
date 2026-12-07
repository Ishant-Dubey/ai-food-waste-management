import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  CloudRain,
  Cpu,
  Flame,
  Loader2,
  Sparkles,
  Store,
  Sun,
  ThermometerSnowflake,
  Utensils,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAppState } from '../context/AppContext';
import { OfflineBanner } from '../components/OfflineBanner';
import { PageHeader } from '../components/PageHeader';
import { StatusPill } from '../components/StatusPill';
import { SurfaceCard } from '../components/shared/SurfaceCard';
import {
  buildSearchString,
  CATEGORY_STORAGE_GUIDELINES,
  isTemperatureWithinRuleBand,
} from '../lib/workflow';

const BUSINESS_ICONS = {
  Supermarket: Store,
  Restaurant: Utensils,
  'Cloud Kitchen': ChefHat,
  Cafeteria: Building2,
};

const WEATHER_ICONS = {
  Sunny: Sun,
  Cloudy: Cloud,
  Rainy: CloudRain,
  Hot: Flame,
};

function getLocalDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function sliderBackground(val, min, max) {
  const pct = Math.max(0, Math.min(100, ((Number(val) - min) / (max - min)) * 100));
  return `linear-gradient(to right, #C6FA32 0%, #C6FA32 ${pct}%, rgba(255,255,255,0.12) ${pct}%, rgba(255,255,255,0.12) 100%)`;
}

const BASE_DEFAULT_FORM = {
  business_type: 'Supermarket',
  food_category: 'Prepared Food',
  purchase_quantity: '140',
  daily_demand: '95',
  shelf_life_days: '2',
  storage_temperature: '18.5',
  promotion: 'No',
  weather: 'Rainy',
  prediction_date: getLocalDateString(),
};

export function PredictPage() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { metadata, recordPrediction, latestPrediction, recentPredictions, apiStatus } = useAppState();

  const sourceParam = searchParams.get('source');
  const originatingId = searchParams.get('prediction_id');
  const routePrediction = location.state?.prediction;

  const matchedStoredPrediction = useMemo(() => {
    if (routePrediction) return routePrediction;
    if (originatingId) {
      return recentPredictions.find((p) => p.prediction_id === originatingId) || latestPrediction;
    }
    return latestPrediction;
  }, [routePrediction, originatingId, recentPredictions, latestPrediction]);

  const initialForm = useMemo(() => {
    const validBiz = metadata.business_types || [];
    const validCat = metadata.food_categories || [];
    const validWeather = metadata.weather_options || [];
    const validPromo = metadata.promotion_options || [];

    const fromParamOrBase = (key, fallback, validList) => {
      const val = searchParams.get(key);
      if (val && (!validList || validList.includes(val))) return val;
      return fallback;
    };

    const seedPred = routePrediction || (sourceParam === 'advisory' ? matchedStoredPrediction : null);
    const cat = fromParamOrBase('food_category', seedPred?.food_category || BASE_DEFAULT_FORM.food_category, validCat);
    const catPreset = metadata.category_presets?.[cat];

    return {
      business_type: fromParamOrBase(
        'business_type',
        seedPred?.business_type || BASE_DEFAULT_FORM.business_type,
        validBiz
      ),
      food_category: cat,
      purchase_quantity:
        searchParams.get('purchase_quantity') ??
        (seedPred?.purchase_quantity !== undefined
          ? String(seedPred.purchase_quantity)
          : sourceParam === 'analysis' && catPreset
            ? String(catPreset.median_purchase)
            : BASE_DEFAULT_FORM.purchase_quantity),
      daily_demand:
        searchParams.get('daily_demand') ??
        (seedPred?.daily_demand !== undefined
          ? String(seedPred.daily_demand)
          : sourceParam === 'analysis' && catPreset
            ? String(catPreset.median_demand)
            : BASE_DEFAULT_FORM.daily_demand),
      shelf_life_days:
        searchParams.get('shelf_life_days') ??
        (seedPred?.shelf_life_days !== undefined
          ? String(seedPred.shelf_life_days)
          : sourceParam === 'analysis' && catPreset
            ? String(catPreset.median_shelf_life)
            : BASE_DEFAULT_FORM.shelf_life_days),
      storage_temperature:
        searchParams.get('storage_temperature') ??
        (seedPred?.storage_temperature !== undefined
          ? String(seedPred.storage_temperature)
          : sourceParam === 'analysis' && catPreset
            ? String(catPreset.median_temp)
            : BASE_DEFAULT_FORM.storage_temperature),
      promotion: fromParamOrBase('promotion', seedPred?.promotion || BASE_DEFAULT_FORM.promotion, validPromo),
      weather: fromParamOrBase('weather', seedPred?.weather || BASE_DEFAULT_FORM.weather, validWeather),
      prediction_date:
        searchParams.get('prediction_date') || seedPred?.prediction_date || BASE_DEFAULT_FORM.prediction_date,
    };
  }, [searchParams, metadata, routePrediction, sourceParam, matchedStoredPrediction]);

  const [form, setForm] = useState(initialForm);
  const initialSnapshotRef = useRef(initialForm);
  const [scenarioModified, setScenarioModified] = useState(false);
  const [activeExampleProfile, setActiveExampleProfile] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState('');
  const [result, setResult] = useState(() => matchedStoredPrediction || null);
  const [showTechnical, setShowTechnical] = useState(false);

  // Sync only when URL params change explicitly via cross-page navigation
  const searchKey = searchParams.toString();
  useEffect(() => {
    if (searchKey || routePrediction) {
      setForm(initialForm);
      initialSnapshotRef.current = initialForm;
      setScenarioModified(false);
    }
  }, [searchKey, routePrediction]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedDateMeta = useMemo(() => {
    if (!form.prediction_date) return null;
    const d = new Date(`${form.prediction_date}T00:00:00`);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  }, [form.prediction_date]);

  const categoryGuide = CATEGORY_STORAGE_GUIDELINES[form.food_category];
  const numericPurchase = Math.max(0, Number(form.purchase_quantity) || 0);
  const numericDemand = Math.max(0, Number(form.daily_demand) || 0);
  const numericTemp = Number(form.storage_temperature);
  const projectedBuffer = Math.max(0, numericPurchase - numericDemand);
  const demandCoveragePct =
    numericPurchase > 0 ? Math.min(100, Math.round((numericDemand / numericPurchase) * 100)) : 0;

  const tempMin = categoryGuide?.tempMin ?? 0;
  const tempMax = categoryGuide?.tempMax ?? 8;
  const isTempSafe = isTemperatureWithinRuleBand(form.food_category, numericTemp);
  const tempNeedlePct = Number.isNaN(numericTemp)
    ? 50
    : Math.max(2, Math.min(98, ((numericTemp + 25) / 75) * 100));
  const safeBandLeftPct = Math.max(0, ((tempMin + 25) / 75) * 100);
  const safeBandWidthPct = Math.max(4, ((tempMax - tempMin) / 75) * 100);

  const handleFieldChange = (field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      const isDiff = Object.keys(next).some((k) => next[k] !== initialSnapshotRef.current[k]);
      setScenarioModified(isDiff);
      return next;
    });
    setActiveExampleProfile(null);
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    setApiError('');
  };

  const applyExampleProfile = (category) => {
    const preset = metadata.category_presets?.[category];
    if (!preset) return;
    setForm((prev) => ({
      ...prev,
      food_category: category,
      purchase_quantity: String(preset.median_purchase),
      daily_demand: String(preset.median_demand),
      shelf_life_days: String(preset.median_shelf_life),
      storage_temperature: String(preset.median_temp),
    }));
    setActiveExampleProfile(category);
    setScenarioModified(true);
    setErrors({});
    setApiError('');
  };

  const validate = () => {
    const nextErrors = {};
    const purchase = Number(form.purchase_quantity);
    const demand = Number(form.daily_demand);
    const shelfLife = Number(form.shelf_life_days);
    const temp = Number(form.storage_temperature);

    if (form.purchase_quantity === '' || Number.isNaN(purchase) || purchase <= 0 || purchase > 5000) {
      nextErrors.purchase_quantity = 'Enter a purchase quantity greater than 0 and up to 5,000 kg.';
    }
    if (form.daily_demand === '' || Number.isNaN(demand) || demand < 0 || demand > 5000) {
      nextErrors.daily_demand = 'Enter a valid daily demand between 0 and 5,000 kg.';
    }
    if (
      form.shelf_life_days === '' ||
      Number.isNaN(shelfLife) ||
      !Number.isInteger(shelfLife) ||
      shelfLife < 1 ||
      shelfLife > 60
    ) {
      nextErrors.shelf_life_days = 'Shelf life must be a whole integer between 1 and 60 days.';
    }
    if (form.storage_temperature === '' || Number.isNaN(temp) || temp < -25 || temp > 50) {
      nextErrors.storage_temperature = 'Storage temperature must be between -25°C and 50°C.';
    }
    if (!form.prediction_date) {
      nextErrors.prediction_date = 'Select a valid prediction date.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    if (apiStatus === 'offline') {
      setApiError('Live SVR inference is unavailable while Offline Snapshot Mode is active.');
      return;
    }

    setSubmitting(true);
    setApiError('');
    try {
      const response = await api.predictWaste({
        business_type: form.business_type,
        food_category: form.food_category,
        purchase_quantity: Number(form.purchase_quantity),
        daily_demand: Number(form.daily_demand),
        shelf_life_days: Number(form.shelf_life_days),
        storage_temperature: Number(form.storage_temperature),
        promotion: form.promotion,
        weather: form.weather,
        prediction_date: form.prediction_date,
      });
      setResult(response);
      recordPrediction(response);
      setScenarioModified(false);
      initialSnapshotRef.current = form;
    } catch (err) {
      setApiError(
        err.message ||
          'Unable to reach the FastAPI SVR prediction endpoint. Ensure uvicorn backend.main:app --port 8000 is running.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const inputBase =
    'min-h-[42px] w-full rounded-lg border bg-[#0C0F08] px-3.5 py-2 text-sm text-[#F4F6EF] transition-colors hover:border-white/28 focus:border-[#C6FA32]';

  const advisoryQueryString = result
    ? buildSearchString({
        source: 'predict',
        prediction_id: result.prediction_id,
        business_type: result.business_type,
        food_category: result.food_category,
        predicted_waste_kg: result.predicted_waste_kg,
        purchase_quantity: result.purchase_quantity,
        daily_demand: result.daily_demand,
        shelf_life_days: result.shelf_life_days,
        storage_temperature: result.storage_temperature,
      })
    : '';

  const contextOriginBadge = (() => {
    if (!sourceParam) return null;
    if (scenarioModified) return 'Scenario modified from synced parameters';
    if (sourceParam === 'analysis') return 'Synced from Analysis filters';
    if (sourceParam === 'dashboard') return 'Synced from Dashboard priority';
    if (sourceParam === 'advisory') return 'Returned from Donation Advisory';
    return null;
  })();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <OfflineBanner
        contextLabel="Live SVR inference requires the FastAPI backend"
        liveOnlyNote="Live predictions (/api/predict) are disabled offline; adjust inputs to preview order coverage and storage thresholds."
      />

      <PageHeader
        eyebrow="ML Regression Engine"
        title="Food Waste"
        accent="Predictor"
        description={
          <>
            Enter inventory, storage, and weather parameters to run live inference using the trained RBF Support Vector
            Regressor (<span className="font-tech text-xs text-[#C6FA32]">Test R² = 0.9531 · Test MAE ≈ 1.61 kg</span>).
          </>
        }
        rightSlot={
          contextOriginBadge && (
            <StatusPill status={scenarioModified ? 'amber' : 'limeOutline'}>{contextOriginBadge}</StatusPill>
          )
        }
      />

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Left Form Column */}
        <SurfaceCard as="form" onSubmit={handleSubmit} noValidate className="p-6 lg:col-span-7">
          {/* Example Profiles (Explicitly triggered, never silently overwriting edits) */}
          <div className="mb-6 border-b border-white/[0.08] pb-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="font-tech text-xs uppercase tracking-wider text-[#E4E9DC]">Example Profiles</span>
              <span className="font-tech text-[11.5px] text-[#9CA590]">
                Historical category medians (baseline starting values only)
              </span>
            </div>
            <p className="mb-3 text-[13px] text-[#9CA590]">
              Click a category below to populate representative dataset medians, or edit the fields directly for your
              batch.
            </p>
            <div className="flex flex-wrap gap-2">
              {metadata.food_categories.map((cat) => {
                const isApplied = activeExampleProfile === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={isApplied}
                    onClick={() => applyExampleProfile(cat)}
                    className={`min-h-[36px] rounded-full border px-3.5 py-1 font-tech text-xs transition-colors ${
                      isApplied
                        ? 'border-[#C6FA32] bg-[#C6FA32] font-semibold text-[#080A07]'
                        : 'border-white/14 bg-white/[0.03] text-[#D7DDD0] hover:border-[#C6FA32]/50 hover:text-[#C6FA32]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 1: Business & Environment */}
          <fieldset className="mb-6">
            <legend className="mb-4 font-tech text-xs uppercase tracking-wider text-[#C6FA32]">
              01 · Business &amp; Environmental Context
            </legend>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <span id="biz-type-label" className="mb-2 block text-[13px] font-medium text-[#E4E9DC]">
                  Business Type
                </span>
                <div
                  role="group"
                  aria-labelledby="biz-type-label"
                  className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
                >
                  {metadata.business_types.map((bt) => {
                    const Icon = BUSINESS_ICONS[bt] || Store;
                    const active = form.business_type === bt;
                    return (
                      <button
                        key={bt}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleFieldChange('business_type', bt)}
                        className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-3 py-2 text-left font-tech text-xs transition-colors ${
                          active
                            ? 'border-[#C6FA32] bg-[#C6FA32]/15 font-medium text-[#C6FA32]'
                            : 'border-white/12 bg-[#0C0F08] text-[#B4BCA9] hover:border-white/30 hover:text-[#F4F6EF]'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{bt}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="food_category" className="mb-1.5 block text-[13px] font-medium text-[#E4E9DC]">
                  Food Category
                </label>
                <select
                  id="food_category"
                  value={form.food_category}
                  onChange={(e) => handleFieldChange('food_category', e.target.value)}
                  className={`${inputBase} border-white/16`}
                >
                  {metadata.food_categories.map((fc) => (
                    <option key={fc} value={fc}>
                      {fc}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[12px] text-[#9CA590]">
                  Reference storage band: {categoryGuide?.idealTempRange || 'Category specific'}.
                </p>
              </div>

              <div>
                <span id="promo-status-label" className="mb-1.5 block text-[13px] font-medium text-[#E4E9DC]">
                  Promotion Status
                </span>
                <div
                  role="group"
                  aria-labelledby="promo-status-label"
                  className="grid min-h-[42px] grid-cols-2 gap-1.5 rounded-lg border border-white/16 bg-[#0C0F08] p-1"
                >
                  {metadata.promotion_options.map((opt) => {
                    const active = form.promotion === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleFieldChange('promotion', opt)}
                        className={`rounded-md py-1.5 font-tech text-xs transition-colors ${
                          active
                            ? 'bg-[#C6FA32] font-semibold text-[#080A07]'
                            : 'text-[#A3AC97] hover:text-[#F4F6EF]'
                        }`}
                      >
                        {opt === 'Yes' ? 'Active (Yes)' : 'None (No)'}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[12px] text-[#9CA590]">
                  Active markdowns or bundles accelerate same-day sell-through.
                </p>
              </div>

              <div className="sm:col-span-2">
                <span id="weather-label" className="mb-2 block text-[13px] font-medium text-[#E4E9DC]">
                  Weather Condition
                </span>
                <div role="group" aria-labelledby="weather-label" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {metadata.weather_options.map((w) => {
                    const WIcon = WEATHER_ICONS[w] || Sun;
                    const active = form.weather === w;
                    return (
                      <button
                        key={w}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleFieldChange('weather', w)}
                        className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl border px-3 py-2 font-tech text-xs transition-colors ${
                          active
                            ? 'border-[#C6FA32] bg-[#C6FA32]/15 font-medium text-[#C6FA32]'
                            : 'border-white/12 bg-[#0C0F08] text-[#B4BCA9] hover:border-white/30 hover:text-[#F4F6EF]'
                        }`}
                      >
                        <WIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{w}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="prediction_date" className="mb-1.5 block text-[13px] font-medium text-[#E4E9DC]">
                  Prediction Date
                </label>
                <input
                  id="prediction_date"
                  type="date"
                  value={form.prediction_date}
                  aria-invalid={Boolean(errors.prediction_date)}
                  aria-describedby={errors.prediction_date ? 'err-prediction-date' : 'help-prediction-date'}
                  onChange={(e) => handleFieldChange('prediction_date', e.target.value)}
                  className={`${inputBase} ${errors.prediction_date ? 'border-[#E86A50]' : 'border-white/16'}`}
                />
                {errors.prediction_date ? (
                  <p id="err-prediction-date" role="alert" className="mt-1.5 text-xs text-[#F49A87]">
                    {errors.prediction_date}
                  </p>
                ) : (
                  <p id="help-prediction-date" className="mt-1.5 font-tech text-[12px] text-[#9CA590]">
                    {selectedDateMeta
                      ? `${selectedDateMeta} · encoded into cyclical weekday & month sin/cos features`
                      : 'Select calendar date'}
                  </p>
                )}
              </div>
            </div>
          </fieldset>

          {/* Section 2: Inventory & Storage Parameters */}
          <fieldset className="border-t border-white/[0.08] pt-6">
            <legend className="mb-4 font-tech text-xs uppercase tracking-wider text-[#C6FA32]">
              02 · Inventory &amp; Storage Parameters
            </legend>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              {/* Purchase Quantity */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="purchase_quantity" className="text-[13px] font-medium text-[#E4E9DC]">
                    Purchase Quantity
                  </label>
                  <span className="font-tech text-[11.5px] text-[#9CA590]">1 – 5,000 kg</span>
                </div>
                <div className="relative flex items-center">
                  <input
                    id="purchase_quantity"
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="5000"
                    value={form.purchase_quantity}
                    aria-invalid={Boolean(errors.purchase_quantity)}
                    aria-describedby={errors.purchase_quantity ? 'err-purchase' : 'help-purchase'}
                    onChange={(e) => handleFieldChange('purchase_quantity', e.target.value)}
                    className={`${inputBase} pr-12 font-tech tabular-nums ${
                      errors.purchase_quantity ? 'border-[#E86A50]' : 'border-white/16'
                    }`}
                  />
                  <span className="pointer-events-none absolute right-3.5 font-tech text-xs text-[#9CA590]">kg</span>
                </div>
                <input
                  type="range"
                  aria-label="Purchase quantity slider (10 to 400 kg)"
                  min="10"
                  max="400"
                  step="1"
                  aria-valuemin={10}
                  aria-valuemax={400}
                  aria-valuenow={Math.min(400, Math.max(10, Number(form.purchase_quantity) || 10))}
                  aria-valuetext={`${form.purchase_quantity} kilograms`}
                  value={Math.min(400, Math.max(10, Number(form.purchase_quantity) || 10))}
                  onChange={(e) => handleFieldChange('purchase_quantity', e.target.value)}
                  style={{
                    background: sliderBackground(
                      Math.min(400, Math.max(10, Number(form.purchase_quantity) || 10)),
                      10,
                      400
                    ),
                  }}
                  className="verdant-range mt-3 w-full"
                />
                {errors.purchase_quantity ? (
                  <p id="err-purchase" role="alert" className="mt-1.5 text-xs text-[#F49A87]">
                    {errors.purchase_quantity}
                  </p>
                ) : (
                  <p id="help-purchase" className="mt-1.5 text-[12px] text-[#9CA590]">
                    Total batch ordered. Slider spans 10–400 kg; direct input supports up to 5,000 kg.
                  </p>
                )}
              </div>

              {/* Daily Demand */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="daily_demand" className="text-[13px] font-medium text-[#E4E9DC]">
                    Daily Demand
                  </label>
                  <span className="font-tech text-[11.5px] text-[#9CA590]">0 – 5,000 kg</span>
                </div>
                <div className="relative flex items-center">
                  <input
                    id="daily_demand"
                    type="number"
                    step="0.5"
                    min="0"
                    max="5000"
                    value={form.daily_demand}
                    aria-invalid={Boolean(errors.daily_demand)}
                    aria-describedby={errors.daily_demand ? 'err-demand' : 'help-demand'}
                    onChange={(e) => handleFieldChange('daily_demand', e.target.value)}
                    className={`${inputBase} pr-12 font-tech tabular-nums ${
                      errors.daily_demand ? 'border-[#E86A50]' : 'border-white/16'
                    }`}
                  />
                  <span className="pointer-events-none absolute right-3.5 font-tech text-xs text-[#9CA590]">kg</span>
                </div>
                <input
                  type="range"
                  aria-label="Daily demand slider (0 to 400 kg)"
                  min="0"
                  max="400"
                  step="1"
                  aria-valuemin={0}
                  aria-valuemax={400}
                  aria-valuenow={Math.min(400, Math.max(0, Number(form.daily_demand) || 0))}
                  aria-valuetext={`${form.daily_demand} kilograms`}
                  value={Math.min(400, Math.max(0, Number(form.daily_demand) || 0))}
                  onChange={(e) => handleFieldChange('daily_demand', e.target.value)}
                  style={{
                    background: sliderBackground(
                      Math.min(400, Math.max(0, Number(form.daily_demand) || 0)),
                      0,
                      400
                    ),
                  }}
                  className="verdant-range mt-3 w-full"
                />
                {errors.daily_demand ? (
                  <p id="err-demand" role="alert" className="mt-1.5 text-xs text-[#F49A87]">
                    {errors.daily_demand}
                  </p>
                ) : Number(form.daily_demand) > Number(form.purchase_quantity) && Number(form.purchase_quantity) > 0 ? (
                  <p id="help-demand" className="mt-1.5 text-[12px] text-[#C6FA32]">
                    Demand exceeds order volume — minimal leftover surplus expected.
                  </p>
                ) : (
                  <p id="help-demand" className="mt-1.5 text-[12px] text-[#9CA590]">
                    Expected consumption/sales. Slider spans 0–400 kg; direct input supports up to 5,000 kg.
                  </p>
                )}
              </div>

              {/* Shelf Life */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="shelf_life_days" className="text-[13px] font-medium text-[#E4E9DC]">
                    Shelf Life
                  </label>
                  <span className="font-tech text-[11.5px] text-[#9CA590]">1 – 60 days</span>
                </div>
                <div className="relative flex items-center">
                  <input
                    id="shelf_life_days"
                    type="number"
                    step="1"
                    min="1"
                    max="60"
                    value={form.shelf_life_days}
                    aria-invalid={Boolean(errors.shelf_life_days)}
                    aria-describedby={errors.shelf_life_days ? 'err-shelf' : 'help-shelf'}
                    onChange={(e) => handleFieldChange('shelf_life_days', e.target.value)}
                    className={`${inputBase} pr-14 font-tech tabular-nums ${
                      errors.shelf_life_days ? 'border-[#E86A50]' : 'border-white/16'
                    }`}
                  />
                  <span className="pointer-events-none absolute right-3.5 font-tech text-xs text-[#9CA590]">days</span>
                </div>
                <input
                  type="range"
                  aria-label="Shelf life slider (1 to 14 days)"
                  min="1"
                  max="14"
                  step="1"
                  aria-valuemin={1}
                  aria-valuemax={14}
                  aria-valuenow={Math.min(14, Math.max(1, Number(form.shelf_life_days) || 1))}
                  aria-valuetext={`${form.shelf_life_days} days`}
                  value={Math.min(14, Math.max(1, Number(form.shelf_life_days) || 1))}
                  onChange={(e) => handleFieldChange('shelf_life_days', e.target.value)}
                  style={{
                    background: sliderBackground(
                      Math.min(14, Math.max(1, Number(form.shelf_life_days) || 1)),
                      1,
                      14
                    ),
                  }}
                  className="verdant-range mt-3 w-full"
                />
                {errors.shelf_life_days ? (
                  <p id="err-shelf" role="alert" className="mt-1.5 text-xs text-[#F49A87]">
                    {errors.shelf_life_days}
                  </p>
                ) : (
                  <p id="help-shelf" className="mt-1.5 text-[12px] text-[#9CA590]">
                    Slider spans 1–14 days (dataset range); direct input allows up to 60 days.
                  </p>
                )}
              </div>

              {/* Storage Temperature */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="storage_temperature" className="text-[13px] font-medium text-[#E4E9DC]">
                    Storage Temperature
                  </label>
                  <span className={`font-tech text-[11.5px] ${isTempSafe ? 'text-[#C6FA32]' : 'text-[#F2CB57]'}`}>
                    {isTempSafe ? 'Within reference band' : 'Outside reference band'}
                  </span>
                </div>
                <div className="relative flex items-center">
                  <input
                    id="storage_temperature"
                    type="number"
                    step="0.5"
                    min="-25"
                    max="50"
                    value={form.storage_temperature}
                    aria-invalid={Boolean(errors.storage_temperature)}
                    aria-describedby={errors.storage_temperature ? 'err-temp' : 'help-temp'}
                    onChange={(e) => handleFieldChange('storage_temperature', e.target.value)}
                    className={`${inputBase} pr-11 font-tech tabular-nums ${
                      errors.storage_temperature ? 'border-[#E86A50]' : 'border-white/16'
                    }`}
                  />
                  <span className="pointer-events-none absolute right-3.5 font-tech text-xs text-[#9CA590]">°C</span>
                </div>
                <input
                  type="range"
                  aria-label="Storage temperature slider (-10 to 35 degrees Celsius)"
                  min="-10"
                  max="35"
                  step="0.5"
                  aria-valuemin={-10}
                  aria-valuemax={35}
                  aria-valuenow={Math.min(35, Math.max(-10, Number(form.storage_temperature) || 0))}
                  aria-valuetext={`${form.storage_temperature} degrees Celsius`}
                  value={Math.min(35, Math.max(-10, Number(form.storage_temperature) || 0))}
                  onChange={(e) => handleFieldChange('storage_temperature', e.target.value)}
                  style={{
                    background: sliderBackground(
                      Math.min(35, Math.max(-10, Number(form.storage_temperature) || 0)),
                      -10,
                      35
                    ),
                  }}
                  className="verdant-range mt-3 w-full"
                />
                {errors.storage_temperature ? (
                  <p id="err-temp" role="alert" className="mt-1.5 text-xs text-[#F49A87]">
                    {errors.storage_temperature}
                  </p>
                ) : (
                  <p id="help-temp" className="mt-1.5 text-[12px] text-[#9CA590]">
                    Reference window for {form.food_category}: {categoryGuide?.idealTempRange || 'Standard'}.
                  </p>
                )}
              </div>
            </div>

            {/* Pre-Inference Operational HUD */}
            <div className="verdant-sub-surface mt-6 grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between font-tech text-xs text-[#D7DDD0]">
                  <span>Calculated Order Coverage</span>
                  <span className="font-medium tabular-nums text-[#C6FA32]">{demandCoveragePct}%</span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className="h-full rounded-full bg-[#C6FA32] transition-[width] duration-200"
                    style={{ width: `${Math.max(4, demandCoveragePct)}%` }}
                  />
                </div>
                <p className="mt-2 text-[12px] leading-snug text-[#9CA590]">
                  Computed from inputs: Demand / Purchase ({numericDemand} / {numericPurchase || 0} kg). Unmatched
                  supply buffer:{' '}
                  <strong className="font-tech font-medium text-[#F4F6EF]">{projectedBuffer.toFixed(1)} kg</strong>.
                </p>
              </div>

              <div className="border-t border-white/[0.08] pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4">
                <div className="flex items-center justify-between gap-2 font-tech text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[#D7DDD0]">
                    <ThermometerSnowflake className="h-3.5 w-3.5 text-[#C6FA32]" aria-hidden="true" />
                    <span>Cold-Chain Spectrum</span>
                  </span>
                  <span className="text-[#E4E9DC]">{categoryGuide?.idealTempRange}</span>
                </div>
                <div
                  role="img"
                  aria-label={`Storage temperature ${numericTemp} degrees Celsius across minus 25 to plus 50 degrees scale. Reference safe window is ${categoryGuide?.idealTempRange}.`}
                  className="relative mt-3 h-2.5 w-full rounded-full bg-white/[0.08]"
                >
                  <div
                    style={{ left: `${safeBandLeftPct}%`, width: `${safeBandWidthPct}%` }}
                    className="absolute top-0 bottom-0 rounded-full bg-[#C6FA32]/40"
                    title={`Reference band: ${categoryGuide?.idealTempRange}`}
                  />
                  <span
                    style={{ left: `${tempNeedlePct}%` }}
                    className={`absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#080A07] transition-[left] duration-150 ${
                      isTempSafe ? 'bg-[#C6FA32]' : 'bg-[#E8B931]'
                    }`}
                  />
                </div>
                <div className="mt-1.5 flex justify-between font-tech text-[11px] text-[#9CA590]">
                  <span>-25°C scale</span>
                  <span className={isTempSafe ? 'text-[#C6FA32]' : 'text-[#F2CB57]'}>
                    Input: {Number.isNaN(numericTemp) ? '--' : `${numericTemp}°C`}
                  </span>
                  <span>+50°C</span>
                </div>
                <p className="mt-1 text-[11.5px] text-[#8C9580]">
                  Green bar = reference window; marker = your entered temperature.
                </p>
              </div>
            </div>
          </fieldset>

          {apiError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#E86A50]/40 bg-[#E86A50]/10 px-4 py-3 text-xs text-[#F4B4A6]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F08A75]" aria-hidden="true" />
              <span>{apiError}</span>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] pt-5">
            <span className="inline-flex items-center gap-2 font-tech text-xs text-[#9CA590]">
              {apiStatus === 'online' ? (
                <>
                  <span className="h-2 w-2 rounded-full bg-[#C6FA32]" aria-hidden="true" />
                  <span>Connected to SVR_Food_Waste.pkl</span>
                </>
              ) : (
                <>
                  <CloudOff className="h-3.5 w-3.5 text-[#E8B931]" aria-hidden="true" />
                  <span className="text-[#F2CB57]">Offline Snapshot Mode — live inference unavailable</span>
                </>
              )}
            </span>

            <button
              type="submit"
              disabled={submitting || apiStatus === 'offline'}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#C6FA32] px-6 py-2.5 text-sm font-semibold text-[#080A07] transition-colors hover:bg-[#D4FC65] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Running SVR Model...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Predict Waste</span>
                </>
              )}
            </button>
          </div>
        </SurfaceCard>

        {/* Right Result Column */}
        <div className="space-y-6 lg:sticky lg:top-24 lg:col-span-5">
          {!result ? (
            <SurfaceCard className="p-6">
              <div className="flex items-center gap-2 font-tech text-xs uppercase tracking-wider text-[#9CA590]">
                <Cpu className="h-4 w-4 text-[#C6FA32]" aria-hidden="true" />
                <span>Prediction Output</span>
              </div>
              <h2 className="mt-4 font-editorial text-3xl text-[#F4F6EF]">Ready for estimation</h2>
              <p className="mt-2 text-[13px] leading-relaxed text-[#A3AC97]">
                Enter batch parameters or load an Example Profile on the left, then select{' '}
                <strong className="font-semibold text-[#F4F6EF]">Predict Waste</strong> to run the trained RBF Support
                Vector Regressor.
              </p>
              <ul className="mt-5 space-y-2.5 border-t border-white/[0.08] pt-4 text-[13px] text-[#D7DDD0]">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#C6FA32]" aria-hidden="true" />
                  <span>Point estimate in kg and percentage of ordered batch</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#C6FA32]" aria-hidden="true" />
                  <span>Comparison against matching Business × Category historical records</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#C6FA32]" aria-hidden="true" />
                  <span>Operational reduction actions &amp; handoff to Donation Advisory</span>
                </li>
              </ul>
            </SurfaceCard>
          ) : (
            <SurfaceCard variant="accent" className="p-6" aria-live="polite">
              {/* 1 & 2: Predicted Waste Quantity + Risk Classification */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-tech text-xs uppercase tracking-wider text-[#C8D0BE]">
                  {result.prediction_id} · {result.weekday_name}
                </span>
                <StatusPill
                  status={
                    result.waste_level === 'High' ? 'coral' : result.waste_level === 'Medium' ? 'amber' : 'lime'
                  }
                >
                  {result.waste_level} Waste Tier
                </StatusPill>
              </div>

              <div className="mt-4 flex flex-wrap items-baseline justify-between gap-3">
                <div className="flex items-baseline gap-2">
                  <span className="font-sans text-5xl leading-none font-semibold tracking-tight text-[#F4F6EF] tabular-nums">
                    {Number(result.predicted_waste_kg).toFixed(2)}
                  </span>
                  <span className="font-tech text-lg font-medium text-[#C6FA32]">kg</span>
                </div>
                <div className="font-tech text-xs tabular-nums text-[#D7DDD0]">
                  {result.waste_percentage}% of {result.purchase_quantity} kg ordered
                </div>
              </div>

              <p className="mt-1.5 font-tech text-[11.5px] text-[#9CA590]">
                Tier thresholds: High ≥ 12 kg or ≥ 10% of order · Medium ≥ 3 kg or ≥ 3.5% · Low below thresholds
              </p>

              {/* 3: Relevant Operational Context & Peer Comparison */}
              <div className="verdant-sub-surface mt-5 space-y-3 p-4">
                <div className="text-[13px] text-[#E4E9DC]">
                  <strong>{result.business_type}</strong> · <strong>{result.food_category}</strong> ({result.purchase_quantity} kg
                  ordered vs. {result.daily_demand} kg demand · {result.shelf_life_days}d shelf ·{' '}
                  {result.storage_temperature}°C)
                </div>

                <div className="border-t border-white/[0.08] pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-tech text-xs">
                    <span className="text-[#9CA590]">Comparison vs Matching Historical Peers</span>
                    <span className="font-medium tabular-nums text-[#C6FA32]">
                      {result.predicted_waste_kg >= result.peer_avg_waste_kg ? '+' : ''}
                      {(result.predicted_waste_kg - result.peer_avg_waste_kg).toFixed(2)} kg delta
                    </span>
                  </div>

                  {(() => {
                    const maxRef = Math.max(result.predicted_waste_kg, result.peer_avg_waste_kg, 1);
                    return (
                      <div className="mt-2.5 space-y-2 font-tech text-xs">
                        <div className="flex items-center gap-2">
                          <span className="w-24 shrink-0 text-[#F4F6EF]">SVR Estimate</span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                            <div
                              style={{ width: `${Math.max(6, (result.predicted_waste_kg / maxRef) * 100)}%` }}
                              className="h-full rounded-full bg-[#C6FA32]"
                            />
                          </div>
                          <span className="w-16 text-right tabular-nums text-[#C6FA32]">
                            {result.predicted_waste_kg} kg
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-24 shrink-0 text-[#9CA590]">Peer Mean</span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                            <div
                              style={{ width: `${Math.max(6, (result.peer_avg_waste_kg / maxRef) * 100)}%` }}
                              className="h-full rounded-full bg-white/35"
                            />
                          </div>
                          <span className="w-16 text-right tabular-nums text-[#E4E9DC]">
                            {result.peer_avg_waste_kg} kg
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  <p className="mt-2.5 text-[12px] leading-snug text-[#9CA590]">
                    Peer mean is calculated across historical records matching{' '}
                    <span className="text-[#E4E9DC]">
                      {result.business_type} + {result.food_category}
                    </span>
                    {typeof result.peer_sample_count === 'number'
                      ? ` (n = ${result.peer_sample_count.toLocaleString('en-US')} records).`
                      : ' in the 8,000-row dataset.'}
                  </p>
                </div>
              </div>

              {/* 4: Reduction Recommendations */}
              <div className="mt-6 border-t border-white/[0.08] pt-5">
                <h3 className="font-tech text-xs uppercase tracking-wider text-[#C6FA32]">
                  Reduction Recommendations
                </h3>
                <div className="mt-3 space-y-3">
                  {result.recommendations.map((rec, index) => (
                    <div key={index} className="border-l-2 border-[#C6FA32]/50 pl-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-[#F4F6EF]">{rec.title}</span>
                        <StatusPill status={rec.priority === 'High' ? 'amber' : 'neutral'}>{rec.priority}</StatusPill>
                      </div>
                      <p className="mt-1 text-[13px] leading-relaxed text-[#A3AC97]">{rec.detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* 5: Donation Advisory Handoff */}
              <div className="verdant-sub-surface mt-6 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-tech text-xs font-medium text-[#C6FA32]">Donation Advisory Preview</span>
                  <span className="font-tech text-[11.5px] text-[#E4E9DC]">
                    {result.donation_advisory.readiness_tier}
                  </span>
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-[#B4BCA9]">
                  {result.donation_advisory.readiness_summary}
                </p>
                <Link
                  to={`/donations${advisoryQueryString}`}
                  state={{ prediction: result }}
                  className="mt-4 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-full bg-[#C6FA32] px-4 py-2 text-xs font-semibold text-[#080A07] transition-colors hover:bg-[#D4FC65]"
                >
                  <span>Continue to Donation Advisory</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              {/* 6: Collapsible Technical Details */}
              <div className="mt-4 border-t border-white/[0.08] pt-3">
                <button
                  type="button"
                  aria-expanded={showTechnical}
                  aria-controls="svr-technical-details"
                  onClick={() => setShowTechnical((v) => !v)}
                  className="flex min-h-[36px] w-full items-center justify-between font-tech text-xs text-[#9CA590] transition hover:text-[#F4F6EF]"
                >
                  <span>Technical Details &amp; Cyclical Features</span>
                  {showTechnical ? (
                    <ChevronUp className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                {showTechnical && (
                  <div id="svr-technical-details" className="mt-2.5 space-y-2">
                    <p className="text-[12px] text-[#9CA590]">
                      Point estimate from SVR (RBF, C=100, γ=0.01, ε=1.0). Historical test MAE across 1,600 held-out
                      records is 1.61 kg.
                    </p>
                    <pre className="overflow-x-auto rounded-lg border border-white/[0.08] bg-black/50 p-3 font-tech text-[11.5px] text-[#D7DDD0]">
                      {JSON.stringify(
                        {
                          prediction_id: result.prediction_id,
                          created_at: result.created_at,
                          raw_svr_output_kg: result.raw_prediction_kg,
                          clamped_output_kg: result.predicted_waste_kg,
                          ...result.cyclical_features,
                        },
                        null,
                        2
                      )}
                    </pre>
                  </div>
                )}
              </div>
            </SurfaceCard>
          )}
        </div>
      </div>
    </div>
  );
}
