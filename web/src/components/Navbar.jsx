import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion, useScroll, useSpring } from 'motion/react';
import { Building2, Lock, LogOut, Menu, X } from 'lucide-react';
import { useAuthState, useStatusState } from '../context/AppContext';
import { prefetchRoute } from '../lib/routePrefetch';
import { EASE_EDITORIAL, SPRING_PILL } from '../lib/motion';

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
  const { apiStatus } = useStatusState();
  const { authStatus, user, activeBusiness, logout } = useAuthState();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const prefersReduced = useReducedMotion();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const isLanding = pathname === '/';
  const isUnauthenticated = authStatus === 'unauthenticated';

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
  }, [pathname]);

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
      ? 'sticky top-0 z-40 -mb-16 transform-gpu border-b border-white/[0.08] bg-[#080A07]/90 shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-md transition-[background-color,border-color,box-shadow] duration-300'
      : 'sticky top-0 z-40 -mb-16 transform-gpu border-b border-transparent bg-transparent transition-[background-color,border-color,box-shadow] duration-300'
    : 'sticky top-0 z-40 transform-gpu border-b border-white/[0.08] bg-[#080A07]/95 shadow-[0_8px_28px_rgba(0,0,0,0.35)] backdrop-blur-md transition-[background-color,border-color,box-shadow] duration-300';

  return (
    <header className={stickyHeaderClass}>
      <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between px-4 sm:px-8 lg:px-10">
        <Link to="/" className="group flex min-h-[40px] items-center gap-2.5 rounded-md px-1">
          <span className="flex h-6 w-6 items-center justify-center rounded-[6px] bg-[#F4F6F0] text-[#080A07] shadow-sm transition-[transform,background-color] duration-200 group-hover:scale-105 group-hover:bg-[#C6FA32]">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
              <path d="M12 19V10" strokeLinecap="round" />
              <path d="M12 13C12 8.8 15.2 6 19 6C19 10 16.2 13 12 13Z" strokeLinejoin="round" />
              <path d="M12 11C12 7.5 9 5 5.2 5C5.2 8.4 7.8 11 12 11Z" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="text-[15px] font-semibold tracking-[-0.015em] text-[#F5F7F1] transition-colors duration-200 group-hover:text-[#C6FA32]">
            Verdant
          </span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-4 lg:flex xl:gap-5"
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
                  return `nav-link-animated group inline-flex min-h-[36px] items-center gap-1.5 px-1 font-tech text-[12px] tracking-[-0.01em] transition-colors duration-150 ${
                    active ? 'text-[#F5F7F1]' : 'text-[#9CA590] hover:text-[#F5F7F1]'
                  }`;
                }}
              >
                {({ isActive }) => {
                  const active = !isGated && isActive;
                  return (
                    <>
                      {active && (
                        <motion.span
                          layoutId="nav-active-dot"
                          transition={prefersReduced ? { duration: 0 } : SPRING_PILL}
                          className="h-1.5 w-1.5 rounded-full bg-[#C6FA32]"
                          aria-hidden="true"
                        />
                      )}
                      <span>{item.label}</span>
                      {isGated && (
                        <Lock
                          className="h-3 w-3 text-[#848D78] transition-colors duration-150 group-hover:text-[#C6FA32]"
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

        <div className="hidden items-center gap-2 lg:flex">
          <span
            className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-[#11150C] px-2.5 py-1 font-tech text-[11px] text-[#B4BCA9] xl:inline-flex"
            title={
              apiStatus === 'online'
                ? 'Online & connected'
                : apiStatus === 'offline'
                  ? 'Viewing offline historical snapshot'
                  : 'Checking connection'
            }
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                apiStatus === 'online'
                  ? 'verdant-live-dot bg-[#C6FA32] text-[#C6FA32]'
                  : apiStatus === 'offline'
                    ? 'bg-[#E8B931]'
                    : 'animate-pulse bg-[#8C9580]'
              }`}
              aria-hidden="true"
            />
            <span>
              {apiStatus === 'online'
                ? 'Online'
                : apiStatus === 'offline'
                  ? 'Offline'
                  : 'Checking'}
            </span>
          </span>

          {authStatus === 'authenticated' && user ? (
            <div className="flex items-center gap-2">
              <Link
                to="/business"
                title="Manage Business Profiles & Team"
                className={`inline-flex max-w-[190px] items-center gap-1.5 rounded-full border px-3 py-1.5 font-tech text-[11.5px] transition-colors ${
                  pathname === '/business'
                    ? 'border-[#C6FA32] bg-[#C6FA32]/15 text-[#C6FA32]'
                    : 'border-white/14 bg-[#0B0E08] text-[#E4E9DC] hover:border-[#C6FA32]/45 hover:text-[#C6FA32]'
                }`}
              >
                <Building2 className="h-3.5 w-3.5 shrink-0 text-[#C6FA32]" aria-hidden="true" />
                <span className="truncate">{activeBusiness?.name || user.full_name}</span>
              </Link>
              <button
                type="button"
                onMouseEnter={() => { loadLogoutConfirmModal(); }}
                onFocus={() => { loadLogoutConfirmModal(); }}
                onClick={requestLogoutConfirmation}
                title={`Log out (${user.email})`}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1.5 font-tech text-[11.5px] text-[#D7DDD0] transition-colors hover:border-[#E86A50]/50 hover:text-[#F49A87]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Log out</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="inline-flex min-h-[36px] items-center rounded-full border border-white/14 bg-white/[0.03] px-4 py-1.5 text-[12px] font-medium text-[#E4E9DC] transition-colors duration-150 hover:border-white/30 hover:text-white"
              >
                Log in
              </Link>
              <Link
                to="/signup"
                className="verdant-cta-glow inline-flex min-h-[36px] items-center rounded-full bg-[#C6FA32] px-4 py-1.5 text-[12px] font-semibold text-[#080A07] hover:bg-[#D4FC65]"
              >
                Get started
              </Link>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-drawer"
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-[#11150C] text-[#E4E9DC] transition hover:border-[#C6FA32]/50 hover:text-[#C6FA32] lg:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      {!prefersReduced && (
        <motion.div
          style={{ scaleX: smoothProgress, opacity: scrolled ? 0.95 : 0 }}
          className="pointer-events-none absolute right-0 bottom-0 left-0 h-[2px] origin-left bg-gradient-to-r from-[#6E941C] via-[#C6FA32] to-[#D4FC65] transition-opacity duration-300 will-change-transform"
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
            className="absolute inset-x-0 top-full z-40 overflow-hidden border-t border-b border-white/12 bg-[#0B0D09] shadow-[0_24px_48px_rgba(0,0,0,0.75)] lg:hidden"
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
                        active ? 'bg-[#171D11] text-[#C6FA32]' : 'text-[#C8D0BE] hover:bg-white/5 hover:text-[#F4F6EF]'
                      }`;
                    }}
                  >
                    <span>{item.label}</span>
                    {isGated && (
                      <span className="inline-flex items-center gap-1 text-[10.5px] text-[#8C9580]">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        <span>Sign in</span>
                      </span>
                    )}
                  </NavLink>
                );
              })}
              {authStatus === 'authenticated' && user ? (
                <>
                  <NavLink
                    to="/business"
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex min-h-[44px] items-center justify-between rounded-lg px-3.5 py-2.5 font-tech text-[13px] transition ${
                        isActive ? 'bg-[#171D11] text-[#C6FA32]' : 'text-[#C8D0BE] hover:bg-white/5 hover:text-[#F4F6EF]'
                      }`
                    }
                  >
                    <span>Business: {activeBusiness?.name || 'Profiles'}</span>
                  </NavLink>
                  <div className="mt-2 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
                    <span className="truncate font-tech text-xs text-[#A3AC97]">{user.email}</span>
                    <button
                      type="button"
                      onClick={requestLogoutConfirmation}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#E86A50]/40 bg-[#E86A50]/12 px-4 py-2 font-tech text-xs text-[#F49A87]"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Log out</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="mt-2 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-medium text-[#E4E9DC] transition-colors hover:border-white/30"
                  >
                    Log in
                  </Link>
                  <Link
                    to="/signup"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-[#C6FA32] px-4 py-2 text-xs font-semibold text-[#080A07] transition-colors hover:bg-[#D4FC65]"
                  >
                    Get started
                  </Link>
                </div>
              )}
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
