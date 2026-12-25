import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Loader2, LogOut, X } from 'lucide-react';
import { EASE_EDITORIAL } from '../../lib/motion';

export function LogoutConfirmModal({
  open,
  user = null,
  activeBusiness = null,
  loading = false,
  onCancel,
  onConfirm,
}) {
  const prefersReduced = useReducedMotion();
  const cancelBtnRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    previousFocusRef.current = document.activeElement;
    cancelBtnRef.current?.focus();

    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [open, loading, onCancel]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16, ease: EASE_EDITORIAL }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !loading) onCancel();
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center overscroll-contain bg-black/75 p-4 backdrop-blur-sm"
        >
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            aria-describedby="logout-confirm-desc"
            initial={prefersReduced ? false : { opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: EASE_EDITORIAL }}
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-white/12 bg-[#12160f] p-6 shadow-[0_24px_64px_rgba(0,0,0,0.85)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E86F51]/35 bg-[#E86F51]/12 text-[#F39F8B]">
                  <LogOut className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div>
                  <span className="font-tech text-[10.5px] uppercase tracking-[0.14em] text-[#F39F8B]">
                    Confirm Sign Out
                  </span>
                  <h2 id="logout-confirm-title" className="mt-1 text-lg font-semibold tracking-tight text-[#F6F8F3]">
                    Log out of Verdant?
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={onCancel}
                disabled={loading}
                aria-label="Close confirmation dialog"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-[#A2AD9B] transition hover:border-white/25 hover:text-[#F5F7F2] disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p id="logout-confirm-desc" className="mt-3 text-[13px] leading-relaxed text-[#A2AD9B]">
              Your workspace records remain safely saved. You will need to sign back in to access protected business
              routes.
            </p>

            {(user?.email || activeBusiness?.name) && (
              <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#0C0F0A] px-3.5 py-2.5">
                {user?.email && (
                  <div className="truncate font-tech text-[11.5px] text-[#E4E9DF]">{user.email}</div>
                )}
                {activeBusiness?.name && (
                  <div className="mt-0.5 truncate font-tech text-[10.5px] text-[#8E9886]">
                    Workspace: {activeBusiness.name}
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                ref={cancelBtnRef}
                type="button"
                onClick={onCancel}
                disabled={loading}
                className="inline-flex min-h-[42px] items-center justify-center rounded-full border border-white/15 bg-white/[0.04] px-5 py-2 text-xs font-medium text-[#E4E9DF] transition-colors hover:border-white/30 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B4EE2B]/40 disabled:opacity-50"
              >
                Stay signed in
              </button>

              <button
                type="button"
                onClick={onConfirm}
                disabled={loading}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-[#E86F51]/50 bg-[#E86F51]/18 px-5 py-2 text-xs font-semibold text-[#F6BEB0] transition-colors hover:border-[#E86F51]/75 hover:bg-[#E86F51]/28 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E86F51]/50 disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Logging out...</span>
                  </>
                ) : (
                  <>
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Yes, log out</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
