import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  CloudOff,
  Cpu,
  Info,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  ThermometerSnowflake,
  UserCheck,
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

export function DonationPage() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { latestPrediction, recentPredictions, metadata, dashboardData, apiStatus } = useAppState();

  const paramPredictionId = searchParams.get('prediction_id');
  const sourceParam = searchParams.get('source');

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

    return {
      business_type: validBiz,
      food_category: validCat,
      predicted_waste_kg:
        searchParams.get('predicted_waste_kg') ?? String(sourcePrediction?.predicted_waste_kg ?? 14.0),
      purchase_quantity:
        searchParams.get('purchase_quantity') ?? String(sourcePrediction?.purchase_quantity ?? 140),
      daily_demand: searchParams.get('daily_demand') ?? String(sourcePrediction?.daily_demand ?? 95),
      shelf_life_days: searchParams.get('shelf_life_days') ?? String(sourcePrediction?.shelf_life_days ?? 2),
      storage_temperature:
        searchParams.get('storage_temperature') ?? String(sourcePrediction?.storage_temperature ?? 4.0),
    };
  }, [searchParams, sourcePrediction, metadata]);

  const [scenario, setScenario] = useState(initialScenario);
  const syncedBaselineRef = useRef(initialScenario);
  const hasUserEditedRef = useRef(false);
  const [scenarioModified, setScenarioModified] = useState(false);
  const [evaluationStale, setEvaluationStale] = useState(false);

  const [advisory, setAdvisory] = useState(() =>
    scenarioMatchesPrediction(initialScenario, sourcePrediction)
      ? sourcePrediction?.donation_advisory || null
      : null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Human-verified operational checklist state
  const [responsiblePerson, setResponsiblePerson] = useState('');
  const [checklistState, setChecklistState] = useState({});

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
    setError('');
  };

  const evaluateScenario = async (payloadObj) => {
    if (apiStatus === 'offline') {
      setError('Live advisory re-evaluation requires the FastAPI backend (/api/advisory).');
      return;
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
    } catch (err) {
      setError(err.message || 'Unable to evaluate donation advisory.');
    } finally {
      setLoading(false);
    }
  };

  const searchKey = searchParams.toString();
  useEffect(() => {
    if (hasUserEditedRef.current) return;
    setScenario(initialScenario);
    syncedBaselineRef.current = initialScenario;
    setScenarioModified(false);
    if (scenarioMatchesPrediction(initialScenario, sourcePrediction) && sourcePrediction?.donation_advisory) {
      setAdvisory(sourcePrediction.donation_advisory);
      setEvaluationStale(false);
    } else if (apiStatus === 'online') {
      evaluateScenario(initialScenario);
    }
  }, [searchKey, sourcePrediction, apiStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = (e) => {
    e.preventDefault();
    evaluateScenario(scenario);
  };

  const toggleChecklistStep = (stepKey) => {
    setChecklistState((prev) => {
      const existing = prev[stepKey] || { verified: false, timestamp: '', note: '', person: '' };
      const nextVerified = !existing.verified;
      const nowStamp = nextVerified
        ? new Date().toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
        : '';
      return {
        ...prev,
        [stepKey]: {
          ...existing,
          verified: nextVerified,
          timestamp: nowStamp,
          person: nextVerified ? responsiblePerson.trim() || existing.person : '',
        },
      };
    });
  };

  const updateStepNote = (stepKey, note) => {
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

  const fieldClass =
    'min-h-[40px] w-full rounded-lg border border-white/15 bg-[#0C0F08] px-3 py-2 text-sm text-[#F4F6EF] transition-colors hover:border-white/28 focus:border-[#C6FA32]';

  const activeCategoryGuide = CATEGORY_STORAGE_GUIDELINES[scenario.food_category];
  const scenarioTemp = Number(scenario.storage_temperature);
  const scenarioTempInBand = isTemperatureWithinRuleBand(scenario.food_category, scenarioTemp);

  const checklistSteps = advisory?.checklist || [];
  const verifiedCount = checklistSteps.filter((c) => checklistState[c.step]?.verified).length;
  const totalSteps = checklistSteps.length;
  const allVerified = totalSteps > 0 && verifiedCount === totalSteps;
  const checklistPct = totalSteps > 0 ? Math.round((verifiedCount / totalSteps) * 100) : 0;

  const tierStats =
    dashboardData?.tier_donation_stats && dashboardData.tier_donation_stats.length > 0
      ? dashboardData.tier_donation_stats
      : FALLBACK_TIER_STATS;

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

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <OfflineBanner
        contextLabel="Live advisory evaluation (/api/advisory) requires the FastAPI backend"
        liveOnlyNote="Dynamic rule re-evaluation is unavailable offline; originating predictions, safety thresholds, and human checklist remain accessible."
      />

      <PageHeader
        eyebrow="Surplus Recovery Triage"
        title="Donation"
        accent="Advisory"
        description="Separate ML waste estimates from deterministic cold-chain storage rules and on-site human verification before dispatching surplus."
        rightSlot={
          <div className="flex flex-wrap items-center gap-2.5">
            {sourcePrediction && (
              <Link
                to={`/predict${returnToPredictQuery}`}
                state={{ prediction: sourcePrediction }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#C6FA32]/40 bg-[#C6FA32]/10 px-4 py-2 font-tech text-xs text-[#C6FA32] transition-colors hover:bg-[#C6FA32]/18"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Return to Prediction ({sourcePrediction.prediction_id})</span>
              </Link>
            )}
            <Link
              to={`/predict${returnToPredictQuery}`}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 font-tech text-xs text-[#E4E9DC] transition-colors hover:border-[#C6FA32]/50 hover:text-[#C6FA32]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#C6FA32]" aria-hidden="true" />
              <span>{sourcePrediction ? 'Model New Batch' : 'Run ML Predictor'}</span>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Left Column: Scenario Parameters + Reference Data */}
        <div className="space-y-6 lg:col-span-5">
          <SurfaceCard as="form" onSubmit={handleSubmit} className="p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
              <div>
                <h2 className="font-tech text-xs uppercase tracking-wider text-[#C6FA32]">
                  1 · ML Prediction &amp; Scenario Inputs
                </h2>
                <p className="mt-0.5 text-[12px] text-[#9CA590]">
                  Surplus quantity is an ML estimate; editing fields requires re-evaluating rule status.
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="adv_business" className="mb-1.5 block text-[13px] font-medium text-[#E4E9DC]">
                  Business Type
                </label>
                <select
                  id="adv_business"
                  value={scenario.business_type}
                  onChange={(e) => updateScenarioField('business_type', e.target.value)}
                  className={fieldClass}
                >
                  {metadata.business_types.map((bt) => (
                    <option key={bt} value={bt}>
                      {bt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="adv_category" className="mb-1.5 block text-[13px] font-medium text-[#E4E9DC]">
                  Food Category
                </label>
                <select
                  id="adv_category"
                  value={scenario.food_category}
                  onChange={(e) => updateScenarioField('food_category', e.target.value)}
                  className={fieldClass}
                >
                  {metadata.food_categories.map((fc) => (
                    <option key={fc} value={fc}>
                      {fc}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="adv_waste" className="mb-1.5 block text-[13px] font-medium text-[#E4E9DC]">
                  Predicted Surplus <span className="font-tech text-[#9CA590]">(kg)</span>
                </label>
                <input
                  id="adv_waste"
                  type="number"
                  min="0"
                  max="2000"
                  step="any"
                  required
                  value={scenario.predicted_waste_kg}
                  onChange={(e) => updateScenarioField('predicted_waste_kg', e.target.value)}
                  className={`${fieldClass} font-tech tabular-nums`}
                />
              </div>

              <div>
                <label htmlFor="adv_shelf" className="mb-1.5 block text-[13px] font-medium text-[#E4E9DC]">
                  Remaining Shelf Life <span className="font-tech text-[#9CA590]">(days)</span>
                </label>
                <input
                  id="adv_shelf"
                  type="number"
                  min="1"
                  max="60"
                  required
                  value={scenario.shelf_life_days}
                  onChange={(e) => updateScenarioField('shelf_life_days', e.target.value)}
                  className={`${fieldClass} font-tech tabular-nums`}
                />
              </div>

              <div className="sm:col-span-2">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="adv_temp" className="text-[13px] font-medium text-[#E4E9DC]">
                    Observed Storage Temperature <span className="font-tech text-[#9CA590]">(°C)</span>
                  </label>
                  <span className={`font-tech text-xs ${scenarioTempInBand ? 'text-[#C6FA32]' : 'text-[#F2CB57]'}`}>
                    {scenarioTempInBand ? 'Within reference band' : 'Outside reference band'}
                  </span>
                </div>
                <input
                  id="adv_temp"
                  type="number"
                  min="-25"
                  max="50"
                  step="any"
                  required
                  value={scenario.storage_temperature}
                  onChange={(e) => updateScenarioField('storage_temperature', e.target.value)}
                  className={`${fieldClass} font-tech tabular-nums`}
                />
                <p className="mt-1.5 text-[12px] text-[#9CA590]">
                  Reference band for {scenario.food_category}: {activeCategoryGuide?.idealTempRange} (
                  {activeCategoryGuide?.basis}).
                </p>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-[#E86A50]/40 bg-[#E86A50]/10 px-3.5 py-2.5 text-xs text-[#F4B4A6]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || apiStatus === 'offline'}
              className="mt-5 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-[#C6FA32] px-5 py-2.5 text-xs font-semibold text-[#080A07] transition-colors hover:bg-[#D4FC65] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Evaluating Rules...</span>
                </>
              ) : apiStatus === 'offline' ? (
                <>
                  <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Backend Offline — Re-evaluation Unavailable</span>
                </>
              ) : (
                <span>Evaluate Rule-Based Readiness</span>
              )}
            </button>
          </SurfaceCard>

          {/* Historical Dataset Context with Verified Denominators */}
          <SurfaceCard className="p-6">
            <h3 className="font-tech text-xs uppercase tracking-wider text-[#E4E9DC]">
              Historical Dataset Donation Context
            </h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#9CA590]">
              Observed <code className="text-[#E4E9DC]">Donation_Made = Yes</code> share among records with logged
              donation status (7,767 of 8,000 rows; 233 rows had blank status):
            </p>
            <div className="mt-4 space-y-4">
              {tierStats.map((item) => (
                <div key={item.tier}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="font-medium text-[#F4F6EF]">{item.tier} Waste Tier</span>
                    <span className="font-tech tabular-nums text-[#C6FA32]">{item.pct_of_known}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div className="h-full rounded-full bg-[#C6FA32]" style={{ width: `${item.pct_of_known}%` }} />
                  </div>
                  <p className="mt-1 font-tech text-[11.5px] text-[#9CA590]">
                    {item.donated_records.toLocaleString('en-US')} of{' '}
                    {item.known_status_records.toLocaleString('en-US')} status-logged records (
                    {item.total_records.toLocaleString('en-US')} total in tier)
                  </p>
                </div>
              ))}
            </div>
          </SurfaceCard>
        </div>

        {/* Right Column: Three-Layer Separation (ML Prediction vs Rules vs Human Verification) */}
        <div className="space-y-6 lg:col-span-7">
          {!advisory ? (
            <SurfaceCard className="p-6">
              <div className="flex items-center gap-2 font-tech text-xs uppercase tracking-wider text-[#9CA590]">
                <ThermometerSnowflake className="h-4 w-4 text-[#C6FA32]" aria-hidden="true" />
                <span>Rule-Based Cold-Chain Evaluation</span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#D7DDD0]">
                {apiStatus === 'offline'
                  ? 'Start the FastAPI backend and click Retry Connection to evaluate custom advisory parameters, or generate a prediction while connected.'
                  : 'Submit scenario parameters on the left to compute rule-based storage evaluation and open the human verification checklist.'}
              </p>
            </SurfaceCard>
          ) : (
            <>
              {/* Explicit 3-Layer Trust Banner */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-white/[0.09] bg-[#11150C] p-3.5">
                  <div className="flex items-center gap-1.5 font-tech text-[11px] uppercase text-[#9CA590]">
                    <Cpu className="h-3.5 w-3.5 text-[#C6FA32]" aria-hidden="true" />
                    <span>1. ML Estimate</span>
                  </div>
                  <div className="mt-1 font-sans text-lg font-semibold tabular-nums text-[#F4F6EF]">
                    {advisory.input_context?.predicted_waste_kg ?? scenario.predicted_waste_kg} kg
                  </div>
                  <div className="text-[12px] text-[#9CA590]">Forecast volume only; does not assess safety.</div>
                </div>

                <div className="rounded-xl border border-white/[0.09] bg-[#11150C] p-3.5">
                  <div className="flex items-center gap-1.5 font-tech text-[11px] uppercase text-[#9CA590]">
                    <ThermometerSnowflake className="h-3.5 w-3.5 text-[#C6FA32]" aria-hidden="true" />
                    <span>2. Rule Evaluation</span>
                  </div>
                  <div className="mt-1 text-sm font-semibold text-[#F4F6EF]">
                    {advisory.in_safe_temp_band ? 'Temp Within Window' : 'Temp Out of Band'}
                  </div>
                  <div className="text-[12px] text-[#9CA590]">Deterministic threshold check on inputs.</div>
                </div>

                <div className="rounded-xl border border-[#C6FA32]/28 bg-[#141A0D] p-3.5">
                  <div className="flex items-center gap-1.5 font-tech text-[11px] uppercase text-[#C6FA32]">
                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>3. Human Review</span>
                  </div>
                  <div className="mt-1 text-sm font-semibold text-[#F4F6EF]">
                    {allVerified ? 'Ready for Review' : `${verifiedCount}/${totalSteps} Checked`}
                  </div>
                  <div className="text-[12px] text-[#B4BCA9]">Required on-site verification before dispatch.</div>
                </div>
              </div>

              {/* Layer 2: Rule-Based Cold-Chain & Recipient Evaluation */}
              <SurfaceCard variant="accent" className="p-6" aria-live="polite">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-tech text-xs uppercase tracking-wider text-[#C6FA32]">
                    2 · Rule-Based Storage &amp; Redistribution Evaluation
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
                  <div className="mt-3 rounded-lg border border-[#E8B931]/35 bg-[#E8B931]/10 px-3 py-2 text-xs text-[#F2CB57]">
                    Input parameters have changed since this rule evaluation was generated. Re-run evaluation above to
                    update thresholds.
                  </div>
                )}

                <p className="mt-3 text-[15px] leading-relaxed text-[#F4F6EF]">{advisory.readiness_summary}</p>

                <div className="verdant-sub-surface mt-5 grid grid-cols-1 divide-y divide-white/[0.08] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                  <div className="p-4">
                    <div className="font-tech text-[11px] uppercase text-[#9CA590]">Conservative Recoverable</div>
                    <div className="mt-1 font-sans text-2xl font-semibold tabular-nums text-[#F4F6EF]">
                      {Number(advisory.estimated_recoverable_kg).toFixed(2)}{' '}
                      <span className="font-tech text-xs text-[#C6FA32]">kg</span>
                    </div>
                    <div className="mt-1 text-[12px] text-[#9CA590]">
                      Rule factor applied to ML surplus estimate
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="font-tech text-[11px] uppercase text-[#9CA590]">Portion Benchmark</div>
                    <div className="mt-1 font-sans text-2xl font-semibold tabular-nums text-[#F4F6EF]">
                      {advisory.estimated_meal_range}{' '}
                      <span className="font-tech text-xs text-[#9CA590]">meals*</span>
                    </div>
                    <div className="mt-1 text-[12px] text-[#9CA590]">0.40–0.55 kg/portion heuristic</div>
                  </div>

                  <div className="p-4">
                    <div className="font-tech text-[11px] uppercase text-[#9CA590]">Reference Safe Window</div>
                    <div className="mt-1.5 flex items-center gap-1.5 font-tech text-xs font-medium text-[#F4F6EF]">
                      {advisory.in_safe_temp_band ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#C6FA32]" aria-hidden="true" />
                      ) : (
                        <ShieldAlert className="h-4 w-4 shrink-0 text-[#E8B931]" aria-hidden="true" />
                      )}
                      <span>{advisory.ideal_temp_range}</span>
                    </div>
                    <div className="mt-1 font-tech text-[11.5px] text-[#9CA590]">
                      Evaluated at {advisory.input_context?.storage_temperature ?? scenario.storage_temperature}°C (
                      {advisory.in_safe_temp_band ? 'Within window' : 'Outside window'})
                    </div>
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#0C0F08] px-4 py-3 text-[13px] text-[#D7DDD0]">
                  <strong className="font-semibold text-[#F4F6EF]">Recipient Channel Suitability: </strong>
                  {advisory.suggested_channel}
                </div>
              </SurfaceCard>

              {/* Layer 3: Human-Verified Operational Checklist */}
              <SurfaceCard className="p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
                  <div>
                    <div className="inline-flex items-center gap-2">
                      <ClipboardCheck className="h-4 w-4 text-[#C6FA32]" aria-hidden="true" />
                      <h2 className="text-base font-semibold tracking-tight text-[#F4F6EF]">
                        3 · Human-Verified Donation Readiness Checklist
                      </h2>
                    </div>
                    <p className="mt-1 text-[13px] text-[#9CA590]">
                      Record on-site physical verification, responsible staff member, and inspection notes.
                    </p>
                  </div>
                  <StatusPill status={allVerified ? 'lime' : 'neutral'}>
                    {verifiedCount} / {totalSteps} verified
                  </StatusPill>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
                  <div>
                    <label htmlFor="responsible-person" className="mb-1.5 block text-[13px] font-medium text-[#E4E9DC]">
                      Responsible Reviewer
                    </label>
                    <input
                      id="responsible-person"
                      type="text"
                      value={responsiblePerson}
                      onChange={(e) => setResponsiblePerson(e.target.value)}
                      placeholder="e.g. Shift Lead / Kitchen Manager"
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <div className="mb-1.5 flex justify-between font-tech text-xs text-[#9CA590]">
                      <span>Checklist completion</span>
                      <span className="tabular-nums text-[#F4F6EF]">{checklistPct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
                      <div
                        className="h-full rounded-full bg-[#C6FA32] transition-[width] duration-200"
                        style={{ width: `${checklistPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {allVerified && (
                  <div
                    role="status"
                    className="mt-4 flex items-center gap-2.5 rounded-xl border border-[#C6FA32]/45 bg-[#C6FA32]/12 px-4 py-3 text-xs font-medium text-[#C6FA32]"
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
                            st.verified ? 'border-[#C6FA32]/35 bg-[#141A0D]' : 'border-white/[0.07] bg-[#0C0F08]'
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
                                    ? 'border-[#C6FA32] bg-[#C6FA32] font-semibold text-[#080A07]'
                                    : 'border-[#C6FA32]/45 text-[#C6FA32]'
                                }`}
                              >
                                {st.verified ? '✓' : `0${idx + 1}`}
                              </span>
                              <div>
                                <div
                                  className={`text-sm font-medium ${
                                    st.verified ? 'text-[#C6FA32]' : 'text-[#F4F6EF]'
                                  }`}
                                >
                                  {item.step}
                                </div>
                                <p className="mt-1 text-[13px] leading-relaxed text-[#A3AC97]">{item.detail}</p>
                              </div>
                            </button>

                            <span className="shrink-0 font-tech text-[11px] text-[#9CA590]">
                              {st.verified ? 'Verified' : 'Pending'}
                            </span>
                          </div>

                          {st.verified && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-3 pl-9 font-tech text-[11.5px] text-[#C6FA32]">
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
                              className="w-full rounded-lg border border-white/10 bg-[#080A07] px-3 py-1.5 text-xs text-[#E4E9DC] placeholder:text-[#8C9580] focus:border-[#C6FA32]"
                            />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </SurfaceCard>

              {/* Scope & Safety Notice */}
              <section
                aria-label="Advisory scope and food safety notice"
                className="flex items-start gap-3 rounded-2xl border border-[#E8B931]/30 bg-[#15130A] p-4 text-[13px] leading-relaxed text-[#E2DBC3]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#E8B931]" aria-hidden="true" />
                <div className="space-y-1.5">
                  <p>
                    <strong className="font-semibold text-[#F4F6EF]">Advisory Scope &amp; Safety Notice: </strong>
                    {advisory.disclaimer} Completing the checklist records human review steps only and does not replace
                    certified food-safety inspection or local health regulations.
                  </p>
                  <p className="flex items-start gap-1.5 font-tech text-[11.5px] text-[#B8B19A]">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      *Reference temperature windows reflect standard 4°C cold-chain &amp; 5°C–60°C danger-zone food
                      safety guidance ({activeCategoryGuide?.basis}). Meal-equivalent figures assume 0.40–0.55
                      kg/portion.
                    </span>
                  </p>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
