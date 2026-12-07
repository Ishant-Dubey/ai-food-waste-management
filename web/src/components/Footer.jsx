import { Link } from 'react-router-dom';
import { ArrowUp, ArrowUpRight } from 'lucide-react';
import { useAppState } from '../context/AppContext';
import { HalftoneWordmarkFooter } from './ui/halftone-wordmark-footer';

const PLATFORM_LINKS = [
  { to: '/', label: 'Overview' },
  { to: '/dashboard', label: 'System Dashboard' },
  { to: '/analysis', label: 'Waste Analysis' },
  { to: '/predict', label: 'SVR Waste Predictor' },
  { to: '/donations', label: 'Donation Advisory' },
  { to: '/chat', label: 'RAG Assistant' },
];

const ARCHITECTURE_LINKS = [
  { to: '/about', label: 'Model & SDG 12.3' },
  { to: '/predict', label: 'Run Live Inference' },
  { to: '/donations', label: 'Cold-Chain Checklist' },
  { to: '/chat', label: 'Knowledge Copilot' },
];

export function Footer() {
  const { apiStatus, health, cursorRingEnabled, setCursorRingEnabled } = useAppState();

  const scrollToTop = () => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  };

  return (
    <footer className="relative overflow-hidden border-t border-white/[0.08] bg-[#060805]">
      <div className="relative mx-auto max-w-[1380px] px-5 pt-14 pb-4 sm:px-8 lg:px-10">
        <div className="grid grid-cols-1 gap-10 border-b border-white/[0.07] pb-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="flex flex-wrap items-center gap-3">
              <Link to="/" className="group flex items-center gap-2.5 rounded-md">
                <span className="flex h-6 w-6 items-center justify-center rounded-[6px] bg-[#F4F6F0] text-[#080A07] transition-colors duration-200 group-hover:bg-[#C6FA32]">
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                    <path d="M12 19V10" strokeLinecap="round" />
                    <path d="M12 13C12 8.8 15.2 6 19 6C19 10 16.2 13 12 13Z" strokeLinejoin="round" />
                    <path d="M12 11C12 7.5 9 5 5.2 5C5.2 8.4 7.8 11 12 11Z" strokeLinejoin="round" />
                  </svg>
                </span>
                <span className="text-[15px] font-semibold tracking-[-0.015em] text-[#F4F6EF] transition-colors group-hover:text-[#C6FA32]">
                  Verdant
                </span>
              </Link>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-0.5 font-tech text-[11px] text-[#D7DDD0]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    apiStatus === 'online' ? 'bg-[#C6FA32]' : 'bg-[#E8B931]'
                  }`}
                  aria-hidden="true"
                />
                {apiStatus === 'online' ? 'SVR API Online' : 'Offline Snapshot Mode'}
              </span>

              <span className="rounded-full border border-[#C6FA32]/28 bg-[#C6FA32]/[0.08] px-2.5 py-0.5 font-tech text-[11px] text-[#C6FA32]">
                UN SDG 12.3
              </span>
            </div>

            <p className="mt-4 max-w-md font-editorial text-2xl leading-snug text-[#ECEFE6]">
              Anticipate surplus, <em className="italic text-[#C6FA32]">protect cold chains,</em> redirect safe food.
            </p>
            <p className="mt-2.5 max-w-md font-tech text-[12px] leading-relaxed text-[#9CA590]">
              AI-Based Food Waste Reduction and Donation Advisory System built around an RBF Support Vector Regressor
              trained on {health.dataset_records?.toLocaleString('en-US') ?? '8,000'} inventory records.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-7">
            <div>
              <div className="font-tech text-[11px] uppercase tracking-[0.14em] text-[#8C9580]">Platform</div>
              <ul className="mt-4 space-y-2.5 font-tech text-[12.5px] text-[#A3AC97]">
                {PLATFORM_LINKS.map((item) => (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      className="nav-link-animated inline-block py-0.5 transition-colors hover:text-[#F4F6EF]"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <div className="font-tech text-[11px] uppercase tracking-[0.14em] text-[#8C9580]">Workflows</div>
              <ul className="mt-4 space-y-2.5 font-tech text-[12.5px] text-[#A3AC97]">
                {ARCHITECTURE_LINKS.map((item) => (
                  <li key={item.label}>
                    <Link
                      to={item.to}
                      className="group inline-flex items-center gap-1 py-0.5 transition-colors hover:text-[#C6FA32]"
                    >
                      <span>{item.label}</span>
                      <ArrowUpRight className="h-3 w-3 opacity-60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <div className="font-tech text-[11px] uppercase tracking-[0.14em] text-[#8C9580]">Model Telemetry</div>
              <div className="verdant-sub-surface mt-4 space-y-2.5 p-3.5 font-tech text-[12px]">
                <div className="flex items-center justify-between text-[#9CA590]">
                  <span>Kernel</span>
                  <span className="text-[#F4F6EF]">SVR RBF</span>
                </div>
                <div className="flex items-center justify-between text-[#9CA590]">
                  <span>Test R²</span>
                  <span className="tabular-nums text-[#C6FA32]">{health.test_r2?.toFixed(4) ?? '0.9531'}</span>
                </div>
                <div className="flex items-center justify-between text-[#9CA590]">
                  <span>Test MAE</span>
                  <span className="tabular-nums text-[#F4F6EF]">{health.test_mae_kg ?? 1.61} kg</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 pt-6 pb-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-tech text-[12px] text-[#8C9580]">
            Verdant · AI Food Waste Reduction &amp; Donation Advisory
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setCursorRingEnabled((v) => !v)}
              aria-pressed={cursorRingEnabled}
              className="hidden min-h-[36px] items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.03] px-3 py-1 font-tech text-[11px] text-[#9CA590] transition hover:border-white/25 hover:text-[#F4F6EF] md:inline-flex"
            >
              <span>Pointer halo: {cursorRingEnabled ? 'On' : 'Off'}</span>
            </button>
            <button
              type="button"
              onClick={scrollToTop}
              aria-label="Scroll back to top"
              className="inline-flex min-h-[36px] w-fit items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-1.5 font-tech text-[12px] text-[#D7DDD0] transition-colors duration-150 hover:border-[#C6FA32]/50 hover:text-[#C6FA32]"
            >
              Back to top <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mt-2">
          <HalftoneWordmarkFooter wordmark="VERDANT" />
        </div>
      </div>
    </footer>
  );
}
