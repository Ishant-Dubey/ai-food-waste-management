import { useEffect, useRef } from 'react';
import { useAppState } from '../context/AppContext';

/**
 * Optional, non-intrusive botanical pointer ring.
 * Preserves the native OS cursor at all times (never sets `cursor: none`)
 * and remains disabled by default for maximum accessibility and precision.
 */
export function CustomCursor() {
  const { cursorRingEnabled } = useAppState();
  const ringPosRef = useRef(null);
  const ringVisualRef = useRef(null);

  useEffect(() => {
    if (!cursorRingEnabled) return;
    const mediaFine = window.matchMedia?.('(pointer: fine)');
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mediaFine?.matches || reducedMotion?.matches) return;

    let mouseX = -100;
    let mouseY = -100;
    let ringX = -100;
    let ringY = -100;
    let isVisible = false;
    let isInteractive = false;
    let rafId = 0;

    const isInteractiveTarget = (el) => {
      if (!el || !(el instanceof Element)) return false;
      return Boolean(el.closest('a, button, input, select, textarea, label, [role="button"], .cursor-card'));
    };

    const syncVisuals = () => {
      if (ringPosRef.current) {
        ringPosRef.current.style.opacity = isVisible ? '1' : '0';
      }
      if (ringVisualRef.current) {
        const ringScale = isInteractive ? 1.3 : 1;
        ringVisualRef.current.style.transform = `scale(${ringScale})`;
        ringVisualRef.current.style.borderColor = isInteractive
          ? 'rgba(198, 250, 50, 0.72)'
          : 'rgba(198, 250, 50, 0.34)';
      }
    };

    const onMove = (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      isVisible = true;
      isInteractive = isInteractiveTarget(e.target);
      if (ringX < -50 && ringY < -50) {
        ringX = mouseX;
        ringY = mouseY;
      }
      syncVisuals();
    };

    const onLeave = () => {
      isVisible = false;
      syncVisuals();
    };

    const animate = () => {
      if (!document.hidden && isVisible && ringPosRef.current) {
        ringX += (mouseX - ringX) * 0.22;
        ringY += (mouseY - ringY) * 0.22;
        ringPosRef.current.style.transform = `translate3d(${ringX}px, ${ringY}px, 0)`;
      }
      rafId = requestAnimationFrame(animate);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('blur', onLeave);
    document.addEventListener('mouseleave', onLeave);
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('blur', onLeave);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [cursorRingEnabled]);

  if (!cursorRingEnabled) return null;

  return (
    <div
      ref={ringPosRef}
      aria-hidden="true"
      style={{ opacity: 0, transform: 'translate3d(-100px, -100px, 0)' }}
      className="pointer-events-none fixed top-0 left-0 z-[9999] -mt-4 -ml-4 transition-opacity duration-150"
    >
      <div
        ref={ringVisualRef}
        className="h-8 w-8 rounded-full border border-[#C6FA32]/35 transition-[transform,border-color] duration-150 ease-out"
      />
    </div>
  );
}
