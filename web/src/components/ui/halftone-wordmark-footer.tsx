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
    let pointerX = -9999;
    let pointerY = -9999;
    let smoothX = -9999;
    let smoothY = -9999;
    let isPointerInside = false;
    let rafId = 0;
    let isVisible = true;
    let disposed = false;

    const buildDots = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(320, Math.floor(rect.width));
      height = Math.max(110, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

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

      // Fit font size dynamically to container width
      let fontSize = Math.floor(width * 0.175);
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
        for (let x = Math.floor(step / 2); x < width; x += step) {
          const idx = (y * width + x) * 4 + 3;
          const alpha = imageData[idx] / 255;
          if (alpha > 0.18) {
            // Vertical gradient fade: crisp crown, subtle grounded fade at bottom edge
            const verticalFade = 1 - Math.max(0, (y / height - 0.55) * 0.85);
            nextDots.push({
              x,
              y,
              baseAlpha: Math.min(0.85, alpha * verticalFade),
              radius: (step * 0.34) * (0.65 + 0.35 * alpha),
            });
          }
        }
      }

      dots = nextDots;
    };

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      if (isPointerInside && !reducedMotion) {
        smoothX += (pointerX - smoothX) * 0.18;
        smoothY += (pointerY - smoothY) * 0.18;
      }

      const glowRadius = width < 640 ? 110 : 175;

      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        let proximity = 0;

        if (isPointerInside && !reducedMotion) {
          const dx = d.x - smoothX;
          const dy = d.y - smoothY;
          const dist = Math.hypot(dx, dy);
          if (dist < glowRadius) {
            const t = 1 - dist / glowRadius;
            proximity = t * t * (3 - 2 * t);
          }
        }

        // Subtle top-crown tint at rest; luminous #C6FA32 bloom near the pointer
        const crownHighlight = Math.max(0, 1 - d.y / (height * 0.85)) * 0.14;
        const glow = Math.min(1, proximity + crownHighlight);
        const r = Math.round(118 + (198 - 118) * glow);
        const g = Math.round(132 + (250 - 132) * glow);
        const b = Math.round(102 + (50 - 102) * glow);
        const alpha = Math.min(0.96, d.baseAlpha * (0.36 + 0.64 * proximity));
        const rad = d.radius * (1 + 0.34 * proximity);

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const loop = () => {
      if (!isVisible) return;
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

    const handlePointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointerX = e.clientX - rect.left;
      pointerY = e.clientY - rect.top;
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
        if (isVisible) draw();
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(container);

    container.addEventListener('pointermove', handlePointerMove, { passive: true });
    container.addEventListener('pointerleave', handlePointerLeave);

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [wordmark]);

  return (
    <div
      ref={containerRef}
      className={`relative h-[96px] w-full select-none overflow-hidden sm:h-[140px] lg:h-[185px] ${className}`}
      aria-label={wordmark}
    >
      <canvas ref={canvasRef} className="block h-full w-full" aria-hidden="true" />
      <span className="sr-only">{wordmark}</span>
    </div>
  );
}
