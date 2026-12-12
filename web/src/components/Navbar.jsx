import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion, useScroll, useSpring } from 'motion/react';
import { Menu, X } from 'lucide-react';
import { useAppState } from '../context/AppContext';
import { EASE_EDITORIAL, SPRING_PILL } from '../lib/motion';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', end: true },
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/analysis', label: 'Analysis' },
  { to: '/predict', label: 'Predict' },
  { to: '/donations', label: 'Advisory' },
  { to: '/chat', label: 'Assistant' },
];

export function Navbar() {
  const { apiStatus } = useAppState();
  const { pathname } = useLocation();
  const prefersReduced = useReducedMotion();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const isLanding = pathname === '/';

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 280, damping: 32, restDelta: 0.001 });

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 18);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [pathname]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const stickyHeaderClass = isLanding
    ? scrolled
      ? 'sticky top-0 z-40 -mb-16 transform-gpu border-b border-white/[0.08] bg-[#080A07]/90 backdrop-blur-md transition-colors duration-300'
      : 'sticky top-0 z-40 -mb-16 transform-gpu border-b border-transparent bg-transparent transition-colors duration-300'
    : 'sticky top-0 z-40 transform-gpu border-b border-white/[0.08] bg-[#080A07]/95 backdrop-blur-md transition-colors duration-300';

  return (
    <header className={stickyHeaderClass}>
      <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between px-4 sm:px-8 lg:px-10">
        <Link to="/" className="group flex min-h-[40px] items-center gap-2.5 rounded-md px-1">
          <span className="flex h-6 w-6 items-center justify-center rounded-[6px] bg-[#F4F6F0] text-[#080A07] shadow-sm transition-colors duration-200 group-hover:bg-[#C6FA32]">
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

        <nav aria-label="Primary navigation" className="hidden items-center gap-6 md:flex">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `nav-link-animated inline-flex min-h-[36px] items-center gap-1.5 px-1 font-tech text-[12px] tracking-[-0.01em] transition-colors duration-150 ${
                  isActive ? 'text-[#F5F7F1]' : 'text-[#9CA590] hover:text-[#F5F7F1]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="nav-active-dot"
                      transition={prefersReduced ? { duration: 0 } : SPRING_PILL}
                      className="h-1.5 w-1.5 rounded-full bg-[#C6FA32]"
                      aria-hidden="true"
                    />
                  )}
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <span
            className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-[#11150C] px-2.5 py-1 font-tech text-[11px] text-[#B4BCA9] lg:inline-flex"
            title={apiStatus === 'online' ? 'Connected to FastAPI SVR backend' : 'Viewing historical dataset snapshot'}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                apiStatus === 'online' ? 'bg-[#C6FA32]' : apiStatus === 'offline' ? 'bg-[#E8B931]' : 'bg-[#8C9580]'
              }`}
              aria-hidden="true"
            />
            <span>{apiStatus === 'online' ? 'SVR Live' : apiStatus === 'offline' ? 'Snapshot' : 'Checking'}</span>
          </span>

          <div className="flex items-center rounded-full border border-white/[0.16] bg-[#0B0E08] p-[3px] transition-colors duration-200 hover:border-white/28">
            <Link
              to="/about"
              className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors duration-150 ${
                pathname === '/about'
                  ? 'bg-white/[0.12] text-[#C6FA32]'
                  : 'text-[#E4E9DC] hover:bg-white/[0.08] hover:text-white'
              }`}
            >
              About
            </Link>
            <Link
              to="/predict"
              className="rounded-full bg-[#F4F6EF] px-4 py-1.5 text-[12px] font-semibold text-[#080A07] transition-colors duration-150 hover:bg-[#C6FA32]"
            >
              Predict now
            </Link>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-drawer"
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-[#11150C] text-[#E4E9DC] transition hover:border-[#C6FA32]/50 hover:text-[#C6FA32] md:hidden"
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
            className="absolute inset-x-0 top-full z-40 overflow-hidden border-t border-b border-white/12 bg-[#0B0D09] shadow-[0_24px_48px_rgba(0,0,0,0.75)] md:hidden"
          >
            <div className="flex flex-col gap-1 px-4 py-4">
              {[...NAV_ITEMS, { to: '/about', label: 'About & Methodology' }].map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex min-h-[44px] items-center justify-between rounded-lg px-3.5 py-2.5 font-tech text-[13px] transition ${
                      isActive ? 'bg-[#171D11] text-[#C6FA32]' : 'text-[#C8D0BE] hover:bg-white/5 hover:text-[#F4F6EF]'
                    }`
                  }
                >
                  <span>{item.label}</span>
                </NavLink>
              ))}
              <div className="mt-2 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
                <span className="font-tech text-xs text-[#A3AC97]">
                  Status: {apiStatus === 'online' ? 'SVR Live' : 'Offline Snapshot'}
                </span>
                <Link
                  to="/predict"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex min-h-[40px] items-center rounded-full bg-[#C6FA32] px-4 py-2 text-xs font-semibold text-[#080A07]"
                >
                  Predict now
                </Link>
              </div>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
