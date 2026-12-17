import { Navigate, useLocation } from 'react-router-dom';
import { useAuthState } from '../context/AppContext';

/**
 * Guards authenticated operational routes (Dashboard, Predictor, Advisory, Business Settings).
 * Redirects unauthenticated visitors to /login with the originating path preserved.
 */
export function ProtectedRoute({ children }) {
  const { authStatus } = useAuthState();
  const location = useLocation();

  if (authStatus === 'checking') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 py-16 text-center"
      >
        <div className="relative flex h-12 w-12 items-center justify-center" aria-hidden="true">
          <span className="absolute inset-0 rounded-full border border-[#C6FA32]/20" />
          <span className="h-12 w-12 animate-spin rounded-full border-2 border-transparent border-t-[#C6FA32] motion-reduce:animate-none" />
          <span className="absolute h-2 w-2 rounded-full bg-[#C6FA32]" />
        </div>

        <p className="mt-5 font-editorial text-2xl font-normal text-[#F5F7F1]">
          Restoring your <em className="italic text-[#C6FA32]">workspace...</em>
        </p>
        <p className="mt-1.5 text-[13px] text-[#9CA590]">Checking your active business session.</p>

        <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#11150C] px-3 py-1 font-tech text-[10.5px] uppercase tracking-[0.12em] text-[#8C9580]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#C6FA32]" aria-hidden="true" />
          <span>Verifying Session</span>
        </div>
      </div>
    );
  }

  if (authStatus !== 'authenticated') {
    const redirectTarget = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?redirect=${encodeURIComponent(redirectTarget)}`} replace />;
  }

  return children;
}
