/**
 * Detects browser & hardware capability for the interactive Three.js particle hero.
 * Returns a tailored simulation tier so desktop sustains crisp 60fps interaction,
 * mid-range devices use a lighter grid, and mobile/reduced-motion devices paint
 * the static optimized canopy image immediately.
 */
export function getParticleHeroProfile() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { enabled: false, cols: 0, rows: 0, maxDpr: 1 };
  }

  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return { enabled: false, cols: 0, rows: 0, maxDpr: 1 };
  }

  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (conn?.saveData || (conn?.effectiveType && (conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g'))) {
    return { enabled: false, cols: 0, rows: 0, maxDpr: 1 };
  }

  // Mobile screens (< 768px) intentionally use the crisp static canopy image
  if (window.innerWidth < 768) {
    return { enabled: false, cols: 0, rows: 0, maxDpr: 1 };
  }

  const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const cores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : null;
  const memoryGb = typeof navigator.deviceMemory === 'number' ? navigator.deviceMemory : null;

  if ((cores !== null && cores <= 2) || (memoryGb !== null && memoryGb <= 2)) {
    return { enabled: false, cols: 0, rows: 0, maxDpr: 1 };
  }

  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      probeCanvas.getContext('webgl2', { powerPreference: 'high-performance' }) ||
      probeCanvas.getContext('webgl', { powerPreference: 'high-performance' }) ||
      probeCanvas.getContext('experimental-webgl');

    if (!gl) {
      return { enabled: false, cols: 0, rows: 0, maxDpr: 1 };
    }

    const maxVertexTextures = gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS);
    if (!maxVertexTextures || maxVertexTextures < 1) {
      return { enabled: false, cols: 0, rows: 0, maxDpr: 1 };
    }

    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugExt) {
      const rendererName = String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
      if (
        rendererName.includes('swiftshader') ||
        rendererName.includes('llvmpipe') ||
        rendererName.includes('software') ||
        rendererName.includes('microsoft basic render')
      ) {
        return { enabled: false, cols: 0, rows: 0, maxDpr: 1 };
      }
    }

    const loseCtx = gl.getExtension('WEBGL_lose_context');
    loseCtx?.loseContext();

    // Constrained laptops / tablets use a scaled 32k-particle tier for smooth 60fps
    const isConstrained =
      isCoarsePointer ||
      window.innerWidth < 1024 ||
      (cores !== null && cores <= 4) ||
      (memoryGb !== null && memoryGb <= 4);

    if (isConstrained) {
      return { enabled: true, cols: 240, rows: 135, maxDpr: 1.25 };
    }

    // Full desktop signature tier: 400 x 225 = 90,000 particles, DPR capped at 1.5
    return { enabled: true, cols: 400, rows: 225, maxDpr: 1.5 };
  } catch {
    return { enabled: false, cols: 0, rows: 0, maxDpr: 1 };
  }
}

export function shouldUseParticleScatter() {
  return getParticleHeroProfile().enabled;
}
