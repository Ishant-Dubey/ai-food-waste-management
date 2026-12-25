import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  CloudRain,
  Cpu,
  Flame,
  HeartHandshake,
  RotateCcw,
  Sparkles,
  Store,
  Sun,
  Utensils,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuthState, useDataState, useStatusState } from '../context/AppContext';
import { OfflineBanner } from '../components/OfflineBanner';
import { PageHeader } from '../components/PageHeader';
import { StatusPill } from '../components/StatusPill';
import { SurfaceCard } from '../components/shared/SurfaceCard';
import { CountUpMetric } from '../components/motion/MotionPrimitives';
import {
  AnimatedColdChainSpectrum,
  AnimatedRadialGauge,
  EvaluatingScannerCard,
  WizardStepFooter,
  WizardStepHeader,
  WizardStepSlide,
} from '../components/shared/GuidedWizard';
import { EASE_EDITORIAL } from '../lib/motion';
import { buildSearchString, CATEGORY_STORAGE_GUIDELINES } from '../lib/workflow';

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
  return `linear-gradient(to right, #B4EE2B 0%, #B4EE2B ${pct}%, rgba(255,255,255,0.12) ${pct}%, rgba(255,255,255,0.12) 100%)`;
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
  const prefersReduced = useReducedMotion();
  const { metadata, recordPrediction, latestPrediction, recentPredictions } = useDataState();
  const { activeBusiness } = useAuthState();
  const { apiStatus } = useStatusState();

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
        seedPred?.business_type || activeBusiness?.business_type || BASE_DEFAULT_FORM.business_type,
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

  const returningToResult = Boolean(routePrediction && sourceParam === 'advisory');
  const [form, setForm] = useState(initialForm);
  const initialSnapshotRef = useRef(initialForm);
  const [scenarioModified, setScenarioModified] = useState(false);
  const [activeExampleProfile, setActiveExampleProfile] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState('');
  const [result, setResult] = useState(() => (returningToResult ? routePrediction : matchedStoredPrediction || null));
  const [showTechnical, setShowTechnical] = useState(false);

  const [currentStep, setCurrentStep] = useState(() => (returningToResult ? 3 : 0));
  const [direction, setDirection] = useState(1);
  const [highestStep, setHighestStep] = useState(() => (returningToResult ? 3 : 2));

  // Sync only when URL params change explicitly via cross-page navigation
  const searchKey = searchParams.toString();
  useEffect(() => {
    if (searchKey || routePrediction) {
      setForm(initialForm);
      initialSnapshotRef.current = initialForm;
      setScenarioModified(false);
      if (routePrediction && sourceParam === 'advisory') {
        setResult(routePrediction);
        setCurrentStep(3);
        setHighestStep(3);
      } else if (searchKey) {
        setCurrentStep(0);
      }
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
  const projectedBuffer = Math.max(0, numericPurchase - numericDemand);
  const demandCoveragePct =
    numericPurchase > 0 ? Math.min(100, Math.round((numericDemand / numericPurchase) * 100)) : 0;

  const goToStep = (nextStep) => {
    if (nextStep === currentStep) return;
    setDirection(nextStep > currentStep ? 1 : -1);
    setCurrentStep(nextStep);
    setHighestStep((prev) => Math.max(prev, nextStep));
  };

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

  const validateStep = (stepIndex) => {
    const nextErrors = {};
    if (stepIndex === 1 || stepIndex === -1) {
      if (!form.prediction_date) {
        nextErrors.prediction_date = 'Select a valid prediction date.';
      }
    }
    if (stepIndex === 2 || stepIndex === -1) {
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
    }

    setErrors((prev) => ({ ...prev, ...nextErrors }));
    return Object.keys(nextErrors).length === 0;
  };

  const handleNextStep = () => {
    if (!validateStep(currentStep)) return;
    goToStep(currentStep + 1);
  };

  const runPredictionRequest = async () => {
    if (!validateStep(-1)) return;
    if (apiStatus === 'offline') {
      setApiError('Live SVR inference is unavailable while Offline Snapshot Mode is active.');
      return;
    }

    setDirection(1);
    setCurrentStep(3);
    setHighestStep(3);
    setSubmitting(true);
    setApiError('');
    try {
      const response = await api.predictWaste({
        business_id: activeBusiness?.business_id || undefined,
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
          'Unable to reach the forecast service. Please check your connection and try again.'
      );
      setCurrentStep(2);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (currentStep < 2) {
      handleNextStep();
      return;
    }
    await runPredictionRequest();
  };

  const resultMatchesForm = Boolean(
    result &&
      result.business_type === form.business_type &&
      result.food_category === form.food_category &&
      Number(result.purchase_quantity) === Number(form.purchase_quantity) &&
      Number(result.daily_demand) === Number(form.daily_demand) &&
      Number(result.shelf_life_days) === Number(form.shelf_life_days) &&
      Number(result.storage_temperature) === Number(form.storage_temperature) &&
      result.promotion === form.promotion &&
      result.weather === form.weather &&
      result.prediction_date === form.prediction_date
  );

  const inputBase =
    'min-h-[42px] w-full rounded-lg border bg-[#0D100B] px-3.5 py-2 text-sm text-[#F5F7F2] placeholder:text-[#858F7D] transition-colors hover:border-white/28 focus:border-[#B4EE2B] focus:outline-none focus:ring-2 focus:ring-[#B4EE2B]/20';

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

  const wizardSteps = [
    { id: 'facility', eyebrow: 'Step 01', title: 'Facility & Food' },
    { id: 'context', eyebrow: 'Step 02', title: 'Weather & Date' },
    { id: 'inventory', eyebrow: 'Step 03', title: 'Batch & Storage' },
    { id: 'result', eyebrow: 'Step 04', title: 'Forecast Result', isResult: true, hasResult: Boolean(result) },
  ];

  const summaryChips = [
    { label: 'Facility', value: form.business_type, stepIndex: 0 },
    { label: 'Category', value: form.food_category, stepIndex: 0 },
    { label: 'Weather', value: form.weather, stepIndex: 1 },
    { label: 'Order', value: `${form.purchase_quantity || 0} kg`, stepIndex: 2 },
    { label: 'Temp', value: `${form.storage_temperature || 0}°C`, stepIndex: 2 },
  ];

  const tierColor =
    result?.waste_level === 'High' ? '#E86F51' : result?.waste_level === 'Medium' ? '#EAB308' : '#B4EE2B';

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <OfflineBanner
        contextLabel="Live forecasting and saving are unavailable offline"
        liveOnlyNote="Live predictions are disabled offline; adjust inputs to preview order coverage and storage thresholds."
      />

      <PageHeader
        eyebrow="Guided ML Regression"
        title="Food Waste"
        accent="Predictor"
        description={
          <>
            Walk through facility profile, environmental context, and batch storage to animate an RBF Support Vector
            Regressor forecast (<span className="font-tech text-xs text-[#B4EE2B]">Test R² = 0.9531 · MAE ≈ 1.61 kg</span>).
          </>
        }
        rightSlot={
          contextOriginBadge && (
            <StatusPill
              status={scenarioModified ? 'amber' : 'limeOutline'}
              className="min-h-[38px] whitespace-nowrap"
            >
              {contextOriginBadge}
            </StatusPill>
          )
        }
      />

      <WizardStepHeader
        steps={wizardSteps}
        currentStep={currentStep}
        highestUnlockedStep={result ? 3 : Math.max(highestStep, 2)}
        onSelectStep={goToStep}
        summaryChips={summaryChips}
        layoutId="predict-wizard-pill"
      />

      {currentStep < 3 ? (
        <SurfaceCard as="form" onSubmit={handleSubmit} noValidate className="p-6 sm:p-8">
          <WizardStepSlide stepKey={`predict-step-${currentStep}`} direction={direction}>
            {currentStep === 0 && (
              <div className="space-y-6">
                {/* Example Profiles */}
                <div className="border-b border-white/[0.08] pb-5">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-tech text-xs uppercase tracking-wider text-[#B4EE2B]">
                      Quick Presets · Example Profiles
                    </span>
                    <span className="font-tech text-[11.5px] text-[#A2AD9B]">
                      Populates category medians across later steps
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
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
                              ? 'border-[#B4EE2B] bg-[#B4EE2B] font-semibold text-[#070907]'
                              : 'border-white/14 bg-white/[0.03] text-[#D5DCCF] hover:border-[#B4EE2B]/50 hover:text-[#B4EE2B]'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Business Type */}
                <div>
                  <span id="biz-type-label" className="mb-2.5 block text-sm font-medium text-[#F5F7F2]">
                    1. Which facility type is managing this batch?
                  </span>
                  <div
                    role="group"
                    aria-labelledby="biz-type-label"
                    className="grid grid-cols-2 gap-3 sm:grid-cols-4"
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
                          className={`flex min-h-[56px] items-center gap-2.5 rounded-xl border px-3.5 py-3 text-left font-tech text-xs transition-colors ${
                            active
                              ? 'border-[#B4EE2B] bg-[#B4EE2B]/15 font-medium text-[#B4EE2B]'
                              : 'border-white/12 bg-[#0A0D08]/45 text-[#B2BCAA] hover:border-white/30 hover:bg-[#151B10] hover:text-[#F5F7F2]'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span className="truncate">{bt}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Food Category */}
                <div>
                  <span id="food-cat-label" className="mb-2.5 block text-sm font-medium text-[#F5F7F2]">
                    2. What food category are you forecasting?
                  </span>
                  <div role="group" aria-labelledby="food-cat-label" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {metadata.food_categories.map((fc) => {
                      const active = form.food_category === fc;
                      const guide = CATEGORY_STORAGE_GUIDELINES[fc];
                      return (
                        <button
                          key={fc}
                          type="button"
                          aria-pressed={active}
                          onClick={() => handleFieldChange('food_category', fc)}
                          className={`rounded-xl border px-3.5 py-3 text-left transition-colors ${
                            active
                              ? 'border-[#B4EE2B] bg-[#B4EE2B]/12 text-[#F5F7F2]'
                              : 'border-white/12 bg-[#0A0D08]/45 text-[#C7D0C0] hover:border-white/28 hover:bg-[#151B10]'
                          }`}
                        >
                          <div className={`text-sm font-medium ${active ? 'text-[#B4EE2B]' : 'text-[#F5F7F2]'}`}>
                            {fc}
                          </div>
                          <div className="mt-0.5 font-tech text-[11px] text-[#A2AD9B]">
                            {guide?.idealTempRange || 'Standard window'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2.5 text-[12px] text-[#A2AD9B]">
                    Reference storage band for {form.food_category}: {categoryGuide?.idealTempRange || 'Standard'}.
                  </p>
                </div>
              </div>
            )}

            {currentStep === 1 && (
              <div className="space-y-6">
                {/* Weather Condition */}
                <div>
                  <span id="weather-label" className="mb-2.5 block text-sm font-medium text-[#F5F7F2]">
                    3. What is the expected weather condition?
                  </span>
                  <div role="group" aria-labelledby="weather-label" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {metadata.weather_options.map((w) => {
                      const WIcon = WEATHER_ICONS[w] || Sun;
                      const active = form.weather === w;
                      return (
                        <button
                          key={w}
                          type="button"
                          aria-pressed={active}
                          onClick={() => handleFieldChange('weather', w)}
                          className={`flex min-h-[54px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 font-tech text-xs transition-colors ${
                            active
                              ? 'border-[#B4EE2B] bg-[#B4EE2B]/15 font-medium text-[#B4EE2B]'
                              : 'border-white/12 bg-[#0A0D08]/45 text-[#B2BCAA] hover:border-white/30 hover:bg-[#151B10] hover:text-[#F5F7F2]'
                          }`}
                        >
                          <WIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{w}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  {/* Promotion Status */}
                  <div>
                    <span id="promo-status-label" className="mb-2 block text-sm font-medium text-[#F5F7F2]">
                      4. Is a discount or promotion active?
                    </span>
                    <div
                      role="group"
                      aria-labelledby="promo-status-label"
                      className="grid min-h-[44px] grid-cols-2 gap-2 rounded-xl border border-white/14 bg-[#0A0D08]/55 p-1.5"
                    >
                      {metadata.promotion_options.map((opt) => {
                        const active = form.promotion === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            aria-pressed={active}
                            onClick={() => handleFieldChange('promotion', opt)}
                            className={`rounded-lg py-2 font-tech text-xs transition-colors ${
                              active
                                ? 'bg-[#B4EE2B] font-semibold text-[#070907]'
                                : 'text-[#A9B3A1] hover:text-[#F5F7F2]'
                            }`}
                          >
                            {opt === 'Yes' ? 'Active (Yes)' : 'None (No)'}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-2 text-[12px] text-[#A2AD9B]">
                      Active markdowns or bundles accelerate same-day sell-through.
                    </p>
                  </div>

                  {/* Prediction Date */}
                  <div>
                    <label htmlFor="prediction_date" className="mb-2 block text-sm font-medium text-[#F5F7F2]">
                      5. Forecast target date
                    </label>
                    <input
                      id="prediction_date"
                      type="date"
                      value={form.prediction_date}
                      aria-invalid={Boolean(errors.prediction_date)}
                      aria-describedby={errors.prediction_date ? 'err-prediction-date' : 'help-prediction-date'}
                      onChange={(e) => handleFieldChange('prediction_date', e.target.value)}
                      className={`${inputBase} ${errors.prediction_date ? 'border-[#E86F51]' : 'border-white/16'}`}
                    />
                    {errors.prediction_date ? (
                      <p id="err-prediction-date" role="alert" className="mt-1.5 text-xs text-[#F39F8B]">
                        {errors.prediction_date}
                      </p>
                    ) : (
                      <p id="help-prediction-date" className="mt-2 font-tech text-[12px] text-[#A2AD9B]">
                        {selectedDateMeta
                          ? `${selectedDateMeta} · cyclical weekday/month encoding`
                          : 'Select calendar date'}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {currentStep === 2 && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  {/* Purchase Quantity */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label htmlFor="purchase_quantity" className="text-[13px] font-medium text-[#E4E9DF]">
                        Purchase Quantity
                      </label>
                      <span className="font-tech text-[11.5px] text-[#A2AD9B]">1 – 5,000 kg</span>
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
                          errors.purchase_quantity ? 'border-[#E86F51]' : 'border-white/16'
                        }`}
                      />
                      <span className="pointer-events-none absolute right-3.5 font-tech text-xs text-[#A2AD9B]">kg</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Purchase quantity slider (10 to 400 kg)"
                      min="10"
                      max="400"
                      step="1"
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
                      <p id="err-purchase" role="alert" className="mt-1.5 text-xs text-[#F39F8B]">
                        {errors.purchase_quantity}
                      </p>
                    ) : (
                      <p id="help-purchase" className="mt-1.5 text-[12px] text-[#A2AD9B]">
                        Total batch ordered (slider 10–400 kg; direct input up to 5,000 kg).
                      </p>
                    )}
                  </div>

                  {/* Daily Demand */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label htmlFor="daily_demand" className="text-[13px] font-medium text-[#E4E9DF]">
                        Daily Demand
                      </label>
                      <span className="font-tech text-[11.5px] text-[#A2AD9B]">0 – 5,000 kg</span>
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
                          errors.daily_demand ? 'border-[#E86F51]' : 'border-white/16'
                        }`}
                      />
                      <span className="pointer-events-none absolute right-3.5 font-tech text-xs text-[#A2AD9B]">kg</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Daily demand slider (0 to 400 kg)"
                      min="0"
                      max="400"
                      step="1"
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
                      <p id="err-demand" role="alert" className="mt-1.5 text-xs text-[#F39F8B]">
                        {errors.daily_demand}
                      </p>
                    ) : (
                      <p id="help-demand" className="mt-1.5 text-[12px] text-[#A2AD9B]">
                        Expected consumption/sales (slider 0–400 kg).
                      </p>
                    )}
                  </div>

                  {/* Shelf Life */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label htmlFor="shelf_life_days" className="text-[13px] font-medium text-[#E4E9DF]">
                        Shelf Life
                      </label>
                      <span className="font-tech text-[11.5px] text-[#A2AD9B]">1 – 60 days</span>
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
                          errors.shelf_life_days ? 'border-[#E86F51]' : 'border-white/16'
                        }`}
                      />
                      <span className="pointer-events-none absolute right-3.5 font-tech text-xs text-[#A2AD9B]">
                        days
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Shelf life slider (1 to 14 days)"
                      min="1"
                      max="14"
                      step="1"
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
                      <p id="err-shelf" role="alert" className="mt-1.5 text-xs text-[#F39F8B]">
                        {errors.shelf_life_days}
                      </p>
                    ) : (
                      <p id="help-shelf" className="mt-1.5 text-[12px] text-[#A2AD9B]">
                        Slider spans 1–14 days; direct input up to 60 days.
                      </p>
                    )}
                  </div>

                  {/* Storage Temperature */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label htmlFor="storage_temperature" className="text-[13px] font-medium text-[#E4E9DF]">
                        Storage Temperature
                      </label>
                      <span className="font-tech text-[11.5px] text-[#A2AD9B]">-25°C – 50°C</span>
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
                          errors.storage_temperature ? 'border-[#E86F51]' : 'border-white/16'
                        }`}
                      />
                      <span className="pointer-events-none absolute right-3.5 font-tech text-xs text-[#A2AD9B]">°C</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Storage temperature slider (-10 to 35 degrees Celsius)"
                      min="-10"
                      max="35"
                      step="0.5"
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
                    {errors.storage_temperature && (
                      <p id="err-temp" role="alert" className="mt-1.5 text-xs text-[#F39F8B]">
                        {errors.storage_temperature}
                      </p>
                    )}
                  </div>
                </div>

                {/* Live Pre-Inference HUD */}
                <div className="verdant-sub-surface grid grid-cols-1 gap-5 p-4 sm:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between font-tech text-xs text-[#D5DCCF]">
                      <span>Order Coverage</span>
                      <span className="font-medium tabular-nums text-[#B4EE2B]">{demandCoveragePct}%</span>
                    </div>
                    <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                      <div
                        className="h-full rounded-full bg-[#B4EE2B] transition-[width] duration-200"
                        style={{ width: `${Math.max(4, demandCoveragePct)}%` }}
                      />
                    </div>
                    <p className="mt-2 text-[12px] text-[#A2AD9B]">
                      Supply buffer:{' '}
                      <strong className="font-tech font-medium text-[#F5F7F2]">{projectedBuffer.toFixed(1)} kg</strong>
                    </p>
                  </div>

                  <div className="border-t border-white/[0.08] pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5">
                    <AnimatedColdChainSpectrum
                      foodCategory={form.food_category}
                      temperature={form.storage_temperature}
                    />
                  </div>
                </div>
              </div>
            )}
          </WizardStepSlide>

          {apiError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#E86F51]/40 bg-[#E86F51]/10 px-4 py-3 text-xs text-[#F6BEB0]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E86F51]" aria-hidden="true" />
              <span>{apiError}</span>
            </div>
          )}

          <WizardStepFooter
            onBack={currentStep > 0 ? () => goToStep(currentStep - 1) : undefined}
            backLabel={currentStep === 1 ? 'Facility & Food' : 'Weather & Date'}
            onNext={currentStep < 2 ? handleNextStep : undefined}
            nextType={currentStep === 2 ? 'submit' : 'button'}
            nextLabel={
              currentStep === 0
                ? 'Next: Weather & Date'
                : currentStep === 1
                  ? 'Next: Batch & Storage'
                  : 'Run SVR Forecast'
            }
            nextDisabled={currentStep === 2 && (submitting || apiStatus === 'offline')}
            nextIcon={currentStep === 2 ? <Sparkles className="h-4 w-4" aria-hidden="true" /> : undefined}
            leftStatus={
              currentStep === 2 ? (
                <span className="inline-flex items-center gap-2 font-tech text-xs text-[#A2AD9B]">
                  {apiStatus === 'online' ? (
                    <>
                      <span className="verdant-live-dot h-2 w-2 bg-[#B4EE2B] text-[#B4EE2B]" aria-hidden="true" />
                      <span>SVR Ready</span>
                    </>
                  ) : (
                    <>
                      <CloudOff className="h-3.5 w-3.5 text-[#EAB308]" aria-hidden="true" />
                      <span className="text-[#F5C842]">Offline Mode</span>
                    </>
                  )}
                </span>
              ) : null
            }
          />
        </SurfaceCard>
      ) : (
        <WizardStepSlide
          stepKey={submitting ? 'predict-loading' : `predict-result-${result?.prediction_id || 'empty'}`}
          direction={direction}
        >
          {submitting ? (
            <EvaluatingScannerCard
              title="Running RBF Support Vector Regressor"
              subtitle="Scaling inventory & cyclical calendar features against the trained waste model."
              stages={['Scaling inputs', 'Evaluating RBF kernel', 'Benchmarking historical peers']}
            />
          ) : result ? (
            <div className="space-y-6" aria-live="polite">
              {/* Hero Animated Forecast Stage */}
              <SurfaceCard variant="accent" className="p-6 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-tech text-xs uppercase tracking-wider text-[#C7D0C0]">
                    {result.prediction_id} · {result.weekday_name} · {result.business_type} · {result.food_category}
                  </span>
                  <StatusPill
                    status={
                      result.waste_level === 'High' ? 'coral' : result.waste_level === 'Medium' ? 'amber' : 'lime'
                    }
                  >
                    {result.waste_level} Waste Tier
                  </StatusPill>
                </div>

                {!resultMatchesForm && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EAB308]/35 bg-[#EAB308]/10 px-3.5 py-2.5 text-xs text-[#F5C842]">
                    <span>
                      Inputs differ from this forecast ({result.prediction_id}). Run SVR to compute a fresh estimate for
                      your current inputs.
                    </span>
                    <button
                      type="button"
                      disabled={submitting || apiStatus === 'offline'}
                      onClick={runPredictionRequest}
                      className="rounded-full bg-[#B4EE2B] px-3.5 py-1 font-tech text-[11px] font-semibold text-[#070907] transition-colors hover:bg-[#C8F75E] disabled:opacity-50"
                    >
                      Run Forecast Now
                    </button>
                  </div>
                )}

                <div className="mt-6 grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
                  {/* Animated Radial Gauge */}
                  <div className="flex flex-col items-center justify-center lg:col-span-5">
                    <AnimatedRadialGauge
                      percentage={Math.min(100, result.waste_percentage)}
                      color={tierColor}
                      size={188}
                      strokeWidth={12}
                      animationKey={result.prediction_id}
                    >
                      <span className="font-tech text-[10.5px] uppercase tracking-wider text-[#A2AD9B]">
                        Forecast Waste
                      </span>
                      <div className="mt-0.5 flex items-baseline gap-1">
                        <CountUpMetric
                          key={result.prediction_id}
                          value={result.predicted_waste_kg}
                          decimals={2}
                          duration={900}
                          className="font-sans text-4xl font-semibold tracking-tight text-[#F5F7F2]"
                        />
                        <span className="font-tech text-sm font-medium" style={{ color: tierColor }}>
                          kg
                        </span>
                      </div>
                      <span className="mt-1 font-tech text-xs tabular-nums text-[#C7D0C0]">
                        {result.waste_percentage}% of order
                      </span>
                    </AnimatedRadialGauge>
                    <p className="mt-3 text-center font-tech text-[11px] text-[#A2AD9B]">
                      High ≥ 12 kg or ≥ 10% · Medium ≥ 3 kg or ≥ 3.5%
                    </p>
                  </div>

                  {/* Animated Batch Breakdown & Peer Comparison */}
                  <div className="space-y-5 lg:col-span-7">
                    {/* Animated Batch Split Bar */}
                    <div className="verdant-sub-surface p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-tech text-xs">
                        <span className="text-[#E4E9DF]">Order Allocation ({result.purchase_quantity} kg)</span>
                        <span className="text-[#B4EE2B]">
                          Est. Sold / Demand: {Math.min(result.daily_demand, result.purchase_quantity)} kg
                        </span>
                      </div>
                      {(() => {
                        const purchase = Math.max(result.purchase_quantity, 1);
                        const soldPct = Math.min(100, (result.daily_demand / purchase) * 100);
                        const wastePct = Math.min(100 - soldPct, (result.predicted_waste_kg / purchase) * 100);
                        return (
                          <div className="mt-3 flex h-3.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                            <motion.div
                              initial={prefersReduced ? false : { scaleX: 0 }}
                              animate={{ scaleX: 1 }}
                              transition={{ duration: 0.7, ease: EASE_EDITORIAL }}
                              style={{ width: `${soldPct}%` }}
                              className="h-full origin-left bg-[#5f8716]"
                              title={`Daily demand: ${result.daily_demand} kg`}
                            />
                            <motion.div
                              initial={prefersReduced ? false : { scaleX: 0 }}
                              animate={{ scaleX: 1 }}
                              transition={{ duration: 0.7, delay: 0.18, ease: EASE_EDITORIAL }}
                              style={{ width: `${Math.max(wastePct, 3)}%`, backgroundColor: tierColor }}
                              className="h-full origin-left"
                              title={`Predicted waste: ${result.predicted_waste_kg} kg`}
                            />
                          </div>
                        );
                      })()}
                      <div className="mt-2.5 flex flex-wrap gap-4 font-tech text-[11px] text-[#A2AD9B]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-[#5f8716]" aria-hidden="true" />
                          Expected Demand ({result.daily_demand} kg)
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: tierColor }}
                            aria-hidden="true"
                          />
                          Predicted Waste ({result.predicted_waste_kg} kg)
                        </span>
                      </div>
                    </div>

                    {/* Animated Peer Comparison Bars */}
                    <div className="verdant-sub-surface p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-tech text-xs">
                        <span className="text-[#A2AD9B]">Comparison vs Matching Historical Peers</span>
                        <span className="font-medium tabular-nums text-[#B4EE2B]">
                          {result.predicted_waste_kg >= result.peer_avg_waste_kg ? '+' : ''}
                          {(result.predicted_waste_kg - result.peer_avg_waste_kg).toFixed(2)} kg delta
                        </span>
                      </div>

                      {(() => {
                        const maxRef = Math.max(result.predicted_waste_kg, result.peer_avg_waste_kg, 1);
                        return (
                          <div className="mt-3 space-y-2.5 font-tech text-xs">
                            <div className="flex items-center gap-2.5">
                              <span className="w-24 shrink-0 text-[#F5F7F2]">SVR Estimate</span>
                              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                                <motion.div
                                  key={`svr-${result.prediction_id}`}
                                  initial={prefersReduced ? false : { scaleX: 0 }}
                                  animate={{ scaleX: 1 }}
                                  transition={{ duration: 0.75, delay: 0.1, ease: EASE_EDITORIAL }}
                                  style={{
                                    width: `${Math.max(6, (result.predicted_waste_kg / maxRef) * 100)}%`,
                                    backgroundColor: tierColor,
                                  }}
                                  className="h-full origin-left rounded-full"
                                />
                              </div>
                              <span className="w-16 text-right tabular-nums text-[#F5F7F2]">
                                {result.predicted_waste_kg} kg
                              </span>
                            </div>
                            <div className="flex items-center gap-2.5">
                              <span className="w-24 shrink-0 text-[#A2AD9B]">Peer Mean</span>
                              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                                <motion.div
                                  key={`peer-${result.prediction_id}`}
                                  initial={prefersReduced ? false : { scaleX: 0 }}
                                  animate={{ scaleX: 1 }}
                                  transition={{ duration: 0.75, delay: 0.25, ease: EASE_EDITORIAL }}
                                  style={{ width: `${Math.max(6, (result.peer_avg_waste_kg / maxRef) * 100)}%` }}
                                  className="h-full origin-left rounded-full bg-white/35"
                                />
                              </div>
                              <span className="w-16 text-right tabular-nums text-[#E4E9DF]">
                                {result.peer_avg_waste_kg} kg
                              </span>
                            </div>
                          </div>
                        );
                      })()}

                      <p className="mt-2.5 text-[12px] text-[#A2AD9B]">
                        Peer cohort: {result.business_type} + {result.food_category}
                        {typeof result.peer_sample_count === 'number'
                          ? ` (n = ${result.peer_sample_count.toLocaleString('en-US')} records).`
                          : '.'}
                      </p>
                    </div>
                  </div>
                </div>
              </SurfaceCard>

              {/* Staggered Recommendations + Donation Handoff */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <SurfaceCard className="p-6 lg:col-span-7">
                  <h3 className="font-tech text-xs uppercase tracking-wider text-[#B4EE2B]">
                    Reduction Recommendations
                  </h3>
                  <div className="mt-4 space-y-3.5">
                    {result.recommendations.map((rec, index) => (
                      <motion.div
                        key={rec.title}
                        initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, delay: index * 0.08, ease: EASE_EDITORIAL }}
                        className="border-l-2 border-[#B4EE2B]/50 pl-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-semibold text-[#F5F7F2]">{rec.title}</span>
                          <StatusPill status={rec.priority === 'High' ? 'amber' : 'neutral'}>
                            {rec.priority}
                          </StatusPill>
                        </div>
                        <p className="mt-1 text-[13px] leading-relaxed text-[#A9B3A1]">{rec.detail}</p>
                      </motion.div>
                    ))}
                  </div>
                </SurfaceCard>

                <SurfaceCard className="flex flex-col justify-between p-6 lg:col-span-5">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-tech text-xs font-medium uppercase tracking-wider text-[#B4EE2B]">
                        Donation Advisory Handoff
                      </span>
                      <StatusPill status={result.donation_advisory.eligible_for_review ? 'lime' : 'amber'}>
                        {result.donation_advisory.readiness_tier}
                      </StatusPill>
                    </div>
                    <p className="mt-3 text-[13px] leading-relaxed text-[#D5DCCF]">
                      {result.donation_advisory.readiness_summary}
                    </p>
                    <div className="verdant-sub-surface mt-4 p-3 font-tech text-xs text-[#B2BCAA]">
                      Est. recoverable:{' '}
                      <strong className="text-[#F5F7F2]">{result.donation_advisory.estimated_recoverable_kg} kg</strong>{' '}
                      ({result.donation_advisory.estimated_meal_range} meals)
                    </div>
                  </div>

                  <div className="mt-5 space-y-2.5">
                    <Link
                      to={`/donations${advisoryQueryString}`}
                      state={{ prediction: result }}
                      className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-[#B4EE2B] px-4 py-2 text-xs font-semibold text-[#070907] transition-colors hover:bg-[#C8F75E]"
                    >
                      <span>Continue to Donation Advisory</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>

                    <Link
                      to={`/donations${advisoryQueryString ? `${advisoryQueryString}&action=find-ngos` : '?action=find-ngos'}`}
                      state={{ prediction: result, openNgoFinder: true }}
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-full border border-[#B4EE2B]/45 bg-[#B4EE2B]/10 px-4 py-2 font-tech text-xs text-[#B4EE2B] transition-colors hover:bg-[#B4EE2B]/20"
                    >
                      <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Find NGOs to Donate</span>
                    </Link>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => goToStep(2)}
                        className="inline-flex min-h-[38px] items-center justify-center rounded-full border border-white/15 bg-white/[0.03] px-3 py-1.5 font-tech text-xs text-[#D5DCCF] transition-colors hover:border-white/30 hover:text-[#F5F7F2]"
                      >
                        ← Edit Batch
                      </button>
                      <button
                        type="button"
                        onClick={() => goToStep(0)}
                        className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/[0.03] px-3 py-1.5 font-tech text-xs text-[#D5DCCF] transition-colors hover:border-[#B4EE2B]/40 hover:text-[#B4EE2B]"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>New Scenario</span>
                      </button>
                    </div>
                  </div>
                </SurfaceCard>
              </div>

              {/* Technical Details */}
              <SurfaceCard className="p-5">
                <button
                  type="button"
                  aria-expanded={showTechnical}
                  aria-controls="svr-technical-details"
                  onClick={() => setShowTechnical((v) => !v)}
                  className="flex min-h-[36px] w-full items-center justify-between font-tech text-xs text-[#A2AD9B] transition hover:text-[#F5F7F2]"
                >
                  <span>Technical Details &amp; Cyclical Features</span>
                  {showTechnical ? (
                    <ChevronUp className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                {showTechnical && (
                  <div id="svr-technical-details" className="mt-3 space-y-2">
                    <p className="text-[12px] text-[#A2AD9B]">
                      Point estimate from SVR (RBF, C=100, γ=0.01, ε=1.0). Historical test MAE across 1,600 held-out
                      records is 1.61 kg.
                    </p>
                    <pre className="overflow-x-auto rounded-lg border border-white/[0.08] bg-[#0A0D08]/50 p-3 font-tech text-[11.5px] text-[#D5DCCF]">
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
              </SurfaceCard>
            </div>
          ) : (
            <SurfaceCard className="p-8 text-center">
              <Cpu className="mx-auto h-8 w-8 text-[#B4EE2B]" aria-hidden="true" />
              <h2 className="mt-3 font-editorial text-2xl text-[#F5F7F2]">No forecast computed yet</h2>
              <p className="mt-1.5 text-sm text-[#A9B3A1]">Complete steps 01–03 to generate a waste forecast.</p>
              <button
                type="button"
                onClick={() => goToStep(0)}
                className="mt-5 inline-flex min-h-[40px] items-center rounded-full bg-[#B4EE2B] px-5 py-2 text-xs font-semibold text-[#070907]"
              >
                Start Guided Forecast
              </button>
            </SurfaceCard>
          )}
        </WizardStepSlide>
      )}
    </div>
  );
}
