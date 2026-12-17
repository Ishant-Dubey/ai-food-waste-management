import { Loader2 } from 'lucide-react';

function GoogleColorMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function GoogleAuthButton({
  onClick,
  loading = false,
  loadingLabel = 'Redirecting to Google...',
  disabled = false,
  label = 'Continue with Google',
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="group inline-flex h-[50px] w-full items-center justify-center gap-2.5 rounded-[12px] border border-white/15 bg-[#11150C] px-5 text-[14px] font-medium text-[#F4F6EF] transition-all duration-150 hover:border-[#C6FA32]/45 hover:bg-[#171D10] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6FA32]/40 disabled:pointer-events-none disabled:opacity-55"
    >
      {loading ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin text-[#C6FA32]" aria-hidden="true" />
          <span>{loadingLabel}</span>
        </>
      ) : (
        <>
          <GoogleColorMark />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}

export function AuthMethodDivider({ label = 'Or continue with email' }) {
  return (
    <div className="relative flex items-center py-1" aria-hidden="true">
      <div className="flex-grow border-t border-white/[0.08]" />
      <span className="mx-3 shrink-0 font-tech text-[10px] uppercase tracking-[0.16em] text-[#848D78]">
        {label}
      </span>
      <div className="flex-grow border-t border-white/[0.08]" />
    </div>
  );
}
