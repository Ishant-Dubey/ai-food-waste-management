import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChefHat,
  ClipboardCheck,
  CloudOff,
  Cpu,
  Database,
  HeartHandshake,
  Info,
  Loader2,
  MapPin,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Store,
  ThermometerSnowflake,
  Trash2,
  UserCheck,
  Utensils,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuthState, useDataState, useStatusState } from '../context/AppContext';
import { OfflineBanner } from '../components/OfflineBanner';
import { PageHeader } from '../components/PageHeader';
import { StatusPill } from '../components/StatusPill';
import { SurfaceCard } from '../components/shared/SurfaceCard';
import { LoadingState } from '../components/shared/StateBlocks';
import { AnimatedProgressBar, CountUpMetric } from '../components/motion/MotionPrimitives';

const loadNgoDiscoverySection = () => import('../components/donations/NgoDiscoverySection');
const NgoDiscoverySection = lazy(() =>
  loadNgoDiscoverySection().then((m) => ({ default: m.NgoDiscoverySection }))
);
import {
  AnimatedColdChainSpectrum,
  AnimatedRadialGauge,
  EvaluatingScannerCard,
  WizardStepFooter,
  WizardStepHeader,
  WizardStepSlide,
} from '../components/shared/GuidedWizard';
import { EASE_EDITORIAL } from '../lib/motion';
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

const FALLBACK_TIER_STATS = [
  { tier: 'High', total_records: 1272, known_status_records: 1243, donated_records: 597, pct_of_known: 48.0 },
  { tier: 'Medium', total_records: 2397, known_status_records: 2314, donated_records: 405, pct_of_known: 17.5 },
  { tier: 'Low', total_records: 4331, known_status_records: 4210, donated_records: 54, pct_of_known: 1.3 },
];

function scenarioMatchesPrediction(scen, pred) {
  if (!pred) return false;
  return (
    scen.business_type === pred.business_type &&
    scen.food_category === pred.food_category &&
    Number(scen.predicted_waste_kg) === Number(pred.predicted_waste_kg) &&
    Number(scen.purchase_quantity) === Number(pred.purchase_quantity) &&
    Number(scen.daily_demand) === Number(pred.daily_demand) &&
    Number(scen.shelf_life_days) === Number(pred.shelf_life_days) &&
    Number(scen.storage_temperature) === Number(pred.storage_temperature)
  );
}

function sliderBackground(val, min, max) {
  const pct = Math.max(0, Math.min(100, ((Number(val) - min) / (max - min)) * 100));
  return `linear-gradient(to right, #B4EE2B 0%, #B4EE2B ${pct}%, rgba(255,255,255,0.12) ${pct}%, rgba(255,255,255,0.12) 100%)`;
}

export function DonationPage() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const prefersReduced = useReducedMotion();
  const { authStatus, activeBusiness } = useAuthState();
  const { apiStatus } = useStatusState();
  const {
    latestPrediction,
    recentPredictions,
    recentHandovers,
    saveHandover,
    deleteHandover,
    metadata,
    dashboardData,
    dashboardDataScope,
  } = useDataState();
  const isLiveOnly = authStatus === 'authenticated' && dashboardDataScope === 'live';

  const paramPredictionId = searchParams.get('prediction_id');
  const paramHandoverId = searchParams.get('handover_id');
  const paramInventoryId = searchParams.get('inventory_id');
  const sourceParam = searchParams.get('source');
  const actionParam = searchParams.get('action');
  const arrivingFromPredict = Boolean(location.state?.prediction || sourceParam === 'predict');
  const shouldOpenNgoOnEntry = Boolean(location.state?.openNgoFinder || actionParam === 'find-ngos');

  const matchedHandover = useMemo(() => {
    if (!paramHandoverId) return null;
    return recentHandovers.find((h) => h.handover_id === paramHandoverId) || null;
  }, [paramHandoverId, recentHandovers]);

  const sourcePrediction = useMemo(() => {
    if (location.state?.prediction) return location.state.prediction;
    if (paramPredictionId) {
      return recentPredictions.find((p) => p.prediction_id === paramPredictionId) || latestPrediction;
    }
    return latestPrediction;
  }, [location.state, paramPredictionId, recentPredictions, latestPrediction]);

  const initialScenario = useMemo(() => {
    const paramCat = searchParams.get('food_category');
    const validCat =
      paramCat && metadata.food_categories.includes(paramCat)
        ? paramCat
        : sourcePrediction?.food_category || 'Prepared Food';
    const paramBiz = searchParams.get('business_type');
    const validBiz =
      paramBiz && metadata.business_types.includes(paramBiz)
        ? paramBiz
        : sourcePrediction?.business_type || 'Supermarket';
    const catPreset = metadata.category_presets?.[validCat];
    const fromDashboard = sourceParam === 'dashboard';

    return {
      business_type: validBiz,
      food_category: validCat,
      predicted_waste_kg:
        searchParams.get('predicted_waste_kg') ?? String(sourcePrediction?.predicted_waste_kg ?? 14.0),
      purchase_quantity:
        searchParams.get('purchase_quantity') ??
        String((fromDashboard ? catPreset?.median_purchase : sourcePrediction?.purchase_quantity) ?? 140),
      daily_demand:
        searchParams.get('daily_demand') ??
        String((fromDashboard ? catPreset?.median_demand : sourcePrediction?.daily_demand) ?? 95),
      shelf_life_days:
        searchParams.get('shelf_life_days') ??
        String((fromDashboard ? catPreset?.median_shelf_life : sourcePrediction?.shelf_life_days) ?? 2),
      storage_temperature:
        searchParams.get('storage_temperature') ??
        String((fromDashboard ? catPreset?.median_temp : sourcePrediction?.storage_temperature) ?? 4.0),
    };
  }, [searchParams, sourceParam, sourcePrediction, metadata]);

  const [scenario, setScenario] = useState(initialScenario);
  const syncedBaselineRef = useRef(initialScenario);
  const hasUserEditedRef = useRef(false);
  const [scenarioModified, setScenarioModified] = useState(false);
  const [evaluationStale, setEvaluationStale] = useState(false);
  const [stepErrors, setStepErrors] = useState({});

  const [advisory, setAdvisory] = useState(() =>
    scenarioMatchesPrediction(initialScenario, sourcePrediction)
      ? sourcePrediction?.donation_advisory || null
      : null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [evalCount, setEvalCount] = useState(0);

  const [currentStep, setCurrentStep] = useState(() => (arrivingFromPredict && advisory ? 3 : 0));
  const [direction, setDirection] = useState(1);
  const [highestStep, setHighestStep] = useState(() => (arrivingFromPredict && advisory ? 3 : 2));

  // Human-verified operational checklist state + D1 persistence
  const [responsiblePerson, setResponsiblePerson] = useState('');
  const [recipientOrg, setRecipientOrg] = useState('');
  const [handoverNotes, setHandoverNotes] = useState('');
  const [checklistState, setChecklistState] = useState({});
  const [activeHandoverId, setActiveHandoverId] = useState(null);
  const [handoverStatus, setHandoverStatus] = useState('pending');
  const [handoverSaving, setHandoverSaving] = useState(false);
  const [handoverDirty, setHandoverDirty] = useState(false);
  const [handoverFeedback, setHandoverFeedback] = useState('');
  const [handoverError, setHandoverError] = useState('');
  const [ngoPanelOpen, setNgoPanelOpen] = useState(() => shouldOpenNgoOnEntry);
  const checklistSectionRef = useRef(null);

  const openAndScrollToNgoPanel = () => {
    setNgoPanelOpen(true);
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        document.getElementById('ngo-discovery-panel')?.scrollIntoView({
          behavior: prefersReduced ? 'auto' : 'smooth',
          block: 'start',
        });
      }, 60);
    });
  };

  const handleSelectNgoRecipient = (ngo) => {
    if (!ngo?.name) return;
    setRecipientOrg(ngo.name);
    if (!handoverNotes.trim() && (ngo.address || ngo.phone)) {
      const refParts = [ngo.address, ngo.phone ? `Tel: ${ngo.phone}` : ''].filter(Boolean);
      if (refParts.length > 0) {
        setHandoverNotes(refParts.join(' · ').slice(0, 500));
      }
    }
    setHandoverDirty(true);
    setHandoverFeedback('');
  };

  const loadHandoverIntoWorkspace = (handover) => {
    if (!handover) return;
    hasUserEditedRef.current = false;
    const nextScen = {
      business_type: handover.business_type,
      food_category: handover.food_category,
      predicted_waste_kg: String(handover.predicted_waste_kg),
      purchase_quantity: String(handover.purchase_quantity),
      daily_demand: String(handover.daily_demand),
      shelf_life_days: String(handover.shelf_life_days),
      storage_temperature: String(handover.storage_temperature),
    };
    setScenario(nextScen);
    syncedBaselineRef.current = nextScen;
    setScenarioModified(false);
    setEvaluationStale(false);

    const guide = CATEGORY_STORAGE_GUIDELINES[handover.food_category];
    setAdvisory({
      readiness_tier: handover.readiness_tier,
      eligible_for_review: handover.eligible_for_review,
      readiness_summary:
        `Loaded saved handover ${handover.handover_id} (${handover.verified_count}/${handover.total_steps} steps verified).`,
      estimated_recoverable_kg: handover.estimated_recoverable_kg,
      estimated_meal_range: handover.estimated_meal_range,
      ideal_temp_range: guide?.idealTempRange || 'Standard window',
      in_safe_temp_band: handover.in_safe_temp_band,
      suggested_channel: handover.suggested_channel,
      checklist: (handover.checklist || []).map((c) => ({ step: c.step, detail: c.detail })),
      disclaimer:
        'Advisory guidance only: actual donation eligibility, pickup availability, and food safety compliance must be verified on-site with recipient organizations and local health guidelines.',
      input_context: {
        business_type: handover.business_type,
        food_category: handover.food_category,
        predicted_waste_kg: handover.predicted_waste_kg,
        purchase_quantity: handover.purchase_quantity,
        daily_demand: handover.daily_demand,
        shelf_life_days: handover.shelf_life_days,
        storage_temperature: handover.storage_temperature,
      },
    });

    const nextChecklist = {};
    for (const item of handover.checklist || []) {
      nextChecklist[item.step] = {
        verified: Boolean(item.verified),
        timestamp: item.timestamp || '',
        note: item.note || '',
        person: item.person || '',
      };
    }
    setChecklistState(nextChecklist);
    setResponsiblePerson(handover.responsible_person || '');
    setRecipientOrg(handover.recipient_org || '');
    setHandoverNotes(handover.handover_notes || '');
    setActiveHandoverId(handover.handover_id);
    setHandoverStatus(handover.status || 'pending');
    setHandoverDirty(false);
    setHandoverFeedback('');
    setHandoverError('');
    setCurrentStep(3);
    setHighestStep(3);
  };

  const goToStep = (nextStep) => {
    if (nextStep === currentStep) return;
    setDirection(nextStep > currentStep ? 1 : -1);
    setCurrentStep(nextStep);
    setHighestStep((prev) => Math.max(prev, nextStep));
  };

  const updateScenarioField = (field, value) => {
    hasUserEditedRef.current = true;
    setScenario((prev) => {
      const next = { ...prev, [field]: value };
      if (sourcePrediction || sourceParam === 'predict') {
        const diff = Object.keys(next).some((k) => next[k] !== syncedBaselineRef.current[k]);
        setScenarioModified(diff);
      }
      setEvaluationStale(true);
      return next;
    });
    if (stepErrors[field]) {
      setStepErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    setError('');
  };

  const evaluateScenario = async (payloadObj, { moveToResult = false, autoPersist = true } = {}) => {
    if (apiStatus === 'offline') {
      setError('Live advisory re-evaluation requires an online connection.');
      return;
    }

    if (moveToResult) {
      setDirection(1);
      setCurrentStep(3);
      setHighestStep(3);
    }

    setLoading(true);
    setError('');
    try {
      const res = await api.evaluateAdvisory({
        business_type: payloadObj.business_type,
        food_category: payloadObj.food_category,
        predicted_waste_kg: Number(payloadObj.predicted_waste_kg),
        purchase_quantity: Number(payloadObj.purchase_quantity),
        daily_demand: Number(payloadObj.daily_demand),
        shelf_life_days: Number(payloadObj.shelf_life_days),
        storage_temperature: Number(payloadObj.storage_temperature),
      });
      setAdvisory(res);
      setEvaluationStale(false);
      setChecklistState({});
      setActiveHandoverId(null);
      setHandoverStatus('pending');
      setHandoverDirty(false);
      setHandoverFeedback('');
      setHandoverError('');
      setEvalCount((c) => c + 1);

      if (autoPersist && activeBusiness?.business_id) {
        try {
          const ctx = res.input_context || payloadObj;
          const draft = await saveHandover({
            business_id: activeBusiness.business_id,
            prediction_id: sourcePrediction?.prediction_id || null,
            inventory_id: paramInventoryId || null,
            business_type: ctx.business_type,
            food_category: ctx.food_category,
            predicted_waste_kg: Number(ctx.predicted_waste_kg),
            purchase_quantity: Number(ctx.purchase_quantity),
            daily_demand: Number(ctx.daily_demand),
            shelf_life_days: Number(ctx.shelf_life_days),
            storage_temperature: Number(ctx.storage_temperature),
            responsible_person: responsiblePerson.trim(),
            recipient_org: recipientOrg.trim(),
            handover_notes: handoverNotes.trim(),
            checklist: (res.checklist || []).map((c) => ({
              step: c.step,
              detail: c.detail,
              verified: false,
              timestamp: '',
              person: '',
              note: '',
            })),
          });
          setActiveHandoverId(draft.handover_id);
          setHandoverStatus(draft.status);
          setHandoverFeedback(`Advisory progress saved (${draft.handover_id})`);
        } catch {
          // Non-blocking: user can still save manually if draft save fails
        }
      }
    } catch (err) {
      setError(err.message || 'Unable to evaluate donation advisory.');
      if (moveToResult) setCurrentStep(2);
    } finally {
      setLoading(false);
    }
  };

  const searchKey = searchParams.toString();
  useEffect(() => {
    if (shouldOpenNgoOnEntry) {
      setNgoPanelOpen(true);
    }
    if (matchedHandover && activeHandoverId !== matchedHandover.handover_id && !hasUserEditedRef.current) {
      loadHandoverIntoWorkspace(matchedHandover);
      return;
    }
    if (hasUserEditedRef.current || matchedHandover) return;
    setScenario(initialScenario);
    syncedBaselineRef.current = initialScenario;
    setScenarioModified(false);
    if (scenarioMatchesPrediction(initialScenario, sourcePrediction) && sourcePrediction?.donation_advisory) {
      setAdvisory(sourcePrediction.donation_advisory);
      setEvaluationStale(false);
      if (arrivingFromPredict) {
        setCurrentStep(3);
        setHighestStep(3);
      }
    } else if ((arrivingFromPredict || sourceParam === 'dashboard') && apiStatus === 'online') {
      evaluateScenario(initialScenario, { moveToResult: true });
    }
  }, [searchKey, sourcePrediction, matchedHandover, apiStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  const validateStep = (stepIdx) => {
    const nextErrors = {};
    if (stepIdx === 1 || stepIdx === -1) {
      const surplus = Number(scenario.predicted_waste_kg);
      const shelf = Number(scenario.shelf_life_days);
      if (scenario.predicted_waste_kg === '' || Number.isNaN(surplus) || surplus < 0 || surplus > 2000) {
        nextErrors.predicted_waste_kg = 'Enter a predicted surplus between 0 and 2,000 kg.';
      }
      if (
        scenario.shelf_life_days === '' ||
        Number.isNaN(shelf) ||
        !Number.isInteger(shelf) ||
        shelf < 1 ||
        shelf > 60
      ) {
        nextErrors.shelf_life_days = 'Shelf life must be a whole integer between 1 and 60 days.';
      }
    }
    if (stepIdx === 2 || stepIdx === -1) {
      const temp = Number(scenario.storage_temperature);
      if (scenario.storage_temperature === '' || Number.isNaN(temp) || temp < -25 || temp > 50) {
        nextErrors.storage_temperature = 'Observed temperature must be between -25°C and 50°C.';
      }
    }
    setStepErrors((prev) => ({ ...prev, ...nextErrors }));
    return Object.keys(nextErrors).length === 0;
  };

  const handleNextStep = () => {
    if (!validateStep(currentStep)) return;
    goToStep(currentStep + 1);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (currentStep < 2) {
      handleNextStep();
      return;
    }
    if (!validateStep(-1)) return;
    evaluateScenario(scenario, { moveToResult: true });
  };

  const persistChecklistSnapshot = async (nextState, overrideStatus = undefined) => {
    if (!advisory || apiStatus !== 'online') return;
    const serializedChecklist = (advisory.checklist || []).map((item) => {
      const st = nextState[item.step] || {};
      return {
        step: item.step,
        detail: item.detail,
        verified: Boolean(st.verified),
        timestamp: st.timestamp || '',
        person: st.person || responsiblePerson.trim() || '',
        note: st.note || '',
      };
    });

    const ctx = advisory.input_context || scenario;
    const payload = activeHandoverId
      ? {
          responsible_person: responsiblePerson.trim(),
          recipient_org: recipientOrg.trim(),
          handover_notes: handoverNotes.trim(),
          checklist: serializedChecklist,
          ...(overrideStatus ? { status: overrideStatus } : {}),
        }
      : {
          business_id: activeBusiness?.business_id,
          prediction_id: sourcePrediction?.prediction_id || null,
          inventory_id: paramInventoryId || null,
          business_type: ctx.business_type,
          food_category: ctx.food_category,
          predicted_waste_kg: Number(ctx.predicted_waste_kg),
          purchase_quantity: Number(ctx.purchase_quantity),
          daily_demand: Number(ctx.daily_demand),
          shelf_life_days: Number(ctx.shelf_life_days),
          storage_temperature: Number(ctx.storage_temperature),
          responsible_person: responsiblePerson.trim(),
          recipient_org: recipientOrg.trim(),
          handover_notes: handoverNotes.trim(),
          checklist: serializedChecklist,
          ...(overrideStatus ? { status: overrideStatus } : {}),
        };

    const saved = await saveHandover(payload, activeHandoverId);
    setActiveHandoverId(saved.handover_id);
    setHandoverStatus(saved.status);
    setHandoverDirty(false);
    setHandoverFeedback(
      saved.status === 'dispatched'
        ? `Dispatched & saved (${saved.handover_id})`
        : saved.status === 'verified'
          ? `Verified handover saved (${saved.handover_id})`
          : `Saved progress (${saved.handover_id})`
    );
    return saved;
  };

  const toggleChecklistStep = (stepKey) => {
    const existing = checklistState[stepKey] || { verified: false, timestamp: '', note: '', person: '' };
    const nextVerified = !existing.verified;
    const nowStamp = nextVerified
      ? new Date().toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '';
    const nextState = {
      ...checklistState,
      [stepKey]: {
        ...existing,
        verified: nextVerified,
        timestamp: nowStamp,
        person: nextVerified ? responsiblePerson.trim() || existing.person : '',
      },
    };
    setChecklistState(nextState);
    setHandoverDirty(true);
    setHandoverFeedback('');

    if (apiStatus === 'online' && activeHandoverId) {
      setHandoverSaving(true);
      persistChecklistSnapshot(nextState)
        .catch((err) => setHandoverError(err.message || 'Unable to sync checklist progress.'))
        .finally(() => setHandoverSaving(false));
    }
  };

  const updateStepNote = (stepKey, note) => {
    setHandoverDirty(true);
    setHandoverFeedback('');
    setChecklistState((prev) => {
      const existing = prev[stepKey] || { verified: false, timestamp: '', note: '', person: '' };
      return {
        ...prev,
        [stepKey]: {
          ...existing,
          note,
        },
      };
    });
  };

  const handlePersistHandover = async (overrideStatus = undefined) => {
    if (!advisory || apiStatus !== 'online') {
      setHandoverError('Saving checklist verification requires an online connection.');
      return;
    }

    setHandoverSaving(true);
    setHandoverError('');
    setHandoverFeedback('');
    try {
      const saved = await persistChecklistSnapshot(checklistState, overrideStatus);
      if (saved?.handover_id) {
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.set('handover_id', saved.handover_id);
            return next;
          },
          { replace: true }
        );
      }
    } catch (err) {
      setHandoverError(err.message || 'Unable to save donation checklist.');
    } finally {
      setHandoverSaving(false);
    }
  };

  const handleDeleteHandover = async (id) => {
    if (apiStatus !== 'online') return;
    try {
      await deleteHandover(id);
      if (activeHandoverId === id) {
        setActiveHandoverId(null);
        setHandoverStatus('pending');
        setHandoverFeedback('');
      }
    } catch (err) {
      setHandoverError(err.message || 'Unable to delete handover.');
    }
  };

  const fieldClass =
    'min-h-[42px] w-full rounded-lg border border-white/15 bg-[#0D100B] px-3.5 py-2 text-sm text-[#F5F7F2] placeholder:text-[#858F7D] transition-colors hover:border-white/28 focus:border-[#B4EE2B] focus:outline-none focus:ring-2 focus:ring-[#B4EE2B]/20';

  const activeCategoryGuide = CATEGORY_STORAGE_GUIDELINES[scenario.food_category];
  const scenarioTemp = Number(scenario.storage_temperature);
  const scenarioTempInBand = isTemperatureWithinRuleBand(scenario.food_category, scenarioTemp);

  const checklistSteps = advisory?.checklist || [];
  const verifiedCount = checklistSteps.filter((c) => checklistState[c.step]?.verified).length;
  const totalSteps = checklistSteps.length;
  const allVerified = totalSteps > 0 && verifiedCount === totalSteps;
  const checklistPct = totalSteps > 0 ? Math.round((verifiedCount / totalSteps) * 100) : 0;

  const evaluatedSurplusKg = advisory?.input_context?.predicted_waste_kg ?? scenario.predicted_waste_kg;
  const isEvaluatedFromMl =
    Boolean(sourcePrediction) &&
    Number(evaluatedSurplusKg) === Number(sourcePrediction.predicted_waste_kg);

  const numericEvaluatedSurplus = Math.max(0, Number(evaluatedSurplusKg) || 0);
  const recoverableRatioPct =
    numericEvaluatedSurplus > 0 && advisory
      ? Math.min(100, Math.round((Number(advisory.estimated_recoverable_kg) / numericEvaluatedSurplus) * 100))
      : 0;

  const gaugeColor = advisory?.eligible_for_review
    ? '#B4EE2B'
    : advisory?.in_safe_temp_band
      ? '#A2AD9B'
      : '#EAB308';

  const tierStats = isLiveOnly
    ? dashboardData?.tier_donation_stats || []
    : dashboardData?.tier_donation_stats && dashboardData.tier_donation_stats.length > 0
      ? dashboardData.tier_donation_stats
      : FALLBACK_TIER_STATS;
  const totalKnownDonationRows = tierStats.reduce((sum, item) => sum + (Number(item.known_status_records) || 0), 0);
  const totalTierRows = tierStats.reduce((sum, item) => sum + (Number(item.total_records) || 0), 0);

  const returnToPredictQuery = sourcePrediction
    ? buildSearchString({
        source: 'advisory',
        prediction_id: sourcePrediction.prediction_id,
        business_type: sourcePrediction.business_type,
        food_category: sourcePrediction.food_category,
        purchase_quantity: sourcePrediction.purchase_quantity,
        daily_demand: sourcePrediction.daily_demand,
        shelf_life_days: sourcePrediction.shelf_life_days,
        storage_temperature: sourcePrediction.storage_temperature,
        prediction_date: sourcePrediction.prediction_date,
        weather: sourcePrediction.weather,
        promotion: sourcePrediction.promotion,
      })
    : buildSearchString({
        source: 'advisory',
        business_type: scenario.business_type,
        food_category: scenario.food_category,
        purchase_quantity: scenario.purchase_quantity,
        daily_demand: scenario.daily_demand,
        shelf_life_days: scenario.shelf_life_days,
        storage_temperature: scenario.storage_temperature,
      });

  const wizardSteps = [
    { id: 'profile', eyebrow: 'Step 01', title: 'Facility & Food' },
    { id: 'surplus', eyebrow: 'Step 02', title: 'Surplus & Shelf' },
    { id: 'temperature', eyebrow: 'Step 03', title: 'Cold-Chain Temp' },
    { id: 'result', eyebrow: 'Step 04', title: 'Readiness Result', isResult: true, hasResult: Boolean(advisory) },
  ];

  const summaryChips = [
    { label: 'Facility', value: scenario.business_type, stepIndex: 0 },
    { label: 'Category', value: scenario.food_category, stepIndex: 0 },
    { label: 'Surplus', value: `${scenario.predicted_waste_kg || 0} kg`, stepIndex: 1 },
    { label: 'Shelf', value: `${scenario.shelf_life_days || 1}d`, stepIndex: 1 },
    { label: 'Temp', value: `${scenario.storage_temperature || 0}°C`, stepIndex: 2 },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <OfflineBanner
        contextLabel="Live advisory evaluation & handover saving are unavailable offline"
        liveOnlyNote="Dynamic rule re-evaluation and saving checklists are unavailable offline; local review steps remain interactive."
      />

      <PageHeader
        eyebrow="Guided Surplus Recovery"
        title="Donation"
        accent="Advisory"
        description="Walk through batch profile, projected surplus, and cold-chain temperature to visualize rule-based donation readiness and on-site verification."
        rightSlot={
          <div className="flex flex-wrap items-center gap-2.5 lg:justify-end">
            {sourcePrediction && (
              <Link
                to={`/predict${returnToPredictQuery}`}
                state={{ prediction: sourcePrediction }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#B4EE2B]/40 bg-[#B4EE2B]/10 px-3.5 py-1.5 font-tech text-xs whitespace-nowrap text-[#B4EE2B] transition-colors hover:bg-[#B4EE2B]/18"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Return to Prediction ({sourcePrediction.prediction_id})</span>
              </Link>
            )}
            <Link
              to={`/predict${returnToPredictQuery}`}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-1.5 font-tech text-xs whitespace-nowrap text-[#E4E9DF] transition-colors hover:border-[#B4EE2B]/50 hover:text-[#B4EE2B]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#B4EE2B]" aria-hidden="true" />
              <span>{sourcePrediction ? 'Model New Batch' : 'Run ML Predictor'}</span>
            </Link>
          </div>
        }
      />

      <WizardStepHeader
        steps={wizardSteps}
        currentStep={currentStep}
        highestUnlockedStep={advisory ? 3 : Math.max(highestStep, 2)}
        onSelectStep={goToStep}
        summaryChips={summaryChips}
        layoutId="advisory-wizard-pill"
      />

      {currentStep < 3 ? (
        <>
          <SurfaceCard as="form" onSubmit={handleSubmit} noValidate className="p-6 sm:p-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-4">
            <div>
              <h2 className="font-tech text-xs uppercase tracking-wider text-[#B4EE2B]">
                {wizardSteps[currentStep].eyebrow} · {wizardSteps[currentStep].title}
              </h2>
              <p className="mt-0.5 text-[12px] text-[#A2AD9B]">
                {currentStep === 0 && 'Select the facility and food category to load its cold-chain reference window.'}
                {currentStep === 1 && 'Confirm projected surplus volume and remaining shelf life for triage.'}
                {currentStep === 2 && 'Check observed storage temperature against food-safety limits before evaluating.'}
              </p>
            </div>
            {sourcePrediction && (
              <StatusPill status={scenarioModified ? 'amber' : 'limeOutline'}>
                {scenarioModified
                  ? `Modified from ${sourcePrediction.prediction_id}`
                  : `Synced from Prediction (${sourcePrediction.prediction_id})`}
              </StatusPill>
            )}
          </div>

          <WizardStepSlide stepKey={`advisory-step-${currentStep}`} direction={direction}>
            {currentStep === 0 && (
              <div className="space-y-6">
                <div>
                  <span id="adv-biz-label" className="mb-2.5 block text-sm font-medium text-[#F5F7F2]">
                    1. Which facility is preparing this surplus?
                  </span>
                  <div
                    role="group"
                    aria-labelledby="adv-biz-label"
                    className="grid grid-cols-2 gap-3 sm:grid-cols-4"
                  >
                    {metadata.business_types.map((bt) => {
                      const Icon = BUSINESS_ICONS[bt] || Store;
                      const active = scenario.business_type === bt;
                      return (
                        <button
                          key={bt}
                          type="button"
                          aria-pressed={active}
                          onClick={() => updateScenarioField('business_type', bt)}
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

                <div>
                  <span id="adv-cat-label" className="mb-2.5 block text-sm font-medium text-[#F5F7F2]">
                    2. What food category is the surplus?
                  </span>
                  <div role="group" aria-labelledby="adv-cat-label" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {metadata.food_categories.map((fc) => {
                      const active = scenario.food_category === fc;
                      const guide = CATEGORY_STORAGE_GUIDELINES[fc];
                      return (
                        <button
                          key={fc}
                          type="button"
                          aria-pressed={active}
                          onClick={() => updateScenarioField('food_category', fc)}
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
                    Safety basis ({scenario.food_category}): {activeCategoryGuide?.basis}.
                  </p>
                </div>
              </div>
            )}

            {currentStep === 1 && (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label htmlFor="adv_waste" className="text-sm font-medium text-[#F5F7F2]">
                      3. Projected Surplus <span className="font-tech text-xs text-[#A2AD9B]">(kg)</span>
                    </label>
                    <span className="font-tech text-[11.5px] text-[#A2AD9B]">0 – 2,000 kg</span>
                  </div>
                  <div className="relative flex items-center">
                    <input
                      id="adv_waste"
                      type="number"
                      min="0"
                      max="2000"
                      step="any"
                      required
                      value={scenario.predicted_waste_kg}
                      aria-invalid={Boolean(stepErrors.predicted_waste_kg)}
                      onChange={(e) => updateScenarioField('predicted_waste_kg', e.target.value)}
                      className={`${fieldClass} pr-12 font-tech tabular-nums ${
                        stepErrors.predicted_waste_kg ? 'border-[#E86F51]' : ''
                      }`}
                    />
                    <span className="pointer-events-none absolute right-3.5 font-tech text-xs text-[#A2AD9B]">kg</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Predicted surplus slider (0 to 100 kg)"
                    min="0"
                    max="100"
                    step="0.5"
                    value={Math.min(100, Math.max(0, Number(scenario.predicted_waste_kg) || 0))}
                    onChange={(e) => updateScenarioField('predicted_waste_kg', e.target.value)}
                    style={{
                      background: sliderBackground(
                        Math.min(100, Math.max(0, Number(scenario.predicted_waste_kg) || 0)),
                        0,
                        100
                      ),
                    }}
                    className="verdant-range mt-3 w-full"
                  />
                  {stepErrors.predicted_waste_kg ? (
                    <p role="alert" className="mt-1.5 text-xs text-[#F39F8B]">
                      {stepErrors.predicted_waste_kg}
                    </p>
                  ) : (
                    <p className="mt-1.5 text-[12px] text-[#A2AD9B]">
                      {Number(scenario.predicted_waste_kg) < 2.5
                        ? 'Below 2.5 kg threshold — routes to internal Source Reduction Priority.'
                        : 'Eligible volume (≥ 2.5 kg) for external redistribution evaluation.'}
                    </p>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label htmlFor="adv_shelf" className="text-sm font-medium text-[#F5F7F2]">
                      4. Remaining Shelf Life <span className="font-tech text-xs text-[#A2AD9B]">(days)</span>
                    </label>
                    <span className="font-tech text-[11.5px] text-[#A2AD9B]">1 – 60 days</span>
                  </div>
                  <div className="relative flex items-center">
                    <input
                      id="adv_shelf"
                      type="number"
                      min="1"
                      max="60"
                      step="1"
                      required
                      value={scenario.shelf_life_days}
                      aria-invalid={Boolean(stepErrors.shelf_life_days)}
                      onChange={(e) => updateScenarioField('shelf_life_days', e.target.value)}
                      className={`${fieldClass} pr-14 font-tech tabular-nums ${
                        stepErrors.shelf_life_days ? 'border-[#E86F51]' : ''
                      }`}
                    />
                    <span className="pointer-events-none absolute right-3.5 font-tech text-xs text-[#A2AD9B]">days</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Remaining shelf life slider (1 to 14 days)"
                    min="1"
                    max="14"
                    step="1"
                    value={Math.min(14, Math.max(1, Number(scenario.shelf_life_days) || 1))}
                    onChange={(e) => updateScenarioField('shelf_life_days', e.target.value)}
                    style={{
                      background: sliderBackground(
                        Math.min(14, Math.max(1, Number(scenario.shelf_life_days) || 1)),
                        1,
                        14
                      ),
                    }}
                    className="verdant-range mt-3 w-full"
                  />
                  {stepErrors.shelf_life_days ? (
                    <p role="alert" className="mt-1.5 text-xs text-[#F39F8B]">
                      {stepErrors.shelf_life_days}
                    </p>
                  ) : (
                    <p className="mt-1.5 text-[12px] text-[#A2AD9B]">
                      {Number(scenario.shelf_life_days) <= 1
                        ? '1-day window applies conservative 55% recoverable factor (same-day urgent).'
                        : '≥ 2 days applies standard 72% recoverable factor when temperature is safe.'}
                    </p>
                  )}
                </div>
              </div>
            )}

            {currentStep === 2 && (
              <div className="space-y-6">
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label htmlFor="adv_temp" className="text-sm font-medium text-[#F5F7F2]">
                      5. Observed Storage Temperature <span className="font-tech text-xs text-[#A2AD9B]">(°C)</span>
                    </label>
                    <span className={`font-tech text-xs ${scenarioTempInBand ? 'text-[#B4EE2B]' : 'text-[#F5C842]'}`}>
                      {scenarioTempInBand ? 'Within reference band' : 'Outside reference band'}
                    </span>
                  </div>
                  <div className="relative flex items-center">
                    <input
                      id="adv_temp"
                      type="number"
                      min="-25"
                      max="50"
                      step="any"
                      required
                      value={scenario.storage_temperature}
                      aria-invalid={Boolean(stepErrors.storage_temperature)}
                      onChange={(e) => updateScenarioField('storage_temperature', e.target.value)}
                      className={`${fieldClass} pr-11 font-tech tabular-nums ${
                        stepErrors.storage_temperature ? 'border-[#E86F51]' : ''
                      }`}
                    />
                    <span className="pointer-events-none absolute right-3.5 font-tech text-xs text-[#A2AD9B]">°C</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Observed storage temperature slider (-10 to 35 degrees Celsius)"
                    min="-10"
                    max="35"
                    step="0.5"
                    value={Math.min(35, Math.max(-10, Number(scenario.storage_temperature) || 0))}
                    onChange={(e) => updateScenarioField('storage_temperature', e.target.value)}
                    style={{
                      background: sliderBackground(
                        Math.min(35, Math.max(-10, Number(scenario.storage_temperature) || 0)),
                        -10,
                        35
                      ),
                    }}
                    className="verdant-range mt-3 w-full"
                  />
                  {stepErrors.storage_temperature && (
                    <p role="alert" className="mt-1.5 text-xs text-[#F39F8B]">
                      {stepErrors.storage_temperature}
                    </p>
                  )}
                </div>

                <div className="verdant-sub-surface p-4">
                  <AnimatedColdChainSpectrum
                    foodCategory={scenario.food_category}
                    temperature={scenario.storage_temperature}
                  />
                  <p className="mt-2.5 text-[12px] text-[#A2AD9B]">
                    Handling rule: {activeCategoryGuide?.handlingNote}
                  </p>
                </div>
              </div>
            )}
          </WizardStepSlide>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-[#E86F51]/40 bg-[#E86F51]/10 px-3.5 py-2.5 text-xs text-[#F6BEB0]"
            >
              {error}
            </div>
          )}

          <WizardStepFooter
            onBack={currentStep > 0 ? () => goToStep(currentStep - 1) : undefined}
            backLabel={currentStep === 1 ? 'Facility & Food' : 'Surplus & Shelf'}
            onNext={currentStep < 2 ? handleNextStep : undefined}
            nextType={currentStep === 2 ? 'submit' : 'button'}
            nextLabel={
              currentStep === 0
                ? 'Next: Surplus & Shelf'
                : currentStep === 1
                  ? 'Next: Cold-Chain Temp'
                  : 'Evaluate Rule-Based Readiness'
            }
            nextDisabled={currentStep === 2 && (loading || apiStatus === 'offline')}
            nextIcon={currentStep === 2 ? <ThermometerSnowflake className="h-4 w-4" aria-hidden="true" /> : undefined}
            leftStatus={
              currentStep === 2 && apiStatus === 'offline' ? (
                <span className="inline-flex items-center gap-1.5 font-tech text-xs text-[#F5C842]">
                  <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Offline — Re-evaluation Unavailable</span>
                </span>
              ) : null
            }
          />
          </SurfaceCard>

          {recentHandovers.length > 0 && (
            <SurfaceCard className="mt-6 p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Database className="h-3.5 w-3.5 text-[#B4EE2B]" aria-hidden="true" />
                  <h2 className="font-tech text-xs uppercase tracking-wider text-[#F5F7F2]">
                    Resume Saved Handovers ({recentHandovers.length})
                  </h2>
                </div>
                <span className="font-tech text-[11px] text-[#A2AD9B]">
                  Click any handover to inspect or verify its checklist
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {recentHandovers.slice(0, 6).map((h) => (
                  <button
                    key={h.handover_id}
                    type="button"
                    onClick={() => loadHandoverIntoWorkspace(h)}
                    className="verdant-sub-surface p-3 text-left transition hover:border-[#B4EE2B]/45"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-tech text-[11px] text-[#B4EE2B]">{h.handover_id}</span>
                      <StatusPill status={h.status === 'dispatched' ? 'lime' : h.status === 'verified' ? 'limeOutline' : 'amber'}>
                        {h.status.replace('_', ' ')}
                      </StatusPill>
                    </div>
                    <div className="mt-1 text-xs font-medium text-[#F5F7F2]">
                      {h.business_type} · {h.food_category}
                    </div>
                    <div className="mt-0.5 font-tech text-[11px] text-[#A2AD9B]">
                      {h.estimated_recoverable_kg} kg recoverable · {h.verified_count}/{h.total_steps} checked
                    </div>
                  </button>
                ))}
              </div>
            </SurfaceCard>
          )}
        </>
      ) : (
        <WizardStepSlide
          stepKey={loading ? 'advisory-loading' : `advisory-result-${evalCount}`}
          direction={direction}
        >
          {loading ? (
            <EvaluatingScannerCard
              title="Evaluating Cold-Chain & Surplus Rules"
              subtitle="Checking storage temperature thresholds, shelf-life urgency, and recoverable meal capacity."
              stages={['Cold-chain band check', 'Shelf-life triage', 'Recipient channel match']}
            />
          ) : advisory ? (
            <div className="space-y-6" aria-live="polite">
              {/* Hero Animated Readiness Stage */}
              <SurfaceCard variant="accent" className="p-6 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-tech text-xs uppercase tracking-wider text-[#B4EE2B]">
                    Rule-Based Storage &amp; Redistribution Verdict
                  </span>
                  <StatusPill
                    status={
                      advisory.eligible_for_review ? 'lime' : advisory.in_safe_temp_band ? 'neutral' : 'amber'
                    }
                  >
                    {advisory.readiness_tier}
                  </StatusPill>
                </div>

                {evaluationStale && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#EAB308]/35 bg-[#EAB308]/10 px-3.5 py-2.5 text-xs text-[#F5C842]">
                    <span>
                      Input parameters have changed since this rule evaluation was generated.
                    </span>
                    <button
                      type="button"
                      disabled={loading || apiStatus === 'offline'}
                      onClick={() => evaluateScenario(scenario, { moveToResult: true })}
                      className="rounded-full bg-[#B4EE2B] px-3.5 py-1 font-tech text-[11px] font-semibold text-[#070907] transition-colors hover:bg-[#C8F75E] disabled:opacity-50"
                    >
                      Re-evaluate Now
                    </button>
                  </div>
                )}

                <div className="mt-6 grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
                  {/* Animated Recoverable Gauge */}
                  <div className="flex flex-col items-center justify-center lg:col-span-5">
                    <AnimatedRadialGauge
                      percentage={recoverableRatioPct}
                      color={gaugeColor}
                      size={188}
                      strokeWidth={12}
                      animationKey={`adv-gauge-${evalCount}-${advisory.estimated_recoverable_kg}`}
                    >
                      <span className="font-tech text-[10.5px] uppercase tracking-wider text-[#A2AD9B]">
                        Recoverable
                      </span>
                      <div className="mt-0.5 flex items-baseline gap-1">
                        <CountUpMetric
                          key={`adv-kg-${evalCount}-${advisory.estimated_recoverable_kg}`}
                          value={advisory.estimated_recoverable_kg}
                          decimals={2}
                          duration={900}
                          className="font-sans text-4xl font-semibold tracking-tight text-[#F5F7F2]"
                        />
                        <span className="font-tech text-sm font-medium" style={{ color: gaugeColor }}>
                          kg
                        </span>
                      </div>
                      <span className="mt-1 font-tech text-xs tabular-nums text-[#C7D0C0]">
                        {recoverableRatioPct}% of {numericEvaluatedSurplus} kg
                      </span>
                    </AnimatedRadialGauge>
                    <p className="mt-3 text-center font-tech text-[11px] text-[#A2AD9B]">
                      Portion benchmark: <strong className="text-[#F5F7F2]">{advisory.estimated_meal_range}</strong>{' '}
                      meals*
                    </p>
                  </div>

                  {/* Summary, Cold-Chain Meter, Recipient Channel */}
                  <div className="space-y-4 lg:col-span-7">
                    <p className="text-[15px] leading-relaxed text-[#F5F7F2]">{advisory.readiness_summary}</p>

                    <div className="verdant-sub-surface p-4">
                      <AnimatedColdChainSpectrum
                        foodCategory={advisory.input_context?.food_category ?? scenario.food_category}
                        temperature={advisory.input_context?.storage_temperature ?? scenario.storage_temperature}
                      />
                    </div>

                    <div className="verdant-sub-surface px-4 py-3 text-[13px] text-[#D5DCCF]">
                      <strong className="font-semibold text-[#F5F7F2]">Recipient Channel Suitability: </strong>
                      {advisory.suggested_channel}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B4EE2B]/25 bg-[#B4EE2B]/[0.07] px-4 py-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-tech text-[11px] uppercase tracking-wider text-[#B4EE2B]">
                            Next Step · Connect With Recipients
                          </span>
                          {recipientOrg.trim() && (
                            <StatusPill status="limeOutline">Selected: {recipientOrg.trim()}</StatusPill>
                          )}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[#A9B3A1]">
                          {advisory.eligible_for_review
                            ? 'Discover nearby food banks and NGOs, review a prefilled donation message, and initiate contact.'
                            : 'Browse verified food rescue partners near your facility (resolve safety/threshold check before dispatch).'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onMouseEnter={() => { loadNgoDiscoverySection(); }}
                        onFocus={() => { loadNgoDiscoverySection(); }}
                        onClick={() => (ngoPanelOpen ? setNgoPanelOpen(false) : openAndScrollToNgoPanel())}
                        aria-expanded={ngoPanelOpen}
                        aria-controls="ngo-discovery-panel"
                        className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
                          advisory.eligible_for_review
                            ? 'bg-[#B4EE2B] text-[#070907] hover:bg-[#C8F75E]'
                            : 'border border-[#B4EE2B]/45 bg-[#B4EE2B]/12 text-[#B4EE2B] hover:bg-[#B4EE2B]/22'
                        }`}
                      >
                        {advisory.eligible_for_review ? (
                          <HeartHandshake className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <MapPin className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>
                          {ngoPanelOpen
                            ? 'Hide NGO Directory'
                            : advisory.eligible_for_review
                              ? 'Find NGOs to Donate'
                              : 'Contact an NGO'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </SurfaceCard>

              {ngoPanelOpen && (
                <Suspense fallback={<LoadingState message="Loading local NGO & food bank finder..." />}>
                  <NgoDiscoverySection
                    isOpen={ngoPanelOpen}
                    onClose={() => setNgoPanelOpen(false)}
                    scenario={scenario}
                    advisory={advisory}
                    activeBusiness={activeBusiness}
                    responsiblePerson={responsiblePerson}
                    activeHandoverId={activeHandoverId}
                    apiStatus={apiStatus}
                    selectedRecipientOrg={recipientOrg}
                    onSelectRecipient={handleSelectNgoRecipient}
                    onJumpToChecklist={() =>
                      checklistSectionRef.current?.scrollIntoView({
                        behavior: prefersReduced ? 'auto' : 'smooth',
                        block: 'start',
                      })
                    }
                  />
                </Suspense>
              )}

              {/* Explicit 3-Layer Trust Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <motion.div
                  initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, delay: 0.05, ease: EASE_EDITORIAL }}
                  className="rounded-xl border border-white/[0.09] bg-[#12160f] p-4"
                >
                  <div className="flex items-center gap-1.5 font-tech text-[11px] uppercase text-[#A2AD9B]">
                    <Cpu className="h-3.5 w-3.5 text-[#B4EE2B]" aria-hidden="true" />
                    <span>{isEvaluatedFromMl ? '1. ML Estimate' : '1. Evaluated Surplus'}</span>
                  </div>
                  <div className="mt-1 font-sans text-lg font-semibold tabular-nums text-[#F5F7F2]">
                    {evaluatedSurplusKg} kg
                  </div>
                  <div className="text-[12px] text-[#A2AD9B]">
                    {isEvaluatedFromMl
                      ? 'Forecast volume only; does not assess safety.'
                      : sourcePrediction
                        ? `Manual scenario input (ML forecast: ${sourcePrediction.predicted_waste_kg} kg).`
                        : 'Scenario surplus input; does not assess safety.'}
                  </div>
                </motion.div>

                <motion.div
                  initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, delay: 0.13, ease: EASE_EDITORIAL }}
                  className="rounded-xl border border-white/[0.09] bg-[#12160f] p-4"
                >
                  <div className="flex items-center gap-1.5 font-tech text-[11px] uppercase text-[#A2AD9B]">
                    <ThermometerSnowflake className="h-3.5 w-3.5 text-[#B4EE2B]" aria-hidden="true" />
                    <span>2. Rule Evaluation</span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[#F5F7F2]">
                    {advisory.in_safe_temp_band ? (
                      <CheckCircle2 className="h-4 w-4 text-[#B4EE2B]" aria-hidden="true" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-[#EAB308]" aria-hidden="true" />
                    )}
                    <span>{advisory.in_safe_temp_band ? 'Temp Within Window' : 'Temp Out of Band'}</span>
                  </div>
                  <div className="text-[12px] text-[#A2AD9B]">Deterministic threshold check on inputs.</div>
                </motion.div>

                <motion.div
                  initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, delay: 0.21, ease: EASE_EDITORIAL }}
                  className="rounded-xl border border-[#B4EE2B]/28 bg-[#151B10] p-4"
                >
                  <div className="flex items-center gap-1.5 font-tech text-[11px] uppercase text-[#B4EE2B]">
                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>3. Human Review</span>
                  </div>
                  <div className="mt-1 text-sm font-semibold text-[#F5F7F2]">
                    {allVerified ? 'Ready for Review' : `${verifiedCount}/${totalSteps} Checked`}
                  </div>
                  <div className="text-[12px] text-[#B2BCAA]">Required on-site verification before dispatch.</div>
                </motion.div>
              </div>

              {/* Checklist + Historical Context */}
              <div ref={checklistSectionRef} className="grid grid-cols-1 items-start gap-6 scroll-mt-24 lg:grid-cols-12">
                <SurfaceCard className="p-6 lg:col-span-7">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <ClipboardCheck className="h-4 w-4 text-[#B4EE2B]" aria-hidden="true" />
                        <h2 className="text-base font-semibold tracking-tight text-[#F5F7F2]">
                          3 · Human-Verified Donation Readiness Checklist
                        </h2>
                        {activeHandoverId && (
                          <StatusPill status={handoverStatus === 'dispatched' ? 'lime' : 'limeOutline'}>
                            {activeHandoverId} · {handoverStatus.replace('_', ' ')}
                          </StatusPill>
                        )}
                      </div>
                      <p className="mt-1 text-[13px] text-[#A2AD9B]">
                        Record on-site physical verification, reviewer, and recipient partner, then save your checklist.
                      </p>
                    </div>
                    <StatusPill status={allVerified ? 'lime' : 'neutral'}>
                      {verifiedCount} / {totalSteps} verified
                    </StatusPill>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="responsible-person" className="mb-1.5 block text-[13px] font-medium text-[#E4E9DF]">
                        Responsible Reviewer
                      </label>
                      <input
                        id="responsible-person"
                        type="text"
                        value={responsiblePerson}
                        onChange={(e) => {
                          setResponsiblePerson(e.target.value);
                          setHandoverDirty(true);
                          setHandoverFeedback('');
                        }}
                        placeholder="Shift Lead / Kitchen Manager"
                        className={fieldClass}
                      />
                    </div>
                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label htmlFor="recipient-org" className="block text-[13px] font-medium text-[#E4E9DF]">
                          Recipient Organization
                        </label>
                        <button
                          type="button"
                          onMouseEnter={() => { loadNgoDiscoverySection(); }}
                          onFocus={() => { loadNgoDiscoverySection(); }}
                          onClick={openAndScrollToNgoPanel}
                          className="font-tech text-[11px] text-[#B4EE2B] hover:underline"
                        >
                          Find NGO →
                        </button>
                      </div>
                      <input
                        id="recipient-org"
                        type="text"
                        value={recipientOrg}
                        onChange={(e) => {
                          setRecipientOrg(e.target.value);
                          setHandoverDirty(true);
                          setHandoverFeedback('');
                        }}
                        placeholder="City Food Rescue / NGO Partner"
                        className={fieldClass}
                      />
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
                    <div>
                      <label htmlFor="handover-notes" className="mb-1.5 block text-[13px] font-medium text-[#E4E9DF]">
                        Handover &amp; Dispatch Notes
                      </label>
                      <input
                        id="handover-notes"
                        type="text"
                        value={handoverNotes}
                        onChange={(e) => {
                          setHandoverNotes(e.target.value);
                          setHandoverDirty(true);
                          setHandoverFeedback('');
                        }}
                        placeholder="Pickup window & crate ID"
                        className={fieldClass}
                      />
                    </div>
                    <div>
                      <div className="mb-1.5 flex justify-between font-tech text-xs text-[#A2AD9B]">
                        <span>Checklist completion</span>
                        <span className="tabular-nums text-[#F5F7F2]">{checklistPct}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
                        <div
                          className="h-full rounded-full bg-[#B4EE2B] transition-[width] duration-200"
                          style={{ width: `${checklistPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="verdant-sub-surface mt-4 flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-3">
                    <div className="flex flex-wrap items-center gap-2 font-tech text-xs">
                      <Database className="h-3.5 w-3.5 text-[#B4EE2B]" aria-hidden="true" />
                      {handoverFeedback ? (
                        <span className="text-[#B4EE2B]">{handoverFeedback}</span>
                      ) : activeHandoverId ? (
                        <span className={handoverDirty ? 'text-[#F5C842]' : 'text-[#B2BCAA]'}>
                          {handoverDirty
                            ? `Unsaved changes to ${activeHandoverId}`
                            : `Synced · ${activeHandoverId}`}
                        </span>
                      ) : (
                        <span className="text-[#A2AD9B]">Not saved yet</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={handoverSaving || apiStatus !== 'online'}
                        onClick={() => handlePersistHandover()}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[#B4EE2B] px-4 py-1.5 text-xs font-semibold text-[#070907] transition hover:bg-[#C8F75E] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {handoverSaving ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{activeHandoverId ? 'Update Record' : 'Save Verification'}</span>
                      </button>
                      {(allVerified || activeHandoverId) && handoverStatus !== 'dispatched' && (
                        <button
                          type="button"
                          disabled={handoverSaving || apiStatus !== 'online'}
                          onClick={() => handlePersistHandover('dispatched')}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#B4EE2B]/40 bg-[#B4EE2B]/12 px-3.5 py-1.5 font-tech text-xs text-[#B4EE2B] transition hover:bg-[#B4EE2B]/22 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <Send className="h-3 w-3" aria-hidden="true" />
                          <span>Mark Dispatched</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {handoverError && (
                    <div
                      role="alert"
                      className="mt-3 rounded-xl border border-[#E86F51]/40 bg-[#E86F51]/10 px-3.5 py-2 text-xs text-[#F6BEB0]"
                    >
                      {handoverError}
                    </div>
                  )}

                  {allVerified && (
                    <div
                      role="status"
                      className="mt-4 flex items-center gap-2.5 rounded-xl border border-[#B4EE2B]/45 bg-[#B4EE2B]/12 px-4 py-3 text-xs font-medium text-[#B4EE2B]"
                    >
                      <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        Checklist completed — ready for responsible review. (Manual sign-off required per recipient and
                        local health regulations.)
                      </span>
                    </div>
                  )}

                  <ol className="mt-5 divide-y divide-white/[0.08]">
                    {checklistSteps.map((item, idx) => {
                      const st = checklistState[item.step] || { verified: false, timestamp: '', note: '', person: '' };
                      const noteId = `step-note-${idx}`;
                      return (
                        <li key={item.step} className="py-4 first:pt-0 last:pb-0">
                          <div
                            className={`rounded-xl border p-3.5 transition-colors ${
                              st.verified ? 'border-[#B4EE2B]/35 bg-[#B4EE2B]/[0.07]' : 'border-white/[0.08] bg-[#0A0D08]/45'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => toggleChecklistStep(item.step)}
                                aria-pressed={st.verified}
                                className="flex flex-1 items-start gap-3 text-left"
                              >
                                <span
                                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-tech text-[11px] transition-colors ${
                                    st.verified
                                      ? 'border-[#B4EE2B] bg-[#B4EE2B] font-semibold text-[#070907]'
                                      : 'border-[#B4EE2B]/45 text-[#B4EE2B]'
                                  }`}
                                >
                                  {st.verified ? '✓' : `0${idx + 1}`}
                                </span>
                                <div>
                                  <div
                                    className={`text-sm font-medium ${
                                      st.verified ? 'text-[#B4EE2B]' : 'text-[#F5F7F2]'
                                    }`}
                                  >
                                    {item.step}
                                  </div>
                                  <p className="mt-1 text-[13px] leading-relaxed text-[#A9B3A1]">{item.detail}</p>
                                </div>
                              </button>

                              <span className="shrink-0 font-tech text-[11px] text-[#A2AD9B]">
                                {st.verified ? 'Verified' : 'Pending'}
                              </span>
                            </div>

                            {st.verified && (
                              <div className="mt-2.5 flex flex-wrap items-center gap-3 pl-9 font-tech text-[11.5px] text-[#B4EE2B]">
                                <span>Logged: {st.timestamp}</span>
                                {st.person && <span>Reviewer: {st.person}</span>}
                              </div>
                            )}

                            <div className="mt-2.5 pl-9">
                              <label htmlFor={noteId} className="sr-only">
                                Verification notes for {item.step}
                              </label>
                              <input
                                id={noteId}
                                type="text"
                                value={st.note}
                                onChange={(e) => updateStepNote(item.step, e.target.value)}
                                placeholder="Optional verification note (e.g., measured temp, seal check)..."
                                className="w-full rounded-lg border border-white/10 bg-[#070907] px-3 py-1.5 text-xs text-[#E4E9DF] placeholder:text-[#8E9886] focus:border-[#B4EE2B]"
                              />
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </SurfaceCard>

                <div className="space-y-6 lg:col-span-5">
                  <SurfaceCard className="p-6">
                    <h3 className="font-tech text-xs uppercase tracking-wider text-[#E4E9DF]">
                      {isLiveOnly ? 'My Business Donation Context' : 'Historical Dataset Donation Context'}
                    </h3>
                    {tierStats.length === 0 ? (
                      <p className="mt-2.5 text-[13px] leading-relaxed text-[#A2AD9B]">
                        No live inventory logs recorded for your business yet. Log batches on the Dashboard or switch
                        to <strong className="text-[#E4E9DF]">With 2025 Baseline</strong> to view tier donation rates.
                      </p>
                    ) : (
                      <>
                        <p className="mt-1.5 text-[13px] leading-relaxed text-[#A2AD9B]">
                          Observed <code className="text-[#E4E9DF]">Donation_Made = Yes</code> share among status-logged
                          rows ({totalKnownDonationRows.toLocaleString('en-US')} of{' '}
                          {totalTierRows.toLocaleString('en-US')}):
                        </p>
                        <div className="mt-4 space-y-4">
                          {tierStats.map((item, idx) => (
                            <div key={item.tier}>
                              <div className="mb-1 flex justify-between text-xs">
                                <span className="font-medium text-[#F5F7F2]">{item.tier} Waste Tier</span>
                                <span className="font-tech tabular-nums text-[#B4EE2B]">
                                  {item.known_status_records > 0 ? `${item.pct_of_known}%` : '—'}
                                </span>
                              </div>
                              <AnimatedProgressBar
                                percentage={item.known_status_records > 0 ? item.pct_of_known : 0}
                                delay={idx * 0.1}
                              />
                              <p className="mt-1 font-tech text-[11.5px] text-[#A2AD9B]">
                                {item.known_status_records > 0
                                  ? `${item.donated_records.toLocaleString('en-US')} of ${item.known_status_records.toLocaleString('en-US')} logged (${item.total_records.toLocaleString('en-US')} total)`
                                  : `No logs in this tier yet (${item.total_records.toLocaleString('en-US')} total)`}
                              </p>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </SurfaceCard>

                  {recentHandovers.length > 0 && (
                    <SurfaceCard className="p-5">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <h3 className="font-tech text-xs uppercase tracking-wider text-[#B4EE2B]">
                          Saved Handovers ({recentHandovers.length})
                        </h3>
                        <Link to="/dashboard" className="font-tech text-[11px] text-[#A2AD9B] hover:text-[#B4EE2B]">
                          Dashboard →
                        </Link>
                      </div>
                      <div className="space-y-2">
                        {recentHandovers.slice(0, 5).map((h) => {
                          const isCurrent = activeHandoverId === h.handover_id;
                          return (
                            <div
                              key={h.handover_id}
                              className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs ${
                                isCurrent
                                  ? 'border-[#B4EE2B]/45 bg-[#171F12]'
                                  : 'border-white/[0.08] bg-[#0A0D08]/45'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => loadHandoverIntoWorkspace(h)}
                                className="min-w-0 flex-1 text-left"
                              >
                                <div className="flex items-center gap-1.5">
                                  <span className="font-tech text-[11px] text-[#B4EE2B]">{h.handover_id}</span>
                                  <span className="truncate font-medium text-[#F5F7F2]">
                                    {h.business_type} · {h.food_category}
                                  </span>
                                </div>
                                <div className="mt-0.5 font-tech text-[10.5px] text-[#A2AD9B]">
                                  {h.estimated_recoverable_kg} kg · {h.verified_count}/{h.total_steps} steps ·{' '}
                                  {h.status.replace('_', ' ')}
                                </div>
                              </button>
                              {apiStatus === 'online' && (
                                <button
                                  type="button"
                                  aria-label={`Delete handover ${h.handover_id}`}
                                  onClick={() => handleDeleteHandover(h.handover_id)}
                                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#8E9886] hover:bg-white/[0.06] hover:text-[#F39F8B]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </SurfaceCard>
                  )}

                  <SurfaceCard className="p-5">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => goToStep(2)}
                        className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-white/15 bg-white/[0.03] px-3 py-2 font-tech text-xs text-[#D5DCCF] transition-colors hover:border-white/30 hover:text-[#F5F7F2]"
                      >
                        ← Edit Temp
                      </button>
                      <button
                        type="button"
                        onClick={() => goToStep(0)}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/[0.03] px-3 py-2 font-tech text-xs text-[#D5DCCF] transition-colors hover:border-[#B4EE2B]/40 hover:text-[#B4EE2B]"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>New Triage</span>
                      </button>
                    </div>
                  </SurfaceCard>
                </div>
              </div>

              {/* Scope & Safety Notice */}
              <section
                aria-label="Advisory scope and food safety notice"
                className="flex items-start gap-3 rounded-2xl border border-[#EAB308]/30 bg-[#17140A] p-4 text-[13px] leading-relaxed text-[#E5DEC8]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#EAB308]" aria-hidden="true" />
                <div className="space-y-1.5">
                  <p>
                    <strong className="font-semibold text-[#F5F7F2]">Advisory Scope &amp; Safety Notice: </strong>
                    {advisory.disclaimer} Completing the checklist records human review steps only and does not replace
                    certified food-safety inspection or local health regulations.
                  </p>
                  <p className="flex items-start gap-1.5 font-tech text-[11.5px] text-[#BFB59B]">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      *Reference temperature windows reflect standard 4°C cold-chain &amp; 5°C–60°C danger-zone food
                      safety guidance ({activeCategoryGuide?.basis}). Meal-equivalent figures assume 0.40–0.55
                      kg/portion.
                    </span>
                  </p>
                </div>
              </section>
            </div>
          ) : (
            <SurfaceCard className="p-8 text-center">
              <ThermometerSnowflake className="mx-auto h-8 w-8 text-[#B4EE2B]" aria-hidden="true" />
              <h2 className="mt-3 font-editorial text-2xl text-[#F5F7F2]">No advisory evaluated yet</h2>
              <p className="mt-1.5 text-sm text-[#A9B3A1]">
                {apiStatus === 'offline'
                  ? 'Connect to the backend API to evaluate custom cold-chain parameters.'
                  : 'Complete steps 01–03 to compute cold-chain readiness.'}
              </p>
              <button
                type="button"
                onClick={() => goToStep(0)}
                className="mt-5 inline-flex min-h-[40px] items-center rounded-full bg-[#B4EE2B] px-5 py-2 text-xs font-semibold text-[#070907]"
              >
                Start Guided Triage
              </button>
            </SurfaceCard>
          )}
        </WizardStepSlide>
      )}
    </div>
  );
}
