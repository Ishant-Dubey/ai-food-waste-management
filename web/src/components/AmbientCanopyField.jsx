import { useEffect, useRef } from 'react';

function createGlowSprite(rgbTuple, soft = false) {
  const sprite = document.createElement('canvas');
  sprite.width = 48;
  sprite.height = 48;
  const sctx = sprite.getContext('2d');
  if (sctx) {
    const grad = sctx.createRadialGradient(24, 24, 0, 24, 24, 24);
    grad.addColorStop(0, `rgba(${rgbTuple}, 1)`);
    grad.addColorStop(soft ? 0.28 : 0.36, `rgba(${rgbTuple}, ${soft ? 0.58 : 0.72})`);
    grad.addColorStop(0.68, `rgba(${rgbTuple}, ${soft ? 0.16 : 0.18})`);
    grad.addColorStop(1, `rgba(${rgbTuple}, 0)`);
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 48, 48);
  }
  return sprite;
}

let cachedGlowSprites = null;

function getGlowSprites() {
  if (cachedGlowSprites) return cachedGlowSprites;
  cachedGlowSprites = {
    lime: createGlowSprite('198, 250, 50', false),
    halo: createGlowSprite('212, 252, 101', true),
    ivory: createGlowSprite('244, 246, 239', false),
  };
  return cachedGlowSprites;
}

/**
 * Lightweight ambient bioluminescent spore & dust field for subpages and below-the-fold sections.
 * Echoes the Hero's 90,000-dot canopy at near-zero CPU/GPU cost and pauses offscreen.
 */
export function AmbientCanopyField({ className = '', density = 42, interactive = false }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    const { lime: limeCoreSprite, halo: limeHaloSprite, ivory: ivorySprite } = getGlowSprites();

    let width = 0;
    let height = 0;
    let rafId = 0;
    let isVisible = true;
    let disposed = false;
    let cachedRect = null;
    let pointerX = -9999;
    let pointerY = -9999;
    let pointerActive = false;

    let rectRefreshRaf = 0;
    let resizeRaf = 0;

    const refreshRect = () => {
      if (!disposed) {
        cachedRect = canvas.getBoundingClientRect();
      }
    };

    // Coalesce scroll events into one layout read per frame instead of
    // forcing a synchronous layout read on every scroll event.
    const scheduleRectRefresh = () => {
      if (!isVisible || rectRefreshRaf || disposed) return;
      rectRefreshRaf = requestAnimationFrame(() => {
        rectRefreshRaf = 0;
        refreshRect();
      });
    };

    const particles = Array.from({ length: density }, (_, i) => {
      const seed = (i * 9301 + 49297) % 233280;
      const r1 = seed / 233280;
      const r2 = ((seed * 7 + 13) % 233280) / 233280;
      const r3 = ((seed * 13 + 31) % 233280) / 233280;
      const r4 = ((seed * 19 + 53) % 233280) / 233280;
      const isForegroundBokeh = i % 7 === 0;
      return {
        xNorm: r1,
        yNorm: r2,
        vxOffset: 0,
        vyOffset: 0,
        radius: isForegroundBokeh ? 2.6 + r3 * 2.1 : 1.1 + r3 * 1.6,
        speedY: isForegroundBokeh ? 7 + r1 * 8 : 3.5 + r1 * 7.5,
        swayAmp: 8 + r2 * 18,
        swayFreq: 0.22 + r3 * 0.42,
        phase: r1 * Math.PI * 2,
        phase2: r4 * Math.PI * 2,
        spriteKind: isForegroundBokeh ? 'halo' : i % 3 !== 0 ? 'lime' : 'ivory',
        alpha: isForegroundBokeh ? 0.26 + r4 * 0.24 : 0.22 + r3 * 0.34,
      };
    });

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const nextWidth = Math.max(1, Math.floor(rect.width));
      const nextHeight = Math.max(1, Math.floor(rect.height));
      if (nextWidth === width && nextHeight === height) {
        refreshRect();
        return;
      }
      width = nextWidth;
      height = nextHeight;
      // Soft radial glow sprites look identical at 1x while saving ~36% fill-rate on HiDPI screens
      canvas.width = width;
      canvas.height = height;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      refreshRect();
    };

    const scheduleResize = () => {
      if (resizeRaf || disposed) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        if (!disposed) resize();
      });
    };

    resize();

    const start = performance.now();
    let prev = start;

    const onPointerMove = (e) => {
      if (!interactive || !isVisible) return;
      if (!cachedRect) refreshRect();
      const rect = cachedRect;
      if (!rect) return;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (x >= 0 && x <= rect.width && y >= 0 && y <= rect.height) {
        pointerX = x;
        pointerY = y;
        pointerActive = true;
      } else {
        pointerActive = false;
      }
    };

    const onPointerLeave = () => {
      pointerActive = false;
    };

    if (interactive) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('scroll', scheduleRectRefresh, { passive: true });
      document.addEventListener('mouseleave', onPointerLeave);
    }

    const render = (now) => {
      if (disposed) return;
      if (!isVisible || document.hidden) {
        // Stop waking every frame offscreen or in background tabs;
        // IntersectionObserver / visibilitychange restarts the loop.
        rafId = 0;
        prev = now;
        return;
      }
      rafId = requestAnimationFrame(render);

      const dt = Math.min(0.05, Math.max(0.001, (now - prev) * 0.001));
      prev = now;
      const t = (now - start) * 0.001;
      const yStepScale = dt / Math.max(360, height);
      const decay = Math.exp(-3.2 * dt);

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.yNorm -= p.speedY * yStepScale;
        if (p.yNorm < -0.05) {
          p.yNorm = 1.05;
          p.vxOffset = 0;
          p.vyOffset = 0;
        }

        const baseX =
          p.xNorm * width +
          Math.sin(t * p.swayFreq + p.phase) * p.swayAmp +
          Math.cos(t * 0.19 + p.phase2) * (p.swayAmp * 0.4);
        const baseY = p.yNorm * height;

        if (interactive && pointerActive) {
          const dx = baseX + p.vxOffset - pointerX;
          const dy = baseY + p.vyOffset - pointerY;
          if (Math.abs(dx) < 125 && Math.abs(dy) < 125) {
            const distSq = dx * dx + dy * dy;
            if (distSq < 15625 && distSq > 1) {
              const dist = Math.sqrt(distSq);
              const push = (1 - dist / 125) * 26 * dt;
              p.vxOffset += (dx / dist) * push;
              p.vyOffset += (dy / dist) * push;
            }
          }
        }

        p.vxOffset *= decay;
        p.vyOffset *= decay;

        const x = baseX + p.vxOffset;
        const y = baseY + p.vyOffset;
        const twinkle = 0.56 + 0.44 * Math.sin(t * 1.35 + p.phase * 2.2);
        const pulseScale = 0.92 + 0.18 * Math.sin(t * 0.9 + p.phase2);
        const alpha = p.alpha * twinkle;
        const size = p.radius * 4.4 * pulseScale;

        const sprite =
          p.spriteKind === 'halo' ? limeHaloSprite : p.spriteKind === 'lime' ? limeCoreSprite : ivorySprite;
        ctx.globalAlpha = p.spriteKind === 'ivory' ? alpha * 0.65 : alpha;
        ctx.drawImage(sprite, x - size * 0.5, y - size * 0.5, size, size);
      }
      ctx.globalAlpha = 1;
    };

    const ro = new ResizeObserver(scheduleResize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const io = new IntersectionObserver(
      (entries) => {
        const wasVisible = isVisible;
        isVisible = entries[0]?.isIntersecting ?? true;
        if (isVisible && !wasVisible && !rafId && !disposed && !document.hidden) {
          refreshRect();
          prev = performance.now();
          rafId = requestAnimationFrame(render);
        }
      },
      { threshold: 0.01, rootMargin: '80px' }
    );
    io.observe(canvas);

    const onVisibilityChange = () => {
      if (!document.hidden && isVisible && !rafId && !disposed) {
        prev = performance.now();
        rafId = requestAnimationFrame(render);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (!document.hidden) {
      rafId = requestAnimationFrame(render);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (rectRefreshRaf) cancelAnimationFrame(rectRefreshRaf);
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (interactive) {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('scroll', scheduleRectRefresh);
        document.removeEventListener('mouseleave', onPointerLeave);
      }
    };
  }, [density, interactive]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none block h-full w-full ${className}`}
    />
  );
}
