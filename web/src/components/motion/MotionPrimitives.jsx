import { useCallback, useEffect, useMemo, useRef } from 'react';
import { motion, useInView, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { EASE_EDITORIAL, STAGGER_CONTAINER, STAGGER_ITEM, VIEWPORT_ONCE } from '../../lib/motion';

export function PageTransition({ children, routeKey }) {
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [routeKey]);

  if (prefersReduced) {
    return <div>{children}</div>;
  }

  return (
    <motion.div
      key={routeKey}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.12, ease: EASE_EDITORIAL } }}
      transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Interactive pointer-tracking spotlight card reserved for selected feature cards
 * on the Landing Page. Operational workspaces use `SurfaceCard` instead.
 */
export function SpotlightCard({ children, className = '', as = 'div', accent = false, ...rest }) {
  const ref = useRef(null);
  const rectRef = useRef(null);
  const rafRef = useRef(0);
  const latestCoordsRef = useRef({ x: 0, y: 0 });
  const prefersReduced = useReducedMotion();

  const handlePointerEnter = useCallback(() => {
    if (prefersReduced || !ref.current) return;
    rectRef.current = ref.current.getBoundingClientRect();
  }, [prefersReduced]);

  const handlePointerMove = useCallback(
    (e) => {
      if (prefersReduced || !ref.current) return;
      if (!rectRef.current) rectRef.current = ref.current.getBoundingClientRect();
      const rect = rectRef.current;
      latestCoordsRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      if (!rafRef.current) {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = 0;
          if (!ref.current) return;
          ref.current.style.setProperty('--spot-x', `${latestCoordsRef.current.x}px`);
          ref.current.style.setProperty('--spot-y', `${latestCoordsRef.current.y}px`);
          ref.current.style.setProperty('--spot-opacity', '1');
        });
      }
    },
    [prefersReduced]
  );

  const handlePointerLeave = useCallback(() => {
    rectRef.current = null;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (!ref.current) return;
    ref.current.style.setProperty('--spot-opacity', '0');
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const Component = as;
  const surfaceClass = accent ? 'verdant-panel-accent' : 'verdant-panel';

  return (
    <Component
      ref={ref}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`${surfaceClass} verdant-panel-hover verdant-spotlight ${className}`}
      {...rest}
    >
      {children}
    </Component>
  );
}

export function RevealSection({ children, className = '', delay = 0, y = 26 }) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y, scale: 0.985 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.58, delay, ease: EASE_EDITORIAL }}
    >
      {children}
    </motion.div>
  );
}

export function ScrollParallax({ children, className = '', offsetY = 24 }) {
  const ref = useRef(null);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });
  const y = useTransform(scrollYProgress, [0, 1], [offsetY, -offsetY]);

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div ref={ref}>
      <motion.div style={{ y }} className={className}>
        {children}
      </motion.div>
    </div>
  );
}

export function StaggerGrid({ children, className = '', delayChildren = 0.04 }) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      variants={STAGGER_CONTAINER}
      custom={delayChildren}
      initial="hidden"
      whileInView="visible"
      viewport={VIEWPORT_ONCE}
    >
      {children}
    </motion.div>
  );
}

export function StaggerCard({ children, className = '' }) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div className={className} variants={STAGGER_ITEM}>
      {children}
    </motion.div>
  );
}

export function CountUpMetric({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  duration = 950,
  locale = true,
  className = '',
}) {
  const ref = useRef(null);
  const numRef = useRef(null);
  const inView = useInView(ref, { once: true });
  const prefersReduced = useReducedMotion();
  const numericTarget = Number(value) || 0;
  const previousTargetRef = useRef(numericTarget);
  const hasPlayedInitialRef = useRef(false);

  const formatter = useMemo(
    () =>
      locale
        ? new Intl.NumberFormat('en-US', {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals,
          })
        : null,
    [locale, decimals]
  );

  const formatNum = useCallback(
    (num) => {
      const fixed = Number(num.toFixed(decimals));
      return formatter ? formatter.format(fixed) : fixed.toFixed(decimals);
    },
    [decimals, formatter]
  );

  useEffect(() => {
    const el = numRef.current;
    if (!el) return;

    if (prefersReduced) {
      el.textContent = formatNum(numericTarget);
      previousTargetRef.current = numericTarget;
      return;
    }

    const rect = ref.current?.getBoundingClientRect();
    const nearViewport = rect ? rect.top < window.innerHeight + 80 : false;
    if (!inView && !nearViewport) return;

    const startValue = hasPlayedInitialRef.current ? previousTargetRef.current : 0;
    hasPlayedInitialRef.current = true;
    previousTargetRef.current = numericTarget;

    const startTime = performance.now();
    let rafId = 0;

    const tick = (now) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      const current = startValue + (numericTarget - startValue) * eased;
      el.textContent = formatNum(current);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        el.textContent = formatNum(numericTarget);
      }
    };

    rafId = requestAnimationFrame(tick);
    const safetyTimer = window.setTimeout(() => {
      if (numRef.current) numRef.current.textContent = formatNum(numericTarget);
    }, duration + 150);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(safetyTimer);
    };
  }, [inView, numericTarget, duration, prefersReduced, formatNum]);

  return (
    <span ref={ref} className={`inline-block tabular-nums ${className}`}>
      {prefix}
      <span ref={numRef}>{formatNum(numericTarget)}</span>
      {suffix}
    </span>
  );
}

export function AnimatedProgressBar({
  percentage,
  delay = 0,
  className = 'bg-[#C6FA32]',
  trackClassName = 'bg-white/[0.08]',
}) {
  const prefersReduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, Number(percentage) || 0));

  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full ${trackClassName}`}>
      <motion.div
        className={`h-full origin-left rounded-full ${className}`}
        initial={prefersReduced ? { scaleX: 1 } : { scaleX: 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={VIEWPORT_ONCE}
        transition={{ duration: 0.72, delay, ease: EASE_EDITORIAL }}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
