import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion, useScroll, useSpring } from 'motion/react';
import { ArrowUpRight, Building2, ChevronDown, Lock, LogOut, Menu, X } from 'lucide-react';
import { useAuthState, useDataState, useStatusState } from '../context/AppContext';
import { getStoredSessionToken } from '../lib/api';
import { prefetchRoute } from '../lib/routePrefetch';
import { EASE_EDITORIAL, SPRING_PILL } from '../lib/motion';
import { DatasetScopeToggle } from './DatasetScopeToggle';

const loadLogoutConfirmModal = () => import('./auth/LogoutConfirmModal');
const LogoutConfirmModal = lazy(() =>
  loadLogoutConfirmModal().then((m) => ({ default: m.LogoutConfirmModal }))
);

const NAV_ITEMS = [
  { to: '/', label: 'Overview', end: true, requiresAuth: false },
  { to: '/dashboard', label: 'Dashboard', requiresAuth: true },
  { to: '/analysis', label: 'Analysis', requiresAuth: false },
  { to: '/predict', label: 'Predict', requiresAuth: true },
  { to: '/donations', label: 'Advisory', requiresAuth: true },
  { to: '/chat', label: 'Assistant', requiresAuth: false },
  { to: '/about', label: 'Methodology', requiresAuth: false },
];

export function Navbar() {
  const { loadingDashboard } = useStatusState();
  const { authStatus, user, businesses, activeBusiness, businessScopeFilter, logout } = useAuthState();
  const { dashboardData, dashboardDataScope, liveMetrics } = useDataState();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const prefersReduced = useReducedMotion();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [scopeMenuOpen, setScopeMenuOpen] = useState(false);
  const [scopeMenuError, setScopeMenuError] = useState('');
  const [mobileScopeError, setMobileScopeError] = useState('');
  const [hasStoredToken] = useState(() => Boolean(getStoredSessionToken()));
  const scopeMenuRef = useRef(null);
  const scopeTriggerRef = useRef(null);
  const isLanding = pathname === '/';
  const isCheckingAuth = authStatus === 'checking';
  const isUnauthenticated = authStatus === 'unauthenticated';
  const authMotion = prefersReduced
    ? { initial: false, animate: { opacity: 1 }, exit: { opacity: 1 }, transition: { duration: 0 } }
    : {
        initial: { opacity: 0, y: 2 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -2 },
        transition: { duration: 0.16, ease: EASE_EDITORIAL },
      };

  const isScopeSynced =
    !dashboardData?.business_scope?.data_scope ||
    dashboardData.business_scope.data_scope === dashboardDataScope;
  const datasetMeta = dashboardData?.dataset_meta;
  const liveTotal = Number(datasetMeta?.live_records ?? liveMetrics?.live_inventory_count ?? 0);
  const baselineTotal = Number(
    datasetMeta?.baseline_records ?? (dashboardDataScope === 'live' ? 0 : 8000)
  );
  const activeScopeSummary =
    loadingDashboard && !isScopeSynced
      ? 'Updating dataset...'
      : dashboardDataScope === 'live'
        ? `${liveTotal.toLocaleString('en-US')} live ${liveTotal === 1 ? 'log' : 'logs'}`
        : `${baselineTotal.toLocaleString('en-US')} baseline + ${liveTotal.toLocaleString('en-US')} live`;
  const activeBusinessLabel =
    businessScopeFilter === 'all'
      ? `All Businesses (${businesses.length})`
      : activeBusiness?.name || user?.full_name || 'Workspace';

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 280, damping: 32, restDelta: 0.001 });

  const scrolledRef = useRef(false);

  useEffect(() => {
    const onScroll = () => {
      const nextScrolled = window.scrollY > 18;
      if (nextScrolled === scrolledRef.current) return;
      scrolledRef.current = nextScrolled;
      setScrolled(nextScrolled);
    };
    scrolledRef.current = window.scrollY > 18;
    setScrolled(scrolledRef.current);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [pathname]);

  useEffect(() => {
    setMobileOpen(false);
    setLogoutDialogOpen(false);
    setScopeMenuOpen(false);
    setScopeMenuError('');
  }, [pathname]);

  useEffect(() => {
    if (!scopeMenuOpen) return;
    const handlePointerDown = (e) => {
      if (scopeMenuRef.current && !scopeMenuRef.current.contains(e.target)) {
        setScopeMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setScopeMenuOpen(false);
        scopeTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [scopeMenuOpen]);

  const requestLogoutConfirmation = () => {
    setMobileOpen(false);
    setLogoutDialogOpen(true);
  };

  const handleConfirmLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      setLogoutDialogOpen(false);
      navigate('/login');
    } finally {
      setLoggingOut(false);
    }
  };

  const stickyHeaderClass = isLanding
    ? scrolled
      ? 'sticky top-0 z-40 -mb-16 transform-gpu bg-[#070907]/92 shadow-[0_8px_32px_rgba(0,0,0,0.45),inset_0_-1px_0_rgba(255,255,255,0.08)] backdrop-blur-md transition-[background-color,box-shadow] duration-300'
      : 'sticky top-0 z-40 -mb-16 transform-gpu bg-transparent transition-[background-color,box-shadow] duration-300'
    : 'sticky top-0 z-40 transform-gpu bg-[#070907]/95 shadow-[0_8px_28px_rgba(0,0,0,0.35),inset_0_-1px_0_rgba(255,255,255,0.08)] backdrop-blur-md transition-[background-color,box-shadow] duration-300';

  return (
    <header className={stickyHeaderClass}>
      <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-4 px-4 sm:px-8 lg:px-10 xl:grid xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <Link to="/" className="group -ml-1 inline-flex h-9 shrink-0 items-center gap-2.5 justify-self-start rounded-md px-1 whitespace-nowrap">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-[#F5F7F2] text-[#070907] shadow-sm transition-[transform,background-color] duration-200 group-hover:scale-105 group-hover:bg-[#B4EE2B]">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
              <path d="M12 19V10" strokeLinecap="round" />
              <path d="M12 13C12 8.8 15.2 6 19 6C19 10 16.2 13 12 13Z" strokeLinejoin="round" />
              <path d="M12 11C12 7.5 9 5 5.2 5C5.2 8.4 7.8 11 12 11Z" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="text-[15px] leading-none font-semibold tracking-[-0.015em] text-[#F6F8F3] transition-colors duration-200 group-hover:text-[#B4EE2B]">
            Verdant
          </span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center justify-self-center gap-3.5 lg:flex xl:gap-5"
        >
          {NAV_ITEMS.map((item) => {
            const isGated = item.requiresAuth && isUnauthenticated;
            const targetTo = isGated ? `/login?redirect=${encodeURIComponent(item.to)}` : item.to;

            return (
              <NavLink
                key={item.to}
                to={targetTo}
                end={item.end}
                onPointerEnter={() => prefetchRoute(targetTo)}
                onFocus={() => prefetchRoute(targetTo)}
                onTouchStart={() => prefetchRoute(targetTo)}
                title={isGated ? `Sign in required to open ${item.label}` : undefined}
                aria-label={isGated ? `${item.label} (sign in required)` : undefined}
                className={({ isActive }) => {
                  const active = !isGated && isActive;
                  return `nav-link-animated group relative inline-flex h-9 shrink-0 items-center gap-1 px-1 font-tech text-[12px] leading-none tracking-[-0.01em] whitespace-nowrap transition-colors duration-150 ${
                    active ? 'text-[#F6F8F3]' : 'text-[#A2AD9B] hover:text-[#F6F8F3]'
                  }`;
                }}
              >
                {({ isActive }) => {
                  const active = !isGated && isActive;
                  return (
                    <>
                      <span>{item.label}</span>
                      <AnimatePresence initial={false}>
                        {isGated && (
                          <motion.span
                            key="lock"
                            initial={prefersReduced ? false : { opacity: 0, scale: 0.85 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={prefersReduced ? undefined : { opacity: 0, scale: 0.85 }}
                            transition={{ duration: 0.15, ease: EASE_EDITORIAL }}
                            className="inline-flex shrink-0 items-center"
                          >
                            <Lock
                              className="h-3 w-3 shrink-0 text-[#858F7D] transition-colors duration-150 group-hover:text-[#B4EE2B]"
                              aria-hidden="true"
                            />
                          </motion.span>
                        )}
                      </AnimatePresence>
                      {active && (
                        <motion.span
                          layoutId="nav-active-dot"
                          transition={prefersReduced ? { duration: 0 } : SPRING_PILL}
                          className="pointer-events-none absolute bottom-[2px] left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-[#B4EE2B]"
                          aria-hidden="true"
                        />
                      )}
                    </>
                  );
                }}
              </NavLink>
            );
          })}
        </nav>

        <div className="hidden min-w-0 items-center justify-self-end gap-2 lg:flex">
          <AnimatePresence mode="wait" initial={false}>
            {isCheckingAuth ? (
              <motion.div
                key="auth-checking"
                role="status"
                aria-label="Checking session"
                {...authMotion}
                className="flex shrink-0 items-center gap-2"
              >
                {hasStoredToken ? (
                  <>
                    <span
                      aria-hidden="true"
                      className="h-9 w-[140px] animate-pulse rounded-full border border-white/[0.08] bg-white/[0.05] motion-reduce:animate-none xl:w-[168px]"
                    />
                    <span
                      aria-hidden="true"
                      className="h-9 w-[86px] animate-pulse rounded-full border border-white/[0.08] bg-white/[0.04] motion-reduce:animate-none"
                    />
                  </>
                ) : (
                  <>
                    <span
                      aria-hidden="true"
                      className="h-9 w-[72px] animate-pulse rounded-full border border-white/[0.08] bg-white/[0.04] motion-reduce:animate-none"
                    />
                    <span
                      aria-hidden="true"
                      className="h-9 w-[104px] animate-pulse rounded-full border border-[#B4EE2B]/20 bg-[#B4EE2B]/[0.08] motion-reduce:animate-none"
                    />
                  </>
                )}
              </motion.div>
            ) : authStatus === 'authenticated' && user ? (
              <motion.div
                key="auth-in"
                {...authMotion}
                className="flex min-w-0 items-center gap-2"
              >
              <div ref={scopeMenuRef} className="relative min-w-0">
                <button
                  ref={scopeTriggerRef}
                  type="button"
                  aria-expanded={scopeMenuOpen}
                  aria-haspopup="dialog"
                  aria-controls="workspace-scope-popover"
                  onClick={() => setScopeMenuOpen((prev) => !prev)}
                  title={`Dataset scope: ${dashboardDataScope === 'live' ? 'My Business Only' : 'With 2025 Baseline'} — click to switch`}
                  className={`inline-flex h-9 max-w-[160px] min-w-0 items-center gap-1.5 rounded-full border px-3 font-tech text-[11.5px] leading-none transition-colors xl:max-w-[185px] 2xl:max-w-[235px] ${
                    scopeMenuOpen || pathname === '/business'
                      ? 'border-[#B4EE2B] bg-[#B4EE2B]/15 text-[#B4EE2B]'
                      : 'border-white/14 bg-[#0C0F0A] text-[#E4E9DF] hover:border-[#B4EE2B]/45 hover:text-[#B4EE2B]'
                  }`}
                >
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-[#B4EE2B]" aria-hidden="true" />
                  <span className="truncate py-0.5 leading-[1.2]">{activeBusinessLabel}</span>
                  {dashboardDataScope === 'live' && (
                    <span className="inline-flex h-[18px] shrink-0 items-center justify-center rounded-full bg-[#B4EE2B]/18 px-1.5 text-[9px] leading-none font-semibold uppercase tracking-[0.06em] text-[#B4EE2B]">
                      Live
                    </span>
                  )}
                  <ChevronDown
                    className={`h-3 w-3 shrink-0 text-[#A2AD9B] transition-transform duration-150 ${
                      scopeMenuOpen ? 'rotate-180 text-[#B4EE2B]' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <AnimatePresence>
                  {scopeMenuOpen && (
                    <motion.div
                      id="workspace-scope-popover"
                      role="dialog"
                      aria-label="Workspace and dataset scope"
                      initial={prefersReduced ? false : { opacity: 0, y: -4, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={prefersReduced ? undefined : { opacity: 0, y: -4, scale: 0.98 }}
                      transition={{ duration: 0.14, ease: EASE_EDITORIAL }}
                      className="absolute top-full right-0 z-50 mt-2 w-[310px] rounded-2xl border border-white/12 bg-[#0B0E09]/98 p-3.5 shadow-[0_22px_50px_rgba(0,0,0,0.72)] backdrop-blur-md"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="shrink-0 font-tech text-[10.5px] uppercase tracking-[0.12em] whitespace-nowrap text-[#B4EE2B]">
                          Dataset Scope
                        </span>
                        <span className="truncate text-right font-tech text-[10.5px] tabular-nums text-[#A2AD9B]">
                          {activeScopeSummary}
                        </span>
                      </div>

                      <DatasetScopeToggle
                        ariaLabel="Global dataset scope toggle"
                        fullWidth
                        onError={setScopeMenuError}
                      />

                      {scopeMenuError && (
                        <p role="alert" className="mt-2 font-tech text-[11px] text-[#F39F8B]">
                          {scopeMenuError}
                        </p>
                      )}

                      <div className="mt-3 border-t border-white/[0.08] pt-3">
                        <div className="mb-2 flex items-center justify-between gap-2 px-1">
                          <span className="truncate text-xs font-medium text-[#F5F7F2]">
                            {activeBusinessLabel}
                          </span>
                          {businessScopeFilter !== 'all' && activeBusiness?.business_type && (
                            <span className="shrink-0 font-tech text-[10.5px] text-[#A2AD9B]">
                              {activeBusiness.business_type}
                            </span>
                          )}
                        </div>
                        <Link
                          to="/business"
                          onClick={() => setScopeMenuOpen(false)}
                          className="flex min-h-[36px] items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 font-tech text-[11.5px] text-[#D5DCCF] transition-colors hover:border-[#B4EE2B]/45 hover:text-[#B4EE2B]"
                        >
                          <span>Manage Business &amp; Team</span>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </Link>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <button
                type="button"
                onMouseEnter={() => { loadLogoutConfirmModal(); }}
                onFocus={() => { loadLogoutConfirmModal(); }}
                onClick={requestLogoutConfirmation}
                title={`Log out (${user.email})`}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3 font-tech text-[11.5px] leading-none whitespace-nowrap text-[#D5DCCF] transition-colors hover:border-[#E86F51]/50 hover:text-[#F39F8B]"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Log out</span>
              </button>
              </motion.div>
            ) : (
              <motion.div
                key="auth-out"
                {...authMotion}
                className="flex shrink-0 items-center gap-2"
              >
                <Link
                  to="/login"
                  className="inline-flex h-9 shrink-0 items-center rounded-full border border-white/14 bg-white/[0.03] px-4 text-[12px] leading-none font-medium whitespace-nowrap text-[#E4E9DF] transition-colors duration-150 hover:border-white/30 hover:text-white"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="verdant-cta-glow inline-flex h-9 shrink-0 items-center rounded-full bg-[#B4EE2B] px-4 text-[12px] leading-none font-semibold whitespace-nowrap text-[#070907] hover:bg-[#C8F75E]"
                >
                  Get started
                </Link>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-drawer"
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-[#12160f] text-[#E4E9DF] transition hover:border-[#B4EE2B]/50 hover:text-[#B4EE2B] lg:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      {!prefersReduced && (
        <motion.div
          style={{ scaleX: smoothProgress, opacity: scrolled ? 0.95 : 0 }}
          className="pointer-events-none absolute right-0 bottom-0 left-0 h-[2px] origin-left bg-gradient-to-r from-[#5f8716] via-[#B4EE2B] to-[#C8F75E] transition-opacity duration-300 will-change-transform"
          aria-hidden="true"
        />
      )}

      <AnimatePresence>
        {mobileOpen && (
          <motion.nav
            id="mobile-nav-drawer"
            aria-label="Mobile navigation"
            initial={prefersReduced ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: EASE_EDITORIAL }}
            className="absolute inset-x-0 top-full z-40 overflow-hidden border-t border-b border-white/12 bg-[#0B0E09] shadow-[0_24px_48px_rgba(0,0,0,0.75)] lg:hidden"
          >
            <div className="flex flex-col gap-1 px-4 py-4">
              {NAV_ITEMS.map((item) => {
                const isGated = item.requiresAuth && isUnauthenticated;
                const targetTo = isGated ? `/login?redirect=${encodeURIComponent(item.to)}` : item.to;

                return (
                  <NavLink
                    key={item.to}
                    to={targetTo}
                    end={item.end}
                    onPointerEnter={() => prefetchRoute(targetTo)}
                    onFocus={() => prefetchRoute(targetTo)}
                    onTouchStart={() => prefetchRoute(targetTo)}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) => {
                      const active = !isGated && isActive;
                      return `flex min-h-[44px] items-center justify-between rounded-lg px-3.5 py-2.5 font-tech text-[13px] transition ${
                        active ? 'bg-[#1A2314] text-[#B4EE2B]' : 'text-[#C7D0C0] hover:bg-white/5 hover:text-[#F5F7F2]'
                      }`;
                    }}
                  >
                    <span>{item.label}</span>
                    {isGated && (
                      <span className="inline-flex items-center gap-1 text-[10.5px] text-[#8E9886]">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        <span>Sign in</span>
                      </span>
                    )}
                  </NavLink>
                );
              })}
              <AnimatePresence mode="wait" initial={false}>
                {isCheckingAuth ? (
                  <motion.div
                    key="mobile-auth-checking"
                    role="status"
                    aria-label="Checking session"
                    {...authMotion}
                    className="mt-2 flex items-center gap-3 border-t border-white/10 pt-3"
                  >
                    <span
                      aria-hidden="true"
                      className="h-11 flex-1 animate-pulse rounded-full border border-white/[0.08] bg-white/[0.04] motion-reduce:animate-none"
                    />
                    <span
                      aria-hidden="true"
                      className="h-11 flex-1 animate-pulse rounded-full border border-[#B4EE2B]/20 bg-[#B4EE2B]/[0.07] motion-reduce:animate-none"
                    />
                  </motion.div>
                ) : authStatus === 'authenticated' && user ? (
                  <motion.div key="mobile-auth-in" {...authMotion}>
                    <NavLink
                      to="/business"
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        `flex min-h-[44px] items-center justify-between rounded-lg px-3.5 py-2.5 font-tech text-[13px] transition ${
                          isActive ? 'bg-[#1A2314] text-[#B4EE2B]' : 'text-[#C7D0C0] hover:bg-white/5 hover:text-[#F5F7F2]'
                        }`
                      }
                    >
                      <span className="truncate">Business: {activeBusiness?.name || 'Profiles'}</span>
                    </NavLink>
                    <div className="mt-2 border-t border-white/10 pt-3">
                      <div className="mb-2 px-1 font-tech text-[10.5px] uppercase tracking-[0.1em] text-[#A2AD9B]">
                        Data Scope
                      </div>
                      <DatasetScopeToggle
                        ariaLabel="Mobile dataset scope toggle"
                        fullWidth
                        onError={setMobileScopeError}
                      />
                      {mobileScopeError && (
                        <p role="alert" className="mt-1.5 px-1 font-tech text-[11px] text-[#F39F8B]">
                          {mobileScopeError}
                        </p>
                      )}
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
                      <span className="truncate font-tech text-xs text-[#A9B3A1]">{user.email}</span>
                      <button
                        type="button"
                        onClick={requestLogoutConfirmation}
                        className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-[#E86F51]/40 bg-[#E86F51]/12 px-4 py-2 font-tech text-xs whitespace-nowrap text-[#F39F8B]"
                      >
                        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Log out</span>
                      </button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="mobile-auth-out"
                    {...authMotion}
                    className="mt-2 flex items-center justify-between gap-3 border-t border-white/10 pt-3"
                  >
                    <Link
                      to="/login"
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-medium text-[#E4E9DF] transition-colors hover:border-white/30"
                    >
                      Log in
                    </Link>
                    <Link
                      to="/signup"
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-[#B4EE2B] px-4 py-2 text-xs font-semibold text-[#070907] transition-colors hover:bg-[#C8F75E]"
                    >
                      Get started
                    </Link>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
      {logoutDialogOpen && (
        <Suspense fallback={null}>
          <LogoutConfirmModal
            open={logoutDialogOpen}
            user={user}
            activeBusiness={activeBusiness}
            loading={loggingOut}
            onCancel={() => {
              if (!loggingOut) setLogoutDialogOpen(false);
            }}
            onConfirm={handleConfirmLogout}
          />
        </Suspense>
      )}
    </header>
  );
}
