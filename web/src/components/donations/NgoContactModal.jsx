import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  Loader2,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { EASE_EDITORIAL } from '../../lib/motion';
import { StatusPill } from '../StatusPill';

function buildDefaultExpiryText(scenario, advisory) {
  const shelf = Number(advisory?.input_context?.shelf_life_days ?? scenario?.shelf_life_days ?? 2);
  const temp = Number(advisory?.input_context?.storage_temperature ?? scenario?.storage_temperature ?? 4);
  const tempTxt = Number.isFinite(temp) ? `${temp.toFixed(1)}°C` : 'controlled storage';
  if (shelf <= 1) {
    return `Same-day use required (≤ 24 hours remaining; stored at ${tempTxt})`;
  }
  return `Estimated ${shelf} days remaining shelf life (stored at ${tempTxt})`;
}

function buildMessageBody({
  ngoName,
  mode,
  foodCategory,
  quantityKg,
  mealRange,
  expiryWindow,
  pickupLocation,
  businessName,
  contactPerson,
  readinessTier,
  includeInventoryDetails,
}) {
  const senderLabel = [contactPerson, businessName].filter(Boolean).join(' · ') || 'Surplus Food Donor';
  const greeting = `Hello ${ngoName} team,`;

  if (!includeInventoryDetails) {
    return [
      greeting,
      '',
      mode === 'pickup'
        ? 'We have surplus food suitable for donation and would like to check whether your team has capacity for a food pickup.'
        : 'We have surplus food suitable for donation and would like to coordinate a potential handover with your organization.',
      '',
      'Please let us know your current intake availability, accepted food guidelines, and preferred coordination steps.',
      '',
      'Thank you,',
      senderLabel,
    ].join('\n');
  }

  const lines = [
    greeting,
    '',
    mode === 'pickup'
      ? 'We are reaching out to request a surplus food pickup if your team currently has collection capacity:'
      : 'We would like to coordinate a surplus food donation handover with your organization. Batch summary:',
    '',
    `- Food Category: ${foodCategory || 'Surplus Food'}`,
    `- Available Quantity: ${quantityKg || '0'} kg${mealRange && mealRange !== '0' ? ` (approx. ${mealRange} meals)` : ''}`,
    `- Prep / Expiry Window: ${expiryWindow || 'To be confirmed on-site'}`,
    `- Pickup Location: ${pickupLocation || 'To be confirmed directly'}`,
  ];

  if (readinessTier) {
    lines.push(`- Cold-Chain Advisory Status: ${readinessTier}`);
  }

  lines.push(
    '',
    'Please confirm if you are able to accept this batch and let us know your preferred handover or pickup window.',
    '',
    'Thank you,',
    senderLabel
  );
  return lines.join('\n');
}

export function NgoContactModal({
  open,
  ngo,
  mode = 'email',
  scenario,
  advisory,
  activeBusiness,
  responsiblePerson = '',
  searchLocationLabel = '',
  activeHandoverId = null,
  apiStatus = 'online',
  onClose,
  onActionComplete,
}) {
  const prefersReduced = useReducedMotion();
  const closeBtnRef = useRef(null);
  const previousFocusRef = useRef(null);
  const ctx = advisory?.input_context || scenario || {};
  const defaultQty =
    Number(advisory?.estimated_recoverable_kg) > 0
      ? String(advisory.estimated_recoverable_kg)
      : String(ctx.predicted_waste_kg ?? '');
  const defaultLoc = activeBusiness?.location || searchLocationLabel || '';

  const [foodCategory, setFoodCategory] = useState(ctx.food_category || 'Prepared Food');
  const [quantityKg, setQuantityKg] = useState(defaultQty);
  const [expiryWindow, setExpiryWindow] = useState(() => buildDefaultExpiryText(scenario, advisory));
  const [pickupLocation, setPickupLocation] = useState(defaultLoc);
  const [contactPerson, setContactPerson] = useState(responsiblePerson || '');
  const [includeDetails, setIncludeDetails] = useState(true);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [manualDraft, setManualDraft] = useState(false);
  const [messageText, setMessageText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [completedState, setCompletedState] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open || !ngo) return;
    const nextCtx = advisory?.input_context || scenario || {};
    const nextQty =
      Number(advisory?.estimated_recoverable_kg) > 0
        ? String(advisory.estimated_recoverable_kg)
        : String(nextCtx.predicted_waste_kg ?? '');
    const nextExpiry = buildDefaultExpiryText(scenario, advisory);
    const nextLoc = activeBusiness?.location || searchLocationLabel || '';

    setFoodCategory(nextCtx.food_category || 'Prepared Food');
    setQuantityKg(nextQty);
    setExpiryWindow(nextExpiry);
    setPickupLocation(nextLoc);
    setContactPerson(responsiblePerson || '');
    setIncludeDetails(true);
    setConsentConfirmed(false);
    setManualDraft(false);
    setCopied(false);
    setCompletedState(null);
    setErrorMsg('');
    setMessageText(
      buildMessageBody({
        ngoName: ngo.name,
        mode,
        foodCategory: nextCtx.food_category || 'Prepared Food',
        quantityKg: nextQty,
        mealRange: advisory?.estimated_meal_range,
        expiryWindow: nextExpiry,
        pickupLocation: nextLoc,
        businessName: activeBusiness?.name,
        contactPerson: responsiblePerson,
        readinessTier: advisory?.readiness_tier,
        includeInventoryDetails: true,
      })
    );
  }, [open, ngo, mode, scenario, advisory, activeBusiness, responsiblePerson, searchLocationLabel]);

  useEffect(() => {
    if (!open || !ngo || manualDraft) return;
    setMessageText(
      buildMessageBody({
        ngoName: ngo.name,
        mode,
        foodCategory,
        quantityKg,
        mealRange: advisory?.estimated_meal_range,
        expiryWindow,
        pickupLocation,
        businessName: activeBusiness?.name,
        contactPerson,
        readinessTier: advisory?.readiness_tier,
        includeInventoryDetails: includeDetails,
      })
    );
  }, [
    open,
    ngo,
    mode,
    manualDraft,
    foodCategory,
    quantityKg,
    expiryWindow,
    pickupLocation,
    contactPerson,
    includeDetails,
    advisory,
    activeBusiness,
  ]);

  useEffect(() => {
    if (!open || !ngo) return undefined;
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
  }, [open, ngo, submitting, onClose]);

  if (typeof document === 'undefined') return null;

  const isPickupMode = mode === 'pickup' && Boolean(ngo?.supports_pickup);
  const canOpenEmail = Boolean(ngo?.email) && (mode === 'email' || isPickupMode);
  const subjectPrefix = isPickupMode ? 'Surplus Food Pickup Request' : 'Surplus Food Donation Inquiry';
  const subjectText = includeDetails
    ? `${subjectPrefix} — ${foodCategory} (${quantityKg || '0'} kg)`
    : `${subjectPrefix} — ${activeBusiness?.name || 'Local Food Donor'}`;

  const resetTemplate = () => {
    if (!ngo) return;
    setManualDraft(false);
    setMessageText(
      buildMessageBody({
        ngoName: ngo.name || '',
        mode,
        foodCategory,
        quantityKg,
        mealRange: advisory?.estimated_meal_range,
        expiryWindow,
        pickupLocation,
        businessName: activeBusiness?.name,
        contactPerson,
        readinessTier: advisory?.readiness_tier,
        includeInventoryDetails: includeDetails,
      })
    );
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(messageText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMsg('Clipboard access was blocked. You can manually select and copy the message text.');
    }
  };

  const handleConfirmAction = async (e) => {
    e.preventDefault();
    if (!ngo) return;
    if (!consentConfirmed) {
      setErrorMsg('Please confirm consent before preparing or sending your donation message.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    const channel = isPickupMode ? 'pickup_request' : canOpenEmail ? 'email' : 'message_copy';

    try {
      if (canOpenEmail) {
        const mailtoUrl = `mailto:${encodeURIComponent(ngo.email)}?subject=${encodeURIComponent(subjectText)}&body=${encodeURIComponent(messageText)}`;
        const link = document.createElement('a');
        link.href = mailtoUrl;
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        await navigator.clipboard.writeText(messageText).catch(() => {});
      }

      if (apiStatus === 'online' && activeBusiness?.business_id) {
        await api
          .logNgoContact({
            business_id: activeBusiness.business_id,
            handover_id: activeHandoverId || null,
            ngo_id: ngo.id,
            ngo_name: ngo.name,
            ngo_source: ngo.source_label || ngo.source || '',
            contact_channel: channel,
            food_category: includeDetails ? foodCategory : '',
            quantity_kg: includeDetails && Number.isFinite(Number(quantityKg)) ? Number(quantityKg) : null,
            pickup_location: includeDetails ? pickupLocation.trim() : '',
            message_text: messageText.slice(0, 1500),
            consent_confirmed: true,
          })
          .catch(() => {
            // Non-blocking audit log
          });
      }

      setCompletedState({
        channel,
        mailtoOpened: canOpenEmail,
        copiedFallback: !canOpenEmail,
      });

      onActionComplete?.({
        ngo,
        channel,
        messageText,
        consentConfirmed: true,
      });
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to complete contact action.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'min-h-[38px] w-full rounded-lg border border-white/15 bg-[#0D100B] px-3 py-1.5 text-xs text-[#F5F7F2] placeholder:text-[#858F7D] transition-colors hover:border-white/28 focus:border-[#B4EE2B] focus:outline-none focus:ring-2 focus:ring-[#B4EE2B]/20';

  return createPortal(
    <AnimatePresence>
      {open && ngo && (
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
            aria-labelledby="ngo-contact-modal-title"
            initial={prefersReduced ? false : { opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: EASE_EDITORIAL }}
            className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-2xl border border-[#B4EE2B]/28 bg-[#12160f] p-6 shadow-[0_24px_64px_rgba(0,0,0,0.85)]"
          >
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-tech text-[11px] uppercase tracking-wider text-[#B4EE2B]">
                {isPickupMode
                  ? 'Verified Pickup Request'
                  : canOpenEmail
                    ? 'Prefilled Donation Email'
                    : 'Prepare Donation Message'}
              </span>
              <StatusPill status="limeOutline">{ngo.source_label || 'Verified Directory'}</StatusPill>
            </div>
            <h2 id="ngo-contact-modal-title" className="mt-1 truncate text-lg font-semibold tracking-tight text-[#F5F7F2]">
              {ngo.name}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-tech text-[11px] text-[#A2AD9B]">
              {ngo.address && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3 text-[#B4EE2B]" aria-hidden="true" />
                  <span>{ngo.address}</span>
                </span>
              )}
              {ngo.distance_km !== null && ngo.distance_km !== undefined && (
                <span className="text-[#B4EE2B] tabular-nums">{ngo.distance_km} km away</span>
              )}
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close contact dialog"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-[#A2AD9B] transition hover:border-white/25 hover:text-[#F5F7F2]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {completedState ? (
          <div className="mt-5 space-y-4" aria-live="polite">
            <div className="rounded-xl border border-[#B4EE2B]/40 bg-[#182113] p-5">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#B4EE2B] text-[#070907]">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-base font-semibold text-[#F5F7F2]">
                    {completedState.mailtoOpened
                      ? `Email draft opened for ${ngo.name}`
                      : `Donation message ready for ${ngo.name}`}
                  </h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-[#C7D0C0]">
                    {completedState.mailtoOpened
                      ? 'Your default mail application was launched with the reviewed donation message. If your browser uses webmail instead of a desktop client, copy the message below and paste it directly.'
                      : 'The reviewed donation message was copied to your clipboard and recorded as the selected recipient in your Donation Readiness Checklist.'}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 font-tech text-[11px] text-[#B4EE2B]">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Recipient field in your checklist updated to: {ngo.name}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="verdant-sub-surface flex flex-wrap items-center justify-between gap-2.5 p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyMessage}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-1.5 font-tech text-xs text-[#E4E9DF] transition hover:border-[#B4EE2B]/50 hover:text-[#B4EE2B]"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-[#B4EE2B]" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copied Message' : 'Copy Message'}</span>
                </button>
                {ngo.phone && (
                  <a
                    href={`tel:${ngo.phone.replace(/[^\d+]/g, '')}`}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-1.5 font-tech text-xs text-[#E4E9DF] transition hover:border-[#B4EE2B]/50 hover:text-[#B4EE2B]"
                  >
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Call {ngo.phone}</span>
                  </a>
                )}
                {ngo.website && (
                  <a
                    href={ngo.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-1.5 font-tech text-xs text-[#E4E9DF] transition hover:border-[#B4EE2B]/50 hover:text-[#B4EE2B]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Visit Website</span>
                  </a>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[38px] items-center rounded-full bg-[#B4EE2B] px-5 py-1.5 text-xs font-semibold text-[#070907] transition hover:bg-[#C8F75E]"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleConfirmAction} className="mt-5 space-y-4">
            {!advisory?.eligible_for_review && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[#EAB308]/35 bg-[#17140A] px-3.5 py-2.5 text-xs text-[#F6DF98]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#EAB308]" aria-hidden="true" />
                <span>
                  Current batch advisory tier is <strong>{advisory?.readiness_tier || 'Review Required'}</strong>.
                  Verify cold-chain temperature and food safety compliance on-site before finalizing dispatch.
                </span>
              </div>
            )}

            <div className="verdant-sub-surface flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#E4E9DF]">
                <input
                  type="checkbox"
                  checked={includeDetails}
                  onChange={(e) => {
                    setIncludeDetails(e.target.checked);
                    setManualDraft(false);
                  }}
                  className="h-4 w-4 accent-[#B4EE2B]"
                />
                <span>Include surplus batch details &amp; pickup location in message</span>
              </label>
              {manualDraft && (
                <button
                  type="button"
                  onClick={resetTemplate}
                  className="inline-flex items-center gap-1 font-tech text-[11px] text-[#B4EE2B] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Reset Template</span>
                </button>
              )}
            </div>

            {includeDetails && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="ngo-msg-cat" className="mb-1 block font-tech text-[11px] uppercase text-[#A2AD9B]">
                    Food Category
                  </label>
                  <input
                    id="ngo-msg-cat"
                    type="text"
                    value={foodCategory}
                    onChange={(e) => setFoodCategory(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="ngo-msg-qty" className="mb-1 block font-tech text-[11px] uppercase text-[#A2AD9B]">
                    Available Quantity (kg)
                  </label>
                  <input
                    id="ngo-msg-qty"
                    type="text"
                    value={quantityKg}
                    onChange={(e) => setQuantityKg(e.target.value)}
                    className={`${inputClass} font-tech tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="ngo-msg-exp" className="mb-1 block font-tech text-[11px] uppercase text-[#A2AD9B]">
                    Est. Prep / Expiry Window
                  </label>
                  <input
                    id="ngo-msg-exp"
                    type="text"
                    value={expiryWindow}
                    onChange={(e) => setExpiryWindow(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="ngo-msg-loc" className="mb-1 block font-tech text-[11px] uppercase text-[#A2AD9B]">
                    Pickup Location
                  </label>
                  <input
                    id="ngo-msg-loc"
                    type="text"
                    value={pickupLocation}
                    onChange={(e) => setPickupLocation(e.target.value)}
                    placeholder="Street address, neighborhood, or branch"
                    className={inputClass}
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="ngo-msg-contact" className="mb-1 block font-tech text-[11px] uppercase text-[#A2AD9B]">
                Contact Person (Optional)
              </label>
              <input
                id="ngo-msg-contact"
                type="text"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Shift Lead / Coordinator name & callback number"
                className={inputClass}
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label htmlFor="ngo-msg-body" className="font-tech text-[11px] uppercase text-[#A2AD9B]">
                  Review &amp; Edit Donation Message
                </label>
                {ngo.email && (
                  <span className="font-tech text-[11px] text-[#A2AD9B]">To: {ngo.email}</span>
                )}
              </div>
              <textarea
                id="ngo-msg-body"
                rows={8}
                value={messageText}
                onChange={(e) => {
                  setManualDraft(true);
                  setMessageText(e.target.value);
                }}
                className="w-full rounded-xl border border-white/15 bg-[#0D100B] p-3 font-sans text-[13px] leading-relaxed text-[#F5F7F2] transition-colors hover:border-white/28 focus:border-[#B4EE2B]"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#B4EE2B]/25 bg-[#151B10] p-3.5 text-xs leading-relaxed text-[#E4E9DF]">
              <input
                type="checkbox"
                checked={consentConfirmed}
                onChange={(e) => {
                  setConsentConfirmed(e.target.checked);
                  setErrorMsg('');
                }}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#B4EE2B]"
              />
              <span>
                I have reviewed this message and consent to sharing{' '}
                {includeDetails
                  ? 'my pickup location and surplus food details'
                  : 'this general donation inquiry'}{' '}
                with <strong className="text-[#F5F7F2]">{ngo.name}</strong>.
              </span>
            </label>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-[#E86F51]/40 bg-[#E86F51]/10 px-3.5 py-2.5 text-xs text-[#F6BEB0]"
              >
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                onClick={handleCopyMessage}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-4 py-1.5 font-tech text-xs text-[#D5DCCF] hover:border-[#B4EE2B]/45 hover:text-[#B4EE2B]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#B4EE2B]" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy Draft'}</span>
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="min-h-[38px] rounded-full border border-white/15 bg-white/[0.04] px-4 py-1.5 font-tech text-xs text-[#D5DCCF] hover:border-white/30 hover:text-[#F5F7F2]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !consentConfirmed}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#B4EE2B] px-5 py-1.5 text-xs font-semibold text-[#070907] transition hover:bg-[#C8F75E] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {submitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : isPickupMode ? (
                    <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : canOpenEmail ? (
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {isPickupMode
                      ? canOpenEmail
                        ? 'Confirm & Open Pickup Email'
                        : 'Confirm & Copy Pickup Request'
                      : canOpenEmail
                        ? 'Confirm & Open Email'
                        : 'Confirm & Copy Message'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
