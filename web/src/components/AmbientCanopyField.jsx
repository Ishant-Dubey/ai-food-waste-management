import { useEffect, useRef } from 'react';

function createDotSprite(colorHex) {
  const sprite = document.createElement('canvas');
  sprite.width = 24;
  sprite.height = 24;
  const sctx = sprite.getContext('2d');
  if (sctx) {
    sctx.fillStyle = colorHex;
    sctx.beginPath();
    sctx.arc(12, 12, 10, 0, Math.PI * 2);
    sctx.fill();
  }
  return sprite;
}

/**
 * Lightweight ambient bioluminescent spore & dust field for subpages and below-the-fold sections.
 * Echoes the Hero's 90,000-dot canopy at near-zero CPU/GPU cost and pauses offscreen.
 */
export function AmbientCanopyField({ className = '', density = 42 }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    const limeSprite = createDotSprite('#C6FA32');
    const ivorySprite = createDotSprite('#F4F6EF');

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let isVisible = true;
    let disposed = false;

    const particles = Array.from({ length: density }, (_, i) => {
      const seed = (i * 9301 + 49297) % 233280;
      const r1 = seed / 233280;
      const r2 = ((seed * 7 + 13) % 233280) / 233280;
      const r3 = ((seed * 13 + 31) % 233280) / 233280;
      return {
        xNorm: r1,
        yNorm: r2,
        radius: 0.9 + r3 * 1.4,
        speedY: 4 + r1 * 8,
        swayAmp: 6 + r2 * 14,
        swayFreq: 0.25 + r3 * 0.45,
        phase: r1 * Math.PI * 2,
        isLime: i % 3 !== 0,
        alpha: 0.14 + r3 * 0.28,
      };
    });

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const start = performance.now();
    let prev = start;

    const render = (now) => {
      if (disposed) return;
      rafId = requestAnimationFrame(render);
      if (!isVisible || document.hidden) {
        prev = now;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - prev) * 0.001));
      prev = now;
      const t = (now - start) * 0.001;
      const yStepScale = dt / Math.max(360, height);

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.yNorm -= p.speedY * yStepScale;
        if (p.yNorm < -0.04) {
          p.yNorm = 1.04;
        }

        const x = p.xNorm * width + Math.sin(t * p.swayFreq + p.phase) * p.swayAmp;
        const y = p.yNorm * height;
        const twinkle = 0.72 + 0.28 * Math.sin(t * 1.4 + p.phase * 2);
        const alpha = p.alpha * twinkle;
        const size = p.radius * 2.4;

        ctx.globalAlpha = p.isLime ? alpha : alpha * 0.58;
        ctx.drawImage(p.isLime ? limeSprite : ivorySprite, x - size * 0.5, y - size * 0.5, size, size);
      }
      ctx.globalAlpha = 1;
    };

    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.01 }
    );
    io.observe(canvas);

    rafId = requestAnimationFrame(render);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
    };
  }, [density]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none block h-full w-full ${className}`}
    />
  );
}
