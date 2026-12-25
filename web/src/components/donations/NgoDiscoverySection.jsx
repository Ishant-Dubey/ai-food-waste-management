import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Building2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Filter,
  Globe,
  HeartHandshake,
  Loader2,
  LocateFixed,
  Mail,
  MapPin,
  MessageSquarePlus,
  Phone,
  Search,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { EASE_EDITORIAL } from '../../lib/motion';
import { StatusPill } from '../StatusPill';
import { ChipGroup } from '../shared/ChipGroup';
import { SurfaceCard } from '../shared/SurfaceCard';
import { EmptyState, ErrorState, LoadingState } from '../shared/StateBlocks';
import { NgoContactModal } from './NgoContactModal';

const RADIUS_OPTIONS = [10, 25, 50];
const CATEGORY_FILTER_OPTIONS = ['All', 'Prepared Food', 'Bakery', 'Dairy', 'Fruits', 'Vegetables', 'Meat'];
const NGO_PAGE_SIZE = 6;

function buildPageNumbers(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);
  if (start > 2) pages.push('ellipsis-left');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < totalPages - 1) pages.push('ellipsis-right');
  pages.push(totalPages);
  return pages;
}

function NgoLogoAvatar({ name, logoUrl }) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);

  if (logoUrl && !imgFailed) {
    return (
      <img
        src={logoUrl}
        alt={`${name} logo`}
        width={44}
        height={44}
        loading="lazy"
        decoding="async"
        onError={() => setImgFailed(true)}
        className="h-11 w-11 shrink-0 rounded-xl border border-white/12 bg-[#0D100B] object-cover"
      />
    );
  }

  const initials = String(name || 'NG')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <span
      aria-hidden="true"
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#B4EE2B]/28 bg-[#B4EE2B]/10 font-tech text-xs font-semibold text-[#B4EE2B]"
    >
      {initials || <Building2 className="h-4 w-4" />}
    </span>
  );
}

export function NgoDiscoverySection({
  isOpen,
  onClose,
  scenario,
  advisory,
  activeBusiness,
  responsiblePerson = '',
  activeHandoverId = null,
  apiStatus = 'online',
  selectedRecipientOrg = '',
  onSelectRecipient,
  onJumpToChecklist,
}) {
  const prefersReduced = useReducedMotion();
  const batchCategory = advisory?.input_context?.food_category || scenario?.food_category || 'Prepared Food';

  const [locationInput, setLocationInput] = useState(() => activeBusiness?.location || '');
  const [activeCoords, setActiveCoords] = useState(null); // { lat, lon }
  const [radiusKm, setRadiusKm] = useState(25);
  const [searchText, setSearchText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [directContactOnly, setDirectContactOnly] = useState(false);

  const [loading, setLoading] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [apiError, setApiError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);

  const [discoveryResult, setDiscoveryResult] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [contactConfirmation, setContactConfirmation] = useState(null);
  const [modalState, setModalState] = useState({ open: false, ngo: null, mode: 'email' });

  const abortRef = useRef(null);
  const sectionRef = useRef(null);
  const resultsTopRef = useRef(null);

  useEffect(() => {
    if (!locationInput && activeBusiness?.location) {
      setLocationInput(activeBusiness.location);
    }
  }, [activeBusiness?.location, locationInput]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const executeDiscovery = useCallback(
    async ({ location = locationInput, coords = activeCoords, radius = radiusKm } = {}) => {
      if (apiStatus === 'offline') {
        setApiError('Unable to search NGO directories while offline. Please check your connection and try again.');
        setHasSearched(true);
        return;
      }

      const trimmedLoc = String(location || '').trim();
      if (!coords && trimmedLoc.length < 2) {
        setLocationError('Enter a city, neighborhood, or postal code, or use current location.');
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setLocationError('');
      setApiError('');
      setHasSearched(true);
      setCurrentPage(1);

      try {
        const res = await api.discoverNgos(
          {
            location: coords ? undefined : trimmedLoc,
            lat: coords?.lat,
            lon: coords?.lon,
            radius_km: radius,
          },
          controller.signal
        );
        setDiscoveryResult(res);
        if (coords && res?.search_center?.display_name) {
          setLocationInput(res.search_center.display_name);
        }
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setApiError(err?.message || 'Unable to reach NGO discovery directories right now.');
      } finally {
        if (abortRef.current === controller) {
          setLoading(false);
        }
      }
    },
    [apiStatus, locationInput, activeCoords, radiusKm]
  );

  const handleManualSearchSubmit = (e) => {
    e.preventDefault();
    setActiveCoords(null);
    executeDiscovery({ location: locationInput, coords: null, radius: radiusKm });
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by this browser. Enter your city or postal code manually.');
      return;
    }

    setLocatingGps(true);
    setLocationError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lon: Number(pos.coords.longitude.toFixed(5)),
        };
        setActiveCoords(coords);
        setLocatingGps(false);
        executeDiscovery({ location: '', coords, radius: radiusKm });
      },
      (err) => {
        setLocatingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError(
            'Location permission was declined. Please enter a city, neighborhood, or postal code manually.'
          );
        } else {
          setLocationError('Unable to determine your current location. Enter a city or postal code manually.');
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  };

  const handleRadiusChange = (nextRadius) => {
    setRadiusKm(nextRadius);
    if (hasSearched && (activeCoords || locationInput.trim().length >= 2)) {
      executeDiscovery({ location: locationInput, coords: activeCoords, radius: nextRadius });
    }
  };

  const handleQuickChannel = (ngo, channel) => {
    onSelectRecipient?.(ngo, { channel });
    if (apiStatus === 'online' && activeBusiness?.business_id) {
      api
        .logNgoContact({
          business_id: activeBusiness.business_id,
          handover_id: activeHandoverId || null,
          ngo_id: ngo.id,
          ngo_name: ngo.name,
          ngo_source: ngo.source_label || ngo.source || '',
          contact_channel: channel,
          food_category: batchCategory,
          quantity_kg: Number(advisory?.estimated_recoverable_kg ?? scenario?.predicted_waste_kg ?? 0) || null,
          pickup_location: activeBusiness?.location || discoveryResult?.search_center?.display_name || '',
          consent_confirmed: false,
        })
        .catch(() => {});
    }
    const labelMap = {
      call: `Phone dialer opened for ${ngo.name} (${ngo.phone})`,
      website: `Opened official website for ${ngo.name}`,
      selected: `Selected ${ngo.name} as recipient organization`,
    };
    setContactConfirmation({
      ngoName: ngo.name,
      channel,
      summary: labelMap[channel] || `Connected with ${ngo.name}`,
    });
  };

  const openContactModal = (ngo, mode) => {
    setModalState({ open: true, ngo, mode });
  };

  const handleModalActionComplete = ({ ngo, channel }) => {
    onSelectRecipient?.(ngo, { channel });
    setContactConfirmation({
      ngoName: ngo.name,
      channel,
      summary:
        channel === 'pickup_request'
          ? `Pickup request prepared for ${ngo.name}`
          : channel === 'email'
            ? `Prefilled donation email opened for ${ngo.name}`
            : `Donation message copied for ${ngo.name}`,
    });
  };

  const filteredOrgs = useMemo(() => {
    const rawOrgs = discoveryResult?.organizations || [];
    const q = searchText.trim().toLowerCase();

    return rawOrgs.filter((org) => {
      if (q) {
        const hay = `${org.name} ${org.address || ''} ${org.city || ''} ${org.organization_type || ''} ${org.operator || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (categoryFilter !== 'All') {
        if (!Array.isArray(org.accepted_food_types) || !org.accepted_food_types.includes(categoryFilter)) {
          return false;
        }
      }
      if (directContactOnly && !org.phone && !org.email) {
        return false;
      }
      return true;
    });
  }, [discoveryResult, searchText, categoryFilter, directContactOnly]);

  const totalPages = Math.max(1, Math.ceil(filteredOrgs.length / NGO_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pagedOrgs = useMemo(
    () => filteredOrgs.slice((safePage - 1) * NGO_PAGE_SIZE, safePage * NGO_PAGE_SIZE),
    [filteredOrgs, safePage]
  );
  const pageItems = useMemo(() => buildPageNumbers(safePage, totalPages), [safePage, totalPages]);

  const goToPage = (nextPage) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setCurrentPage(clamped);
    resultsTopRef.current?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
  };

  const totalBeforeClientFilters = discoveryResult?.organizations?.length || 0;

  if (!isOpen) return null;

  return (
    <motion.section
      ref={sectionRef}
      id="ngo-discovery-panel"
      aria-label="NGO and food donation organization discovery"
      initial={prefersReduced ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
      transition={{ duration: 0.28, ease: EASE_EDITORIAL }}
      className="scroll-mt-24"
    >
      <SurfaceCard variant="elevated" className="p-6 sm:p-7">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-tech text-[11px] uppercase tracking-[0.12em] text-[#B4EE2B]">
                <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Actionable Redistribution · Local Directory</span>
              </span>
              {discoveryResult?.search_center && (
                <StatusPill status="limeOutline">
                  {filteredOrgs.length} {filteredOrgs.length === 1 ? 'organization' : 'organizations'} within{' '}
                  {discoveryResult.search_center.radius_km} km
                </StatusPill>
              )}
            </div>
            <h2 className="mt-1.5 font-editorial text-2xl text-[#F5F7F2] sm:text-[28px]">
              Find Nearby <em className="italic text-[#B4EE2B]">NGOs &amp; Food Banks</em>
            </h2>
            <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-[#A9B3A1]">
              Discover nearby food banks, soup kitchens, and food-rescue organizations to coordinate surplus food
              donations.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Collapse NGO discovery panel"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-[#A2AD9B] transition hover:border-white/25 hover:text-[#F5F7F2]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Privacy-first Location & Search Form */}
        <form onSubmit={handleManualSearchSubmit} className="mt-5 space-y-3">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <MapPin
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#B4EE2B]"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Enter city, neighborhood, or postal code"
                value={locationInput}
                onChange={(e) => {
                  setLocationInput(e.target.value);
                  setActiveCoords(null);
                  setLocationError('');
                }}
                placeholder="Enter city, neighborhood, or postal code (e.g. Bengaluru, Mumbai, London, New York)..."
                className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0D100B] pr-4 pl-10 text-sm text-[#F5F7F2] placeholder:text-[#858F7D] transition-colors hover:border-white/28 focus:border-[#B4EE2B] focus:outline-none focus:ring-2 focus:ring-[#B4EE2B]/20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={loading || locatingGps}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#B4EE2B] px-5 py-2 text-xs font-semibold text-[#070907] transition hover:bg-[#C8F75E] disabled:opacity-50"
              >
                {loading && !locatingGps ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Search Location</span>
              </button>

              <button
                type="button"
                onClick={handleUseCurrentLocation}
                disabled={loading || locatingGps}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-white/16 bg-white/[0.04] px-4 py-2 font-tech text-xs text-[#E4E9DF] transition hover:border-[#B4EE2B]/50 hover:text-[#B4EE2B] disabled:opacity-50"
              >
                {locatingGps ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B4EE2B]" aria-hidden="true" />
                ) : (
                  <LocateFixed className="h-3.5 w-3.5 text-[#B4EE2B]" aria-hidden="true" />
                )}
                <span>{locatingGps ? 'Locating...' : 'Use Current Location'}</span>
              </button>

              <div
                role="group"
                aria-label="Search radius"
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-white/12 bg-[#0D100B] p-1"
              >
                {RADIUS_OPTIONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={radiusKm === r}
                    onClick={() => handleRadiusChange(r)}
                    className={`rounded-full px-3 py-1.5 font-tech text-[11px] transition-colors ${
                      radiusKm === r
                        ? 'bg-[#B4EE2B] font-semibold text-[#070907]'
                        : 'text-[#A2AD9B] hover:text-[#F5F7F2]'
                    }`}
                  >
                    {r} km
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#A2AD9B]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#B4EE2B]" aria-hidden="true" />
              <span>
                Privacy notice: Only your search location is sent to directory APIs. Batch quantities are never shared
                until you review and confirm a message.
              </span>
            </span>

            {activeBusiness?.location && locationInput !== activeBusiness.location && (
              <button
                type="button"
                onClick={() => {
                  setLocationInput(activeBusiness.location);
                  setActiveCoords(null);
                  executeDiscovery({ location: activeBusiness.location, coords: null, radius: radiusKm });
                }}
                className="font-tech text-[11px] text-[#B4EE2B] hover:underline"
              >
                Use profile location ({activeBusiness.location})
              </button>
            )}
          </div>

          {locationError && (
            <div
              role="alert"
              className="rounded-xl border border-[#EAB308]/40 bg-[#EAB308]/10 px-3.5 py-2.5 text-xs text-[#F5C842]"
            >
              {locationError}
            </div>
          )}
        </form>

        {/* Secondary Search & Category Filters */}
        {hasSearched && !loading && !apiError && (
          <div ref={resultsTopRef} className="mt-5 scroll-mt-24 space-y-3 border-t border-white/[0.08] pt-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative max-w-sm flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8E9886]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label="Filter discovered NGOs by name or address"
                  value={searchText}
                  onChange={(e) => {
                    setSearchText(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Filter by NGO name or street..."
                  className="min-h-[36px] w-full rounded-full border border-white/14 bg-[#0D100B] pr-3 pl-9 text-xs text-[#F5F7F2] placeholder:text-[#858F7D] transition-colors hover:border-white/28 focus:border-[#B4EE2B] focus:outline-none focus:ring-2 focus:ring-[#B4EE2B]/20"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {batchCategory && categoryFilter !== batchCategory && (
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter(batchCategory);
                      setCurrentPage(1);
                    }}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[#B4EE2B]/40 bg-[#B4EE2B]/10 px-3 py-1 font-tech text-[11px] text-[#B4EE2B] transition hover:bg-[#B4EE2B]/20"
                  >
                    <Filter className="h-3 w-3" aria-hidden="true" />
                    <span>Match batch ({batchCategory})</span>
                  </button>
                )}

                <button
                  type="button"
                  aria-pressed={directContactOnly}
                  onClick={() => {
                    setDirectContactOnly((v) => !v);
                    setCurrentPage(1);
                  }}
                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-3 py-1 font-tech text-[11px] transition ${
                    directContactOnly
                      ? 'border-[#B4EE2B] bg-[#B4EE2B]/15 text-[#B4EE2B]'
                      : 'border-white/14 bg-white/[0.03] text-[#B2BCAA] hover:border-white/28'
                  }`}
                >
                  <Phone className="h-3 w-3" aria-hidden="true" />
                  <span>Has Phone / Email</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="font-tech text-[11px] uppercase tracking-wider text-[#8E9886]">Food Accepted:</span>
              <ChipGroup
                options={CATEGORY_FILTER_OPTIONS}
                value={categoryFilter}
                onChange={(val) => {
                  setCategoryFilter(val);
                  setCurrentPage(1);
                }}
                ariaLabel="Filter NGOs by accepted food category"
              />
            </div>
          </div>
        )}

        {/* Contact Confirmation Banner */}
        <AnimatePresence>
          {contactConfirmation && (
            <motion.div
              role="status"
              aria-live="polite"
              initial={prefersReduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
              className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B4EE2B]/40 bg-[#161D11] px-4 py-3 text-xs text-[#E4E9DF]"
            >
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#B4EE2B]" aria-hidden="true" />
                <div>
                  <span className="font-semibold text-[#B4EE2B]">{contactConfirmation.summary}</span>
                  <span className="ml-2 text-[#B2BCAA]">
                    · Recipient Organization updated in your readiness checklist.
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {onJumpToChecklist && (
                  <button
                    type="button"
                    onClick={onJumpToChecklist}
                    className="rounded-full border border-[#B4EE2B]/40 bg-[#B4EE2B]/12 px-3 py-1 font-tech text-[11px] text-[#B4EE2B] hover:bg-[#B4EE2B]/22"
                  >
                    Go to Checklist ↓
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setContactConfirmation(null)}
                  aria-label="Dismiss confirmation notice"
                  className="text-[#A2AD9B] hover:text-[#F5F7F2]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Results / Loading / Empty / Error States */}
        <div className="mt-5">
          {!hasSearched ? (
            <div className="verdant-sub-surface flex flex-col items-center justify-center gap-3 px-6 py-10 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#B4EE2B]/30 bg-[#B4EE2B]/10 text-[#B4EE2B]">
                <MapPin className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="max-w-lg space-y-1">
                <h3 className="text-sm font-semibold text-[#F5F7F2]">
                  Ready to locate verified food rescue partners
                </h3>
                <p className="text-[13px] leading-relaxed text-[#A2AD9B]">
                  Enter a city or postal code above, or click <strong>Use Current Location</strong> to discover food
                  banks, soup kitchens, and surplus-accepting NGOs sorted by proximity.
                </p>
              </div>
              {activeBusiness?.location && (
                <button
                  type="button"
                  onClick={() => {
                    setLocationInput(activeBusiness.location);
                    executeDiscovery({ location: activeBusiness.location, coords: null, radius: radiusKm });
                  }}
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-[#B4EE2B]/45 bg-[#B4EE2B]/12 px-4 py-1.5 font-tech text-xs text-[#B4EE2B] transition hover:bg-[#B4EE2B]/20"
                >
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Search Near {activeBusiness.location}</span>
                </button>
              )}
            </div>
          ) : loading ? (
            <LoadingState message="Querying verified food banks & NGO directories near your location..." />
          ) : apiError ? (
            <ErrorState
              title="Directory lookup failed"
              message={apiError}
              onRetry={() => executeDiscovery({ location: locationInput, coords: activeCoords, radius: radiusKm })}
              retryLabel="Retry Directory Search"
            />
          ) : filteredOrgs.length === 0 ? (
            <EmptyState
              title={
                totalBeforeClientFilters > 0
                  ? 'No organizations match your active filters'
                  : `No verified food donation NGOs found within ${radiusKm} km`
              }
              description={
                totalBeforeClientFilters > 0
                  ? `${totalBeforeClientFilters} nearby organizations were returned before filtering. Clear the food category or direct-contact filter to inspect all results.`
                  : 'No nearby food-donation NGOs were found in this search area. Try expanding your search radius or searching a nearby major city.'
              }
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {totalBeforeClientFilters > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchText('');
                        setCategoryFilter('All');
                        setDirectContactOnly(false);
                        setCurrentPage(1);
                      }}
                      className="rounded-full bg-[#B4EE2B] px-4 py-1.5 text-xs font-semibold text-[#070907] hover:bg-[#C8F75E]"
                    >
                      Clear Filters
                    </button>
                  )}
                  {radiusKm < 50 && (
                    <button
                      type="button"
                      onClick={() => handleRadiusChange(50)}
                      className="rounded-full border border-[#B4EE2B]/40 bg-[#B4EE2B]/12 px-4 py-1.5 font-tech text-xs text-[#B4EE2B] hover:bg-[#B4EE2B]/20"
                    >
                      Expand Search to 50 km
                    </button>
                  )}
                </div>
              }
            />
          ) : (
            <>
              {discoveryResult?.directory_degraded && (
                <div className="mb-4 rounded-xl border border-[#EAB308]/35 bg-[#17140A] px-3.5 py-2.5 text-xs text-[#F5C842]">
                  Some upstream public directories were temporarily busy; displaying available verified matches.
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {pagedOrgs.map((ngo) => {
                  const isSelected =
                    selectedRecipientOrg &&
                    selectedRecipientOrg.trim().toLowerCase() === ngo.name.trim().toLowerCase();

                  return (
                    <SurfaceCard
                      key={ngo.id}
                      interactive
                      variant={isSelected ? 'accent' : 'primary'}
                      className="flex flex-col justify-between p-5"
                    >
                      <div className="space-y-3.5">
                        {/* Card Header: Logo + Name + Type + Distance */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-start gap-3">
                            <NgoLogoAvatar name={ngo.name} logoUrl={ngo.logo_url} />
                            <div className="min-w-0">
                              <h3 className="text-[15px] leading-snug font-semibold text-[#F5F7F2]">{ngo.name}</h3>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                <StatusPill status="neutral">{ngo.organization_type}</StatusPill>
                                <StatusPill status="limeOutline">{ngo.source_label}</StatusPill>
                              </div>
                            </div>
                          </div>

                          {ngo.distance_km !== null && ngo.distance_km !== undefined && (
                            <span className="shrink-0 rounded-full border border-[#B4EE2B]/30 bg-[#B4EE2B]/10 px-2.5 py-1 font-tech text-[11px] font-medium tabular-nums text-[#B4EE2B]">
                              ~{ngo.distance_km} km
                            </span>
                          )}
                        </div>

                        {/* Location & Operator */}
                        <div className="flex items-start gap-2 text-[12.5px] leading-snug text-[#C7D0C0]">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B4EE2B]" aria-hidden="true" />
                          <span>{ngo.address || ngo.city || 'Verified coordinates in directory'}</span>
                        </div>

                        {/* Accepted Food Types */}
                        <div className="verdant-sub-surface p-3">
                          <div className="flex items-center justify-between gap-2 font-tech text-[10.5px] uppercase tracking-wider text-[#A2AD9B]">
                            <span>Food Accepted</span>
                            <span className={ngo.accepted_food_verified ? 'text-[#B4EE2B]' : 'text-[#8E9886]'}>
                              {ngo.accepted_food_verified ? 'Listed in directory' : 'Confirm on contact'}
                            </span>
                          </div>
                          {Array.isArray(ngo.accepted_food_types) && ngo.accepted_food_types.length > 0 ? (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {ngo.accepted_food_types.map((cat) => {
                                const matchesBatch = cat === batchCategory;
                                return (
                                  <span
                                    key={cat}
                                    className={`rounded-full border px-2.5 py-0.5 font-tech text-[11px] ${
                                      matchesBatch
                                        ? 'border-[#B4EE2B]/45 bg-[#B4EE2B]/14 text-[#B4EE2B]'
                                        : 'border-white/12 bg-white/[0.03] text-[#D5DCCF]'
                                    }`}
                                  >
                                    {cat}
                                  </span>
                                );
                              })}
                            </div>
                          ) : null}
                          {ngo.accepted_food_note && (
                            <p className="mt-2 text-[12px] leading-relaxed text-[#A2AD9B]">{ngo.accepted_food_note}</p>
                          )}
                        </div>

                        {/* Verified Contact Details & Operating Hours */}
                        <div className="space-y-1.5 text-[12px] text-[#B2BCAA]">
                          {ngo.phone && (
                            <div className="flex items-center gap-2 font-tech">
                              <Phone className="h-3.5 w-3.5 shrink-0 text-[#B4EE2B]" aria-hidden="true" />
                              <span className="text-[#F5F7F2]">{ngo.phone}</span>
                            </div>
                          )}
                          {ngo.email && (
                            <div className="flex items-center gap-2 font-tech">
                              <Mail className="h-3.5 w-3.5 shrink-0 text-[#B4EE2B]" aria-hidden="true" />
                              <span className="truncate text-[#F5F7F2]">{ngo.email}</span>
                            </div>
                          )}
                          {ngo.opening_hours ? (
                            <div className="flex items-start gap-2 font-tech">
                              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B4EE2B]" aria-hidden="true" />
                              <span className="text-[#D5DCCF]">{ngo.opening_hours}</span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 text-[#8E9886]">
                              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{ngo.availability_note || 'Operating hours not verified in directory'}</span>
                            </div>
                          )}
                          {Array.isArray(ngo.social_links) && ngo.social_links.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              {ngo.social_links.map((s) => (
                                <a
                                  key={s.url}
                                  href={s.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.03] px-2.5 py-0.5 font-tech text-[11px] text-[#C7D0C0] hover:border-[#B4EE2B]/45 hover:text-[#B4EE2B]"
                                >
                                  <span>{s.platform}</span>
                                  <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                                </a>
                              ))}
                            </div>
                          )}
                          {ngo.registry_url && (
                            <div className="pt-0.5">
                              <a
                                href={ngo.registry_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-tech text-[11px] text-[#8E9886] hover:text-[#B4EE2B]"
                              >
                                <span>{ngo.registry_label || 'Verify directory record'}</span>
                                <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                              </a>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Card Footer Actions */}
                      <div className="mt-4 space-y-2.5 border-t border-white/[0.08] pt-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {ngo.phone && (
                            <a
                              href={`tel:${ngo.phone.replace(/[^\d+]/g, '')}`}
                              onClick={() => handleQuickChannel(ngo, 'call')}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#B4EE2B] px-3.5 py-1.5 text-xs font-semibold text-[#070907] transition hover:bg-[#C8F75E]"
                            >
                              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Call Now</span>
                            </a>
                          )}

                          {ngo.email && (
                            <button
                              type="button"
                              onClick={() => openContactModal(ngo, 'email')}
                              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                                ngo.phone
                                  ? 'border border-[#B4EE2B]/45 bg-[#B4EE2B]/12 text-[#B4EE2B] hover:bg-[#B4EE2B]/22'
                                  : 'bg-[#B4EE2B] text-[#070907] hover:bg-[#C8F75E]'
                              }`}
                            >
                              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Email</span>
                            </button>
                          )}

                          {ngo.supports_pickup === true && (
                            <button
                              type="button"
                              onClick={() => openContactModal(ngo, 'pickup')}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#B4EE2B]/45 bg-[#B4EE2B]/15 px-3.5 py-1.5 font-tech text-xs font-medium text-[#B4EE2B] transition hover:bg-[#B4EE2B]/25"
                            >
                              <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Request Pickup</span>
                            </button>
                          )}

                          {ngo.website && (
                            <a
                              href={ngo.website}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => handleQuickChannel(ngo, 'website')}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-1.5 font-tech text-xs text-[#E4E9DF] transition hover:border-[#B4EE2B]/50 hover:text-[#B4EE2B]"
                            >
                              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Visit Website</span>
                            </a>
                          )}

                          {!ngo.email && (
                            <button
                              type="button"
                              onClick={() => openContactModal(ngo, 'message')}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-1.5 font-tech text-xs text-[#E4E9DF] transition hover:border-[#B4EE2B]/50 hover:text-[#B4EE2B]"
                            >
                              <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Prepare Message</span>
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-[#8E9886]">
                            {ngo.supports_pickup
                              ? 'Food pickup verified in directory'
                              : 'Drop-off / direct coordination'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleQuickChannel(ngo, 'selected')}
                            className={`inline-flex items-center gap-1 font-tech text-[11px] transition ${
                              isSelected ? 'text-[#B4EE2B]' : 'text-[#A9B3A1] hover:text-[#B4EE2B]'
                            }`}
                          >
                            {isSelected ? (
                              <>
                                <Check className="h-3 w-3" aria-hidden="true" />
                                <span>Selected in Checklist</span>
                              </>
                            ) : (
                              <span>Select as Recipient →</span>
                            )}
                          </button>
                        </div>
                      </div>
                    </SurfaceCard>
                  );
                })}
              </div>

              {totalPages > 1 && (
                <nav
                  aria-label="NGO directory pagination"
                  className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4 font-tech text-xs text-[#A2AD9B]"
                >
                  <span className="tabular-nums">
                    Showing {(safePage - 1) * NGO_PAGE_SIZE + 1}–
                    {Math.min(safePage * NGO_PAGE_SIZE, filteredOrgs.length)} of {filteredOrgs.length} organizations
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => goToPage(safePage - 1)}
                      disabled={safePage <= 1}
                      aria-label="Previous NGO page"
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-white/14 bg-white/[0.04] px-3 py-1 text-xs text-[#E4E9DF] transition hover:border-[#B4EE2B]/50 hover:text-[#B4EE2B] disabled:pointer-events-none disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Prev</span>
                    </button>

                    <div className="hidden items-center gap-1 sm:flex">
                      {pageItems.map((item) =>
                        typeof item === 'number' ? (
                          <button
                            key={item}
                            type="button"
                            onClick={() => goToPage(item)}
                            aria-label={`Page ${item}`}
                            aria-current={item === safePage ? 'page' : undefined}
                            className={`inline-flex h-[34px] min-w-[34px] items-center justify-center rounded-full border px-2 text-xs tabular-nums transition ${
                              item === safePage
                                ? 'border-[#B4EE2B] bg-[#B4EE2B] font-semibold text-[#070907]'
                                : 'border-white/12 bg-white/[0.03] text-[#C7D0C0] hover:border-[#B4EE2B]/45 hover:text-[#B4EE2B]'
                            }`}
                          >
                            {item}
                          </button>
                        ) : (
                          <span key={item} className="px-1 text-[#858F7D]" aria-hidden="true">
                            …
                          </span>
                        )
                      )}
                    </div>

                    <span className="px-1.5 tabular-nums text-[#D5DCCF] sm:hidden">
                      Page {safePage} / {totalPages}
                    </span>

                    <button
                      type="button"
                      onClick={() => goToPage(safePage + 1)}
                      disabled={safePage >= totalPages}
                      aria-label="Next NGO page"
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-white/14 bg-white/[0.04] px-3 py-1 text-xs text-[#E4E9DF] transition hover:border-[#B4EE2B]/50 hover:text-[#B4EE2B] disabled:pointer-events-none disabled:opacity-40"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </nav>
              )}
            </>
          )}
        </div>
      </SurfaceCard>

      <NgoContactModal
        open={modalState.open}
        ngo={modalState.ngo}
        mode={modalState.mode}
        scenario={scenario}
        advisory={advisory}
        activeBusiness={activeBusiness}
        responsiblePerson={responsiblePerson}
        searchLocationLabel={discoveryResult?.search_center?.display_name || locationInput}
        activeHandoverId={activeHandoverId}
        apiStatus={apiStatus}
        onClose={() => setModalState((prev) => ({ ...prev, open: false }))}
        onActionComplete={handleModalActionComplete}
      />
    </motion.section>
  );
}
