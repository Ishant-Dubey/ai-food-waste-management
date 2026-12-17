import { useEffect, useRef } from 'react';

interface HalftoneWordmarkFooterProps {
  wordmark?: string;
  className?: string;
}

interface DotPoint {
  x: number;
  y: number;
  waveX: number;
  waveY: number;
  baseAlpha: number;
  radius: number;
  crownHighlight: number;
  energy: number;
  restBucketIdx: number;
}

const COLOR_BUCKETS = 16;
const ALPHA_BUCKETS = 32;
const ALPHA_STRIDE = ALPHA_BUCKETS + 1;
const TOTAL_BUCKETS = (COLOR_BUCKETS + 1) * ALPHA_STRIDE;
const GLOW_PALETTE_FLAT: string[] = new Array(TOTAL_BUCKETS);

for (let ci = 0; ci <= COLOR_BUCKETS; ci++) {
  const glow = ci / COLOR_BUCKETS;
  const r = Math.round(118 + (198 - 118) * glow);
  const g = Math.round(132 + (250 - 132) * glow);
  const b = Math.round(102 + (50 - 102) * glow);
  for (let ai = 0; ai <= ALPHA_BUCKETS; ai++) {
    const a = (ai / ALPHA_BUCKETS) * 0.96;
    GLOW_PALETTE_FLAT[ci * ALPHA_STRIDE + ai] = `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
  }
}

function distSqToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 0.0001) {
    return wx * wx + wy * wy;
  }
  const proj = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  const cx = ax + proj * vx;
  const cy = ay + proj * vy;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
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
    let prevSmoothX = -9999;
    let prevSmoothY = -9999;
    let hoverStrength = 0;
    let isPointerActive = false;
    let hasActiveCursorPos = false;
    let hasClientPointer = false;
    let lastClientX = 0;
    let lastClientY = 0;
    let prevTime = 0;
    let rafId = 0;
    let scrollRafId = 0;
    let resizeRafId = 0;
    let isVisible = true;
    let isSkippedByContentVisibility = false;
    let disposed = false;

    const bucketPaths: (Path2D | null)[] = new Array(TOTAL_BUCKETS).fill(null);
    const activeBuckets: number[] = [];

    const refreshRect = () => {
      if (!disposed) {
        cachedRect = canvas.getBoundingClientRect();
      }
    };

    const buildDots = (force = false) => {
      const rect = container.getBoundingClientRect();
      const nextWidth = Math.max(320, Math.floor(rect.width));
      const nextHeight = Math.max(72, Math.floor(rect.height));
      const nextDpr = Math.min(window.devicePixelRatio || 1, 1.5);

      if (!force && nextWidth === width && nextHeight === height && nextDpr === dpr && dots.length > 0) {
        refreshRect();
        return;
      }

      width = nextWidth;
      height = nextHeight;
      dpr = nextDpr;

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
      const octx = offscreen.getContext('2d', { willReadFrequently: true });
      if (!octx) return;

      octx.clearRect(0, 0, width, height);
      octx.fillStyle = '#FFFFFF';
      octx.textBaseline = 'middle';

      const chars = Array.from(wordmark);
      const maxTargetWidth = width * 0.94;
      const minTrackingRatio = 0.24;
      const maxTrackingRatio = 1.2;

      let fontSize = Math.min(Math.floor(width * 0.165), Math.floor(height * 0.88));
      octx.font = `700 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;

      const measureCharWidths = () => chars.map((ch) => octx.measureText(ch).width);
      let charWidths = measureCharWidths();
      let naturalWidth = charWidths.reduce((sum, w) => sum + w, 0);
      const gapCount = Math.max(0, chars.length - 1);

      const minTotalWidth = naturalWidth + fontSize * minTrackingRatio * gapCount;
      if (minTotalWidth > maxTargetWidth && minTotalWidth > 0) {
        fontSize = Math.max(16, Math.floor(fontSize * (maxTargetWidth / minTotalWidth)));
        octx.font = `700 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
        charWidths = measureCharWidths();
        naturalWidth = charWidths.reduce((sum, w) => sum + w, 0);
      }

      const maxExtraGap = fontSize * maxTrackingRatio;
      const minExtraGap = fontSize * minTrackingRatio;
      const extraGap =
        gapCount > 0
          ? Math.min(maxExtraGap, Math.max(minExtraGap, (maxTargetWidth - naturalWidth) / gapCount))
          : 0;
      const totalWidth = naturalWidth + extraGap * gapCount;

      octx.textAlign = 'left';
      let cursorX = (width - totalWidth) / 2;
      const baselineY = height * 0.54;
      for (let i = 0; i < chars.length; i++) {
        octx.fillText(chars[i], cursorX, baselineY);
        cursorX += charWidths[i] + extraGap;
      }

      const imageData = octx.getImageData(0, 0, width, height).data;
      const step = width < 640 ? 5 : width < 1024 ? 6 : 7;
      const nextDots: DotPoint[] = [];

      for (let y = Math.floor(step / 2); y < height; y += step) {
        const verticalFade = 1 - Math.max(0, (y / height - 0.55) * 0.85);
        const crownHighlight = Math.max(0, 1 - y / (height * 0.85)) * 0.14;
        const restColorIdx = Math.min(COLOR_BUCKETS, (crownHighlight * COLOR_BUCKETS + 0.5) | 0);

        for (let x = Math.floor(step / 2); x < width; x += step) {
          const idx = (y * width + x) * 4 + 3;
          const alpha = imageData[idx] / 255;
          if (alpha > 0.18) {
            const baseAlpha = Math.min(0.85, alpha * verticalFade);
            const restAlphaNorm = Math.min(1, (baseAlpha * 0.36) / 0.96);
            const restAlphaIdx = Math.min(ALPHA_BUCKETS, (restAlphaNorm * ALPHA_BUCKETS + 0.5) | 0);
            nextDots.push({
              x,
              y,
              waveX: x * 0.013,
              waveY: y * 0.024,
              baseAlpha,
              radius: step * 0.34 * (0.65 + 0.35 * alpha),
              crownHighlight,
              energy: 0,
              restBucketIdx: restColorIdx * ALPHA_STRIDE + restAlphaIdx,
            });
          }
        }
      }

      dots = nextDots;
    };

    const draw = (now: number): boolean => {
      ctx.clearRect(0, 0, width, height);

      const dt = prevTime > 0 ? Math.min(0.05, Math.max(0.001, (now - prevTime) * 0.001)) : 1 / 60;
      prevTime = now;

      const glowRadius = width < 640 ? 115 : 185;
      const glowRadiusSq = glowRadius * glowRadius;
      let needsAnotherFrame = false;

      if (!reducedMotion) {
        const targetActive = isPointerActive ? 1 : 0;
        const activeRate = targetActive > hoverStrength ? 9.5 : 4.2;
        const nextHover = hoverStrength + (targetActive - hoverStrength) * (1 - Math.exp(-activeRate * dt));
        hoverStrength =
          targetActive === 0 && nextHover < 0.0015
            ? 0
            : targetActive === 1 && 1 - nextHover < 0.001
              ? 1
              : nextHover;

        if (hoverStrength !== targetActive) {
          needsAnotherFrame = true;
        }

        if (hasActiveCursorPos && (isPointerActive || hoverStrength > 0)) {
          prevSmoothX = smoothX;
          prevSmoothY = smoothY;
          const follow = 1 - Math.exp(-16 * dt);
          smoothX += (pointerX - smoothX) * follow;
          smoothY += (pointerY - smoothY) * follow;
          if (isPointerActive && (Math.abs(pointerX - smoothX) > 0.15 || Math.abs(pointerY - smoothY) > 0.15)) {
            needsAnotherFrame = true;
          }
        }
      } else {
        hoverStrength = 0;
      }

      const canIlluminate = !reducedMotion && hoverStrength > 0.0015 && hasActiveCursorPos;
      const segDx = smoothX - prevSmoothX;
      const segDy = smoothY - prevSmoothY;
      const useSegment = canIlluminate && segDx * segDx + segDy * segDy <= glowRadiusSq * 2.5;
      const attackFactor = 1 - Math.exp(-18 * dt);
      const decayFactor = 1 - Math.exp(-5.0 * dt);
      const tSec = now * 0.001;
      const tPhaseX = tSec * 1.05;
      const tPhaseY = tSec * 0.5;
      if (!reducedMotion) {
        needsAnotherFrame = true;
      }
      // Batch dots by quantized palette index into Path2D objects with zero
      // Map/string allocations per frame. Dots never overlap (diameter < grid step),
      // so grouping cannot change the rendered pixels.
      let lastWaveY = -1;
      let lastCosWaveY = 0;
      const addDot = (bucketIdx: number, x: number, y: number, rad: number) => {
        let path = bucketPaths[bucketIdx];
        if (!path) {
          path = new Path2D();
          bucketPaths[bucketIdx] = path;
          activeBuckets.push(bucketIdx);
        }
        path.moveTo(x + rad, y);
        path.arc(x, y, rad, 0, Math.PI * 2);
      };

      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        let targetEnergy = 0;

        if (canIlluminate) {
          const distSq = useSegment
            ? distSqToSegment(d.x, d.y, prevSmoothX, prevSmoothY, smoothX, smoothY)
            : (d.x - smoothX) * (d.x - smoothX) + (d.y - smoothY) * (d.y - smoothY);

          if (distSq < glowRadiusSq) {
            const t = 1 - Math.sqrt(distSq) / glowRadius;
            // Quintic smootherstep prevents any visible ring cutoff at the glow boundary
            const proximity = t * t * t * (t * (t * 6 - 15) + 10);
            targetEnergy = proximity * hoverStrength;
          }
        }

        if (!reducedMotion) {
          const diff = targetEnergy - d.energy;
          if (Math.abs(diff) > 0.0008) {
            d.energy += diff * (diff > 0 ? attackFactor : decayFactor);
            if (targetEnergy === 0 && d.energy < 0.0015) {
              d.energy = 0;
            }
          } else {
            d.energy = targetEnergy;
          }
        } else {
          d.energy = 0;
        }

        let ambientWave = 0;
        if (!reducedMotion) {
          // cos(waveY + tPhaseY) is constant across each consecutive row of dots.
          if (d.waveY !== lastWaveY) {
            lastWaveY = d.waveY;
            lastCosWaveY = Math.cos(d.waveY + tPhaseY);
          }
          ambientWave = Math.max(0, Math.sin(d.waveX - tPhaseX + lastCosWaveY)) * 0.28;
        }
        const visualEnergy = Math.min(1, d.energy + ambientWave * (1 - d.energy * 0.8));

        if (visualEnergy > 0.004) {
          const glow = Math.min(1, d.crownHighlight + visualEnergy * (1 - d.crownHighlight));
          const alphaNorm = Math.min(1, (d.baseAlpha * (0.36 + 0.64 * visualEnergy)) / 0.96);
          const colorIdx = Math.min(COLOR_BUCKETS, (glow * COLOR_BUCKETS + 0.5) | 0);
          const alphaIdx = Math.min(ALPHA_BUCKETS, (alphaNorm * ALPHA_BUCKETS + 0.5) | 0);
          const rad = d.radius * (1 + 0.34 * d.energy + 0.14 * ambientWave);
          addDot(colorIdx * ALPHA_STRIDE + alphaIdx, d.x, d.y, rad);
          continue;
        }

        addDot(d.restBucketIdx, d.x, d.y, d.radius);
      }

      for (let i = 0; i < activeBuckets.length; i++) {
        const bIdx = activeBuckets[i];
        const path = bucketPaths[bIdx];
        if (path) {
          ctx.fillStyle = GLOW_PALETTE_FLAT[bIdx];
          ctx.fill(path);
          bucketPaths[bIdx] = null;
        }
      }
      activeBuckets.length = 0;

      return needsAnotherFrame;
    };

    const loop = (now: number) => {
      if (disposed || !isVisible || isSkippedByContentVisibility || document.hidden) {
        rafId = 0;
        prevTime = 0;
        return;
      }
      const keepGoing = draw(now);
      if (keepGoing && !reducedMotion) {
        rafId = requestAnimationFrame(loop);
      } else {
        rafId = 0;
        prevTime = 0;
      }
    };

    const scheduleRender = () => {
      if (disposed || reducedMotion || !isVisible || isSkippedByContentVisibility || document.hidden) return;
      if (!rafId) {
        prevTime = performance.now();
        rafId = requestAnimationFrame(loop);
      }
    };

    const isWithinActiveZone = (x: number, y: number, glowRadius: number) =>
      x >= -glowRadius &&
      x <= width + glowRadius &&
      y >= -glowRadius * 0.65 &&
      y <= height + glowRadius;

    const updatePointerFromClient = (clientX: number, clientY: number, allowActivation: boolean) => {
      lastClientX = clientX;
      lastClientY = clientY;
      hasClientPointer = true;

      if (!cachedRect) refreshRect();
      if (!cachedRect) return;

      const nextX = clientX - cachedRect.left;
      const nextY = clientY - cachedRect.top;
      const glowRadius = width < 640 ? 115 : 185;
      const insideZone = allowActivation && isWithinActiveZone(nextX, nextY, glowRadius);

      pointerX = nextX;
      pointerY = nextY;

      if (insideZone) {
        if (!isPointerActive && hoverStrength < 0.01) {
          smoothX = nextX;
          smoothY = nextY;
          prevSmoothX = nextX;
          prevSmoothY = nextY;
        }
        hasActiveCursorPos = true;
        isPointerActive = true;
        scheduleRender();
      } else if (isPointerActive) {
        isPointerActive = false;
        scheduleRender();
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!isVisible) return;
      updatePointerFromClient(e.clientX, e.clientY, true);
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (!isVisible) return;
      if (e.pointerType === 'touch') {
        refreshRect();
        updatePointerFromClient(e.clientX, e.clientY, true);
      }
    };

    const handlePointerRelease = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && isPointerActive) {
        isPointerActive = false;
        scheduleRender();
      }
    };

    const handleWindowLeave = () => {
      if (isPointerActive) {
        isPointerActive = false;
        scheduleRender();
      }
    };

    const handleScroll = () => {
      if (!isVisible || isSkippedByContentVisibility) {
        cachedRect = null;
        return;
      }
      if (scrollRafId || disposed) return;
      scrollRafId = requestAnimationFrame(() => {
        scrollRafId = 0;
        if (disposed || !isVisible || isSkippedByContentVisibility) return;
        refreshRect();
        if (hasClientPointer) {
          updatePointerFromClient(lastClientX, lastClientY, true);
        }
      });
    };

    buildDots(true);
    draw(performance.now());

    document.fonts?.ready?.then(() => {
      if (!disposed) {
        buildDots(true);
        draw(performance.now());
      }
    });

    const resizeObserver = new ResizeObserver(() => {
      if (resizeRafId || disposed) return;
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0;
        if (disposed) return;
        buildDots(false);
        draw(performance.now());
      });
    });
    resizeObserver.observe(container);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
        if (isVisible && !isSkippedByContentVisibility) {
          refreshRect();
          if (hasClientPointer) {
            updatePointerFromClient(lastClientX, lastClientY, true);
          }
          if (!rafId && draw(performance.now())) {
            scheduleRender();
          }
        } else {
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
          prevTime = 0;
          isPointerActive = false;
        }
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(container);

    const handleContentVisibility = (e: Event) => {
      const skipped = Boolean((e as ContentVisibilityAutoStateChangeEvent).skipped);
      isSkippedByContentVisibility = skipped;
      if (skipped) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        prevTime = 0;
        isPointerActive = false;
      } else if (isVisible && !reducedMotion) {
        refreshRect();
        if (!rafId && draw(performance.now())) {
          scheduleRender();
        }
      }
    };
    container.addEventListener('contentvisibilityautostatechange', handleContentVisibility);

    const handleVisibilityChange = () => {
      if (!document.hidden && isVisible && !isSkippedByContentVisibility && !reducedMotion) {
        scheduleRender();
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointerup', handlePointerRelease, { passive: true });
    window.addEventListener('pointercancel', handlePointerRelease, { passive: true });
    window.addEventListener('blur', handleWindowLeave);
    document.addEventListener('mouseleave', handleWindowLeave);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (!reducedMotion && isVisible) {
      scheduleRender();
    }

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (scrollRafId) cancelAnimationFrame(scrollRafId);
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      container.removeEventListener('contentvisibilityautostatechange', handleContentVisibility);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerRelease);
      window.removeEventListener('pointercancel', handlePointerRelease);
      window.removeEventListener('blur', handleWindowLeave);
      document.removeEventListener('mouseleave', handleWindowLeave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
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
