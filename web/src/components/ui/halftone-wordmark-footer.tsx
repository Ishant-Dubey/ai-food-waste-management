import { useEffect, useRef } from 'react';

interface HalftoneWordmarkFooterProps {
  wordmark?: string;
  className?: string;
}

interface DotPoint {
  x: number;
  y: number;
  baseAlpha: number;
  radius: number;
  crownHighlight: number;
  restFillStyle: string;
}

/**
 * Renders an oversized halftone dot-matrix wordmark on HTML5 Canvas that subtly
 * illuminates in Verdant's #C6FA32 lime accent near the pointer, echoing the
 * Hero section's 90,000-dot particle canopy.
 */
export function HalftoneWordmarkFooter({
  wordmark = 'VERDANT',
  className = '',
}: HalftoneWordmarkFooterProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let dots: DotPoint[] = [];
    let cachedRect: DOMRect | null = null;
    let pointerX = -9999;
    let pointerY = -9999;
    let smoothX = -9999;
    let smoothY = -9999;
    let isPointerInside = false;
    let rafId = 0;
    let isVisible = true;
    let disposed = false;

    const refreshRect = () => {
      cachedRect = canvas.getBoundingClientRect();
    };

    const buildDots = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(320, Math.floor(rect.width));
      height = Math.max(72, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      refreshRect();

      // Rasterize the wordmark onto an offscreen canvas to sample halftone cells
      const offscreen = document.createElement('canvas');
      offscreen.width = width;
      offscreen.height = height;
      const octx = offscreen.getContext('2d');
      if (!octx) return;

      octx.clearRect(0, 0, width, height);
      octx.fillStyle = '#FFFFFF';
      octx.textAlign = 'center';
      octx.textBaseline = 'middle';

      let fontSize = Math.min(Math.floor(width * 0.165), Math.floor(height * 0.88));
      octx.font = `700 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
      const measured = octx.measureText(wordmark).width;
      if (measured > width * 0.94) {
        fontSize = Math.floor(fontSize * ((width * 0.94) / measured));
        octx.font = `700 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
      }

      octx.fillText(wordmark, width / 2, height * 0.54);

      const imageData = octx.getImageData(0, 0, width, height).data;
      const step = width < 640 ? 5 : width < 1024 ? 6 : 7;
      const nextDots: DotPoint[] = [];

      for (let y = Math.floor(step / 2); y < height; y += step) {
        const verticalFade = 1 - Math.max(0, (y / height - 0.55) * 0.85);
        const crownHighlight = Math.max(0, 1 - y / (height * 0.85)) * 0.14;
        const rr = Math.round(118 + (198 - 118) * crownHighlight);
        const rg = Math.round(132 + (250 - 132) * crownHighlight);
        const rb = Math.round(102 + (50 - 102) * crownHighlight);

        for (let x = Math.floor(step / 2); x < width; x += step) {
          const idx = (y * width + x) * 4 + 3;
          const alpha = imageData[idx] / 255;
          if (alpha > 0.18) {
            const baseAlpha = Math.min(0.85, alpha * verticalFade);
            const restAlpha = Math.min(0.96, baseAlpha * 0.36);
            nextDots.push({
              x,
              y,
              baseAlpha,
              radius: step * 0.34 * (0.65 + 0.35 * alpha),
              crownHighlight,
              restFillStyle: `rgba(${rr}, ${rg}, ${rb}, ${restAlpha.toFixed(3)})`,
            });
          }
        }
      }

      dots = nextDots;
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      if (isPointerInside && !reducedMotion) {
        smoothX += (pointerX - smoothX) * 0.18;
        smoothY += (pointerY - smoothY) * 0.18;
      }

      const glowRadius = width < 640 ? 110 : 175;
      const glowRadiusSq = glowRadius * glowRadius;
      const activeHover = isPointerInside && !reducedMotion;

      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        if (activeHover) {
          const dx = d.x - smoothX;
          const dy = d.y - smoothY;
          const distSq = dx * dx + dy * dy;
          if (distSq < glowRadiusSq) {
            const t = 1 - Math.sqrt(distSq) / glowRadius;
            const proximity = t * t * (3 - 2 * t);
            const glow = Math.min(1, proximity + d.crownHighlight);
            const r = Math.round(118 + (198 - 118) * glow);
            const g = Math.round(132 + (250 - 132) * glow);
            const b = Math.round(102 + (50 - 102) * glow);
            const alpha = Math.min(0.96, d.baseAlpha * (0.36 + 0.64 * proximity));
            const rad = d.radius * (1 + 0.34 * proximity);

            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(d.x, d.y, rad, 0, Math.PI * 2);
            ctx.fill();
            continue;
          }
        }

        ctx.fillStyle = d.restFillStyle;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const loop = () => {
      if (!isVisible) {
        rafId = 0;
        return;
      }
      draw();
      if (isPointerInside && !reducedMotion) {
        rafId = requestAnimationFrame(loop);
      } else {
        rafId = 0;
      }
    };

    const scheduleRender = () => {
      if (!rafId && isVisible) {
        rafId = requestAnimationFrame(loop);
      }
    };

    const handlePointerEnter = () => {
      refreshRect();
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!cachedRect) refreshRect();
      if (!cachedRect) return;
      pointerX = e.clientX - cachedRect.left;
      pointerY = e.clientY - cachedRect.top;
      if (!isPointerInside) {
        smoothX = pointerX;
        smoothY = pointerY;
      }
      isPointerInside = true;
      scheduleRender();
    };

    const handlePointerLeave = () => {
      isPointerInside = false;
      draw();
    };

    buildDots();
    draw();

    document.fonts?.ready?.then(() => {
      if (!disposed) {
        buildDots();
        draw();
      }
    });

    const resizeObserver = new ResizeObserver(() => {
      buildDots();
      draw();
    });
    resizeObserver.observe(container);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
        if (isVisible) {
          refreshRect();
          draw();
        }
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(container);

    window.addEventListener('scroll', refreshRect, { passive: true });
    container.addEventListener('pointerenter', handlePointerEnter, { passive: true });
    container.addEventListener('pointermove', handlePointerMove, { passive: true });
    container.addEventListener('pointerleave', handlePointerLeave);

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      window.removeEventListener('scroll', refreshRect);
      container.removeEventListener('pointerenter', handlePointerEnter);
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [wordmark]);

  return (
    <div
      ref={containerRef}
      className={`relative h-[72px] w-full select-none overflow-hidden sm:h-[98px] lg:h-[126px] ${className}`}
      aria-label={wordmark}
    >
      <canvas ref={canvasRef} className="block h-full w-full" aria-hidden="true" />
      <span className="sr-only">{wordmark}</span>
    </div>
  );
}
