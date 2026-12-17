import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useStatusState } from '../../context/AppContext';
import { buildAuthPath } from './authConfig';

export function AuthHeader({ mode }) {
  const [searchParams] = useSearchParams();
  const { apiStatus } = useStatusState();

  const altTarget = mode === 'signup' ? buildAuthPath('/login', searchParams) : buildAuthPath('/signup', searchParams);
  const altLabel = mode === 'signup' ? 'Sign in' : 'Create account';

  return (
    <header className="relative z-20 mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between px-4 sm:px-6 lg:px-8">
      <div className="flex items-center gap-4">
        <Link to="/" className="group flex min-h-[40px] items-center gap-2.5 rounded-md pr-1">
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

        <span className="hidden h-3.5 w-px bg-white/12 sm:inline-block" aria-hidden="true" />

        <Link
          to="/"
          className="hidden items-center gap-1.5 font-tech text-[11.5px] text-[#8C9580] transition-colors hover:text-[#F4F6EF] sm:inline-flex"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Overview</span>
        </Link>
      </div>

      <div className="flex items-center gap-3">
        <span
          className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-[#11150C]/90 px-2.5 py-1 font-tech text-[11px] text-[#9CA590] sm:inline-flex"
          title={
            apiStatus === 'online'
              ? 'Service online'
              : apiStatus === 'offline'
                ? 'Service offline'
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
          <span>{apiStatus === 'online' ? 'Online' : apiStatus === 'offline' ? 'Offline' : 'Checking'}</span>
        </span>

        <Link
          to={altTarget}
          className="inline-flex min-h-[36px] items-center rounded-full border border-white/14 bg-[#11150C]/80 px-3.5 py-1.5 font-tech text-[11.5px] text-[#E4E9DC] transition-colors hover:border-[#C6FA32]/45 hover:text-[#C6FA32]"
        >
          {altLabel}
        </Link>
      </div>
    </header>
  );
}
