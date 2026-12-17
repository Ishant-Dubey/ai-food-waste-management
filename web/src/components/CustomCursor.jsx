import { useEffect, useRef, useState } from 'react';

const TEXT_INPUT_SELECTOR =
  'input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]), textarea';
const INTERACTIVE_SELECTOR =
  'a, button, select, summary, label, [role="button"], [role="radio"], [role="tab"], input[type="range"], input[type="checkbox"], input[type="radio"], .cursor-card';

/**
 * Default Verdant precision cursor + botanical orbital halo for fine-pointer devices.
 * Morphs cleanly across resting, interactive, text-input, and click states with
 * GPU-only transforms and zero React re-renders during pointer movement.
 */
export function CustomCursor() {
  const [enabled, setEnabled] = useState(() => {
    if (typeof window === 'undefined') return false;
    const mediaFine = window.matchMedia?.('(pointer: fine)');
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    return Boolean(mediaFine?.matches) && !reducedMotion?.matches;
  });

  const corePosRef = useRef(null);
  const coreVisualRef = useRef(null);
  const ringPosRef = useRef(null);
  const ringVisualRef = useRef(null);
  const pulsePosRef = useRef(null);
  const pulseVisualRef = useRef(null);

  useEffect(() => {
    const mediaFine = window.matchMedia?.('(pointer: fine)');
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const syncAvailability = () => {
      setEnabled(Boolean(mediaFine?.matches) && !reducedMotion?.matches);
    };
    syncAvailability();
    mediaFine?.addEventListener?.('change', syncAvailability);
    reducedMotion?.addEventListener?.('change', syncAvailability);
    return () => {
      mediaFine?.removeEventListener?.('change', syncAvailability);
      reducedMotion?.removeEventListener?.('change', syncAvailability);
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      document.documentElement.classList.remove('verdant-custom-cursor');
      return;
    }

    document.documentElement.classList.add('verdant-custom-cursor');

    let mouseX = -100;
    let mouseY = -100;
    let ringX = -100;
    let ringY = -100;
    let isVisible = false;
    let mode = 'default'; // 'default' | 'interactive' | 'text'
    let isPressed = false;
    let prevVisible = false;
    let prevMode = 'default';
    let prevPressed = false;
    let lastTarget = null;
    let rafId = 0;
    let isRunning = false;
    let prevTime = performance.now();

    const detectMode = (target) => {
      if (!(target instanceof Element)) return 'default';
      if (target.closest(TEXT_INPUT_SELECTOR)) return 'text';
      if (target.closest(INTERACTIVE_SELECTOR)) return 'interactive';
      return 'default';
    };

    const syncVisuals = () => {
      if (isVisible !== prevVisible) {
        const opacity = isVisible ? '1' : '0';
        if (ringPosRef.current) ringPosRef.current.style.opacity = opacity;
        if (corePosRef.current) corePosRef.current.style.opacity = opacity;
        prevVisible = isVisible;
      }

      if (mode !== prevMode || isPressed !== prevPressed) {
        if (ringVisualRef.current) {
          if (mode === 'text') {
            ringVisualRef.current.style.transform = `scale(${isPressed ? 0.68 : 0.78}) rotate(0deg)`;
            ringVisualRef.current.style.opacity = '0.45';
            ringVisualRef.current.style.borderColor = 'rgba(198, 250, 50, 0.4)';
            ringVisualRef.current.style.backgroundColor = 'transparent';
          } else if (mode === 'interactive') {
            ringVisualRef.current.style.transform = `scale(${isPressed ? 0.92 : 1.38}) rotate(45deg)`;
            ringVisualRef.current.style.opacity = '1';
            ringVisualRef.current.style.borderColor = 'rgba(198, 250, 50, 0.85)';
            ringVisualRef.current.style.backgroundColor = 'rgba(198, 250, 50, 0.08)';
          } else {
            ringVisualRef.current.style.transform = `scale(${isPressed ? 0.82 : 1}) rotate(0deg)`;
            ringVisualRef.current.style.opacity = '0.9';
            ringVisualRef.current.style.borderColor = 'rgba(198, 250, 50, 0.45)';
            ringVisualRef.current.style.backgroundColor = 'rgba(198, 250, 50, 0.02)';
          }
        }

        if (coreVisualRef.current) {
          const core = coreVisualRef.current;
          if (mode === 'text') {
            core.style.width = '2.5px';
            core.style.height = '18px';
            core.style.marginLeft = '-1.25px';
            core.style.marginTop = '-9px';
            core.style.borderRadius = '9999px';
            core.style.backgroundColor = '#C6FA32';
            core.style.transform = `scale(${isPressed ? 0.88 : 1})`;
          } else if (mode === 'interactive') {
            core.style.width = '7px';
            core.style.height = '7px';
            core.style.marginLeft = '-3.5px';
            core.style.marginTop = '-3.5px';
            core.style.borderRadius = '9999px';
            core.style.backgroundColor = '#C6FA32';
            core.style.transform = `scale(${isPressed ? 0.72 : 1.05})`;
          } else {
            core.style.width = '6px';
            core.style.height = '6px';
            core.style.marginLeft = '-3px';
            core.style.marginTop = '-3px';
            core.style.borderRadius = '9999px';
            core.style.backgroundColor = '#F4F6EF';
            core.style.transform = `scale(${isPressed ? 0.75 : 1})`;
          }
        }

        prevMode = mode;
        prevPressed = isPressed;
      }
    };

    const animate = (now) => {
      if (document.hidden || !isVisible) {
        isRunning = false;
        rafId = 0;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) * 0.001));
      prevTime = now;
      const factor = 1 - Math.exp(-20 * dt);

      ringX += (mouseX - ringX) * factor;
      ringY += (mouseY - ringY) * factor;

      if (ringPosRef.current) {
        ringPosRef.current.style.transform = `translate3d(${ringX.toFixed(2)}px, ${ringY.toFixed(2)}px, 0)`;
      }

      if (Math.abs(mouseX - ringX) > 0.15 || Math.abs(mouseY - ringY) > 0.15) {
        rafId = requestAnimationFrame(animate);
      } else {
        ringX = mouseX;
        ringY = mouseY;
        if (ringPosRef.current) {
          ringPosRef.current.style.transform = `translate3d(${ringX.toFixed(2)}px, ${ringY.toFixed(2)}px, 0)`;
        }
        isRunning = false;
        rafId = 0;
      }
    };

    const wakeLoop = () => {
      if (isRunning || document.hidden || !isVisible) return;
      isRunning = true;
      prevTime = performance.now();
      rafId = requestAnimationFrame(animate);
    };

    const onMove = (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      if (!isVisible) {
        ringX = mouseX;
        ringY = mouseY;
        if (ringPosRef.current) {
          ringPosRef.current.style.transform = `translate3d(${ringX}px, ${ringY}px, 0)`;
        }
      }
      if (corePosRef.current) {
        corePosRef.current.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0)`;
      }
      isVisible = true;
      if (e.target !== lastTarget) {
        lastTarget = e.target;
        mode = detectMode(e.target);
      }
      syncVisuals();
      wakeLoop();
    };

    const onDown = (e) => {
      isPressed = true;
      if (e.target !== lastTarget) {
        lastTarget = e.target;
        mode = detectMode(e.target);
      }
      syncVisuals();

      if (pulsePosRef.current && pulseVisualRef.current && typeof pulseVisualRef.current.animate === 'function') {
        pulsePosRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
        pulseVisualRef.current.getAnimations().forEach((a) => a.cancel());
        pulseVisualRef.current.animate(
          [
            { transform: 'scale(0.35)', opacity: 0.65 },
            { transform: 'scale(1.45)', opacity: 0 },
          ],
          { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
        );
      }
    };

    const onUp = () => {
      isPressed = false;
      syncVisuals();
    };

    const onLeave = () => {
      isVisible = false;
      isPressed = false;
      lastTarget = null;
      syncVisuals();
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('blur', onLeave);
    document.addEventListener('mouseleave', onLeave);

    return () => {
      document.documentElement.classList.remove('verdant-custom-cursor');
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('blur', onLeave);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <>
      {/* Click ripple pulse */}
      <div
        ref={pulsePosRef}
        aria-hidden="true"
        style={{ transform: 'translate3d(-100px, -100px, 0)', willChange: 'transform' }}
        className="pointer-events-none fixed top-0 left-0 z-[9997] -mt-5 -ml-5"
      >
        <div
          ref={pulseVisualRef}
          style={{ opacity: 0 }}
          className="h-10 w-10 rounded-full border border-[#C6FA32]/75"
        />
      </div>

      {/* Trailing botanical orbital halo */}
      <div
        ref={ringPosRef}
        aria-hidden="true"
        style={{ opacity: 0, transform: 'translate3d(-100px, -100px, 0)', willChange: 'transform, opacity' }}
        className="pointer-events-none fixed top-0 left-0 z-[9998] -mt-[17px] -ml-[17px] transition-opacity duration-150"
      >
        <div
          ref={ringVisualRef}
          style={{
            boxShadow: '0 0 18px rgba(198, 250, 50, 0.14), inset 0 0 0 1px rgba(8, 10, 7, 0.35)',
          }}
          className="relative flex h-[34px] w-[34px] items-center justify-center rounded-full border border-[#C6FA32]/45 bg-[#C6FA32]/[0.02] transition-[transform,border-color,background-color,opacity] duration-200 ease-out"
        >
          {/* Subtle 4-axis botanical reticle ticks */}
          <span className="absolute -top-[2px] h-[4px] w-[1.5px] rounded-full bg-[#C6FA32]/85" />
          <span className="absolute -bottom-[2px] h-[4px] w-[1.5px] rounded-full bg-[#C6FA32]/85" />
          <span className="absolute -left-[2px] h-[1.5px] w-[4px] rounded-full bg-[#C6FA32]/85" />
          <span className="absolute -right-[2px] h-[1.5px] w-[4px] rounded-full bg-[#C6FA32]/85" />
        </div>
      </div>

      {/* Zero-lag adaptive precision core (dot -> lime target -> text I-beam) */}
      <div
        ref={corePosRef}
        aria-hidden="true"
        style={{ opacity: 0, transform: 'translate3d(-100px, -100px, 0)', willChange: 'transform, opacity' }}
        className="pointer-events-none fixed top-0 left-0 z-[9999] transition-opacity duration-150"
      >
        <div
          ref={coreVisualRef}
          style={{
            width: '6px',
            height: '6px',
            marginLeft: '-3px',
            marginTop: '-3px',
            borderRadius: '9999px',
            backgroundColor: '#F4F6EF',
            boxShadow: '0 0 0 1.5px rgba(8, 10, 7, 0.92), 0 0 10px rgba(198, 250, 50, 0.35)',
          }}
          className="transition-[width,height,margin,background-color,transform] duration-150 ease-out"
        />
      </div>
    </>
  );
}
