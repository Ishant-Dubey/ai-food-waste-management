import { useEffect, useRef, useState } from 'react';
import { getParticleHeroProfile } from '../lib/deviceCapabilities';
import { HERO_IMAGE_SRC, HeroStillBackdrop } from './HeroStillBackdrop';

const IMAGE_ASPECT = 1376 / 768;

const SIM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const INIT_FRAGMENT_SHADER = /* glsl */ `
  void main() {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
  }
`;

function buildSimFragmentShader(cols, rows) {
  return /* glsl */ `
    precision highp float;

    uniform sampler2D uState;
    uniform vec2 uImgHalfSize;
    uniform vec2 uImgOffset;
    uniform vec2 uMouse;
    uniform vec2 uMouseVel;
    uniform float uMouseActive;
    uniform vec2 uPulsePos;
    uniform float uPulseStrength;
    uniform float uDt;
    uniform float uTime;

    varying vec2 vUv;

    vec2 hash22(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.xx + p3.yz) * p3.zy);
    }

    void main() {
      vec4 state = texture2D(uState, vUv);
      vec2 disp = state.xy;
      vec2 vel = state.zw;

      vec2 h = hash22(vUv * vec2(${cols}.0, ${rows}.0));

      vec2 normPos = vUv * 2.0 - 1.0;
      vec2 homePos = normPos * uImgHalfSize + uImgOffset;
      vec2 worldPos = homePos + disp;

      vec2 pushForce = vec2(0.0);

      if (uMouseActive > 0.005) {
        vec2 toParticle = worldPos - uMouse;
        float dist = length(toParticle);
        float mouseSpeed = length(uMouseVel);
        float radius = mix(0.22, 0.35, clamp(mouseSpeed * 0.14, 0.0, 1.0)) * mix(0.85, 1.15, h.x);

        if (dist < radius) {
          float falloff = 1.0 - dist / radius;
          float smoothFalloff = falloff * falloff * (3.0 - 2.0 * falloff);

          float angleJitter = (h.y - 0.5) * 0.68;
          vec2 baseDir = dist > 0.0005 ? (toParticle / dist) : vec2(cos(h.x * 6.2831), sin(h.x * 6.2831));
          float ca = cos(angleJitter);
          float sa = sin(angleJitter);
          vec2 dir = vec2(baseDir.x * ca - baseDir.y * sa, baseDir.x * sa + baseDir.y * ca);

          float hoverPush = 12.0 * uMouseActive;
          float sweepPush = min(mouseSpeed, 4.2) * 15.0;
          pushForce += dir * smoothFalloff * (hoverPush + sweepPush) * mix(0.78, 1.24, h.x);
          pushForce += uMouseVel * smoothFalloff * 2.1 * mix(0.6, 1.25, h.y);
        }
      }

      if (uPulseStrength > 0.005) {
        vec2 toPulse = worldPos - uPulsePos;
        float pDist = length(toPulse);
        float pRadius = 0.44 * mix(0.88, 1.12, h.y);
        if (pDist < pRadius) {
          float pFalloff = pow(1.0 - pDist / pRadius, 1.6);
          vec2 pDir = pDist > 0.0005 ? (toPulse / pDist) : vec2(cos(h.x * 6.2831), sin(h.x * 6.2831));
          pushForce += pDir * pFalloff * uPulseStrength * 58.0 * mix(0.8, 1.22, h.x);
        }
      }

      float stiffness = mix(24.0, 34.0, h.x);
      float damping = mix(6.8, 8.4, h.y);
      vec2 accel = -disp * stiffness + pushForce - vel * damping;

      vel += accel * uDt;

      float speed = length(vel);
      if (speed > 6.0) {
        vel = (vel / speed) * 6.0;
      }

      disp += vel * uDt;
      float dispLen = length(disp);
      if (dispLen > 1.15) {
        disp = (disp / dispLen) * 1.15;
      }

      if (dispLen < 0.0002 && speed < 0.0005 && length(pushForce) < 0.01) {
        disp = vec2(0.0);
        vel = vec2(0.0);
      }

      gl_FragColor = vec4(disp, vel);
    }
  `;
}

const RENDER_VERTEX_SHADER = /* glsl */ `
  uniform sampler2D uState;
  uniform sampler2D uImage;
  uniform vec2 uImgHalfSize;
  uniform vec2 uImgOffset;
  uniform float uBasePointSize;
  uniform float uTime;

  attribute vec2 aRefUv;
  attribute vec2 aHash;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 state = texture2D(uState, aRefUv);
    vec2 disp = state.xy;
    vec2 vel = state.zw;

    vec4 imgSample = texture2D(uImage, aRefUv);
    vec3 obsidianFloor = vec3(8.0 / 255.0, 10.0 / 255.0, 7.0 / 255.0);
    vec3 deltaCol = max(imgSample.rgb - obsidianFloor, vec3(0.0));
    float luma = dot(deltaCol, vec3(0.299, 0.587, 0.114));

    float dispLen = length(disp);
    float speed = length(vel);
    float kinetic = clamp(dispLen * 3.4 + speed * 0.32, 0.0, 1.0);

    float edgeX = smoothstep(0.0, 0.09, aRefUv.x) * smoothstep(1.0, 0.91, aRefUv.x);
    float edgeY = smoothstep(0.0, 0.12, aRefUv.y) * smoothstep(1.0, 0.86, aRefUv.y);
    float edgeMask = edgeX * edgeY;

    float baseVisibility = smoothstep(0.012, 0.09, luma);
    if ((baseVisibility <= 0.008 && kinetic <= 0.014) || edgeMask <= 0.004) {
      vAlpha = 0.0;
      vColor = vec3(0.0);
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }

    vec2 normPos = aRefUv * 2.0 - 1.0;
    vec2 homePos = normPos * uImgHalfSize + uImgOffset;

    float canopySignal = smoothstep(0.015, 0.14, luma);

    // Ramp ambient motion in smoothly from zero so frame 0 matches the still canopy image
    float motionRamp = smoothstep(0.0, 1.1, uTime);

    // Multi-layered organic wind wave & canopy respiration
    float breezeA = sin(uTime * 0.85 + homePos.x * 1.9 + homePos.y * 1.4 + aHash.x * 3.14);
    float breezeB = cos(uTime * 0.62 - homePos.x * 1.3 + homePos.y * 2.2 + aHash.y * 4.2);
    float gustEnvelope = 0.72 + 0.28 * sin(uTime * 0.34 + homePos.x * 0.7);
    float ambientX = (breezeA * 0.012 + breezeB * 0.006) * gustEnvelope * canopySignal * motionRamp;
    float ambientY = (breezeB * 0.009 + sin(uTime * 1.15 + aHash.y * 6.2831) * 0.0045) * canopySignal * motionRamp;

    // Bioluminescent spore highlights (~4% of canopy particles pulse slowly like living spores)
    float isSpore = step(0.958, aHash.x) * canopySignal;
    float sporePulse = isSpore * (0.5 + 0.5 * sin(uTime * 1.7 + aHash.y * 18.84)) * motionRamp;

    // Traveling sunlight ripple across the canopy leaves
    float lightWave = 0.5 + 0.5 * sin(uTime * 0.55 - homePos.x * 1.25 + homePos.y * 0.85);
    float leafGlow = canopySignal * lightWave * 0.26 * motionRamp;

    float zLift =
      dispLen * 0.38 +
      sin(uTime * 1.9 + aHash.x * 6.2831) * (kinetic * 0.02 + canopySignal * 0.01 * motionRamp) +
      sporePulse * 0.024;
    vec3 worldPos = vec3(homePos + disp + vec2(ambientX, ambientY), zLift);

    vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float scatterGlowAlpha = kinetic * 0.62 * edgeMask;
    float idleShimmer = mix(1.0, 0.82 + 0.18 * sin(uTime * 1.35 + aHash.x * 12.566), canopySignal * motionRamp);
    vAlpha = clamp(
      max(baseVisibility * 0.96, scatterGlowAlpha) * edgeMask * idleShimmer + sporePulse * 0.35 * edgeMask,
      0.0,
      1.0
    );

    if (vAlpha <= 0.008) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }

    vec3 limeAccent = vec3(0.706, 0.933, 0.169);
    vec3 brightCanopy = mix(imgSample.rgb, limeAccent, leafGlow * 0.45 + sporePulse * 0.65);
    vec3 brightSpore = mix(brightCanopy, limeAccent, kinetic * 0.58);
    vec3 darkDustWake = mix(vec3(0.10, 0.16, 0.05), limeAccent, clamp(kinetic * 0.84, 0.0, 1.0));
    vColor = mix(darkDustWake, brightSpore, smoothstep(0.01, 0.07, luma));

    float depthScale = 1.0 / max(0.35, -mvPosition.z);
    float sizeFactor = mix(0.45, 1.08, smoothstep(0.0, 0.18, luma + kinetic * 0.55));
    float scatterPop = mix(1.0, 1.18, kinetic * (0.4 + 0.6 * aHash.y)) + sporePulse * 0.42;
    gl_PointSize = max(1.0, uBasePointSize * depthScale * sizeFactor * scatterPop);
  }
`;

const RENDER_FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.008) discard;

    vec2 c = gl_PointCoord - vec2(0.5);
    float r2 = dot(c, c);
    if (r2 > 0.25) discard;

    float circle = smoothstep(0.25, 0.02, r2);
    gl_FragColor = vec4(vColor, vAlpha * circle);
  }
`;

function computeImageWorldMetrics(viewportAspect) {
  const halfImgH =
    viewportAspect >= 1.2
      ? Math.max(1.0, viewportAspect / IMAGE_ASPECT)
      : Math.max(0.72, Math.min(1.0, viewportAspect / (IMAGE_ASPECT * 0.68)));
  const halfImgW = halfImgH * IMAGE_ASPECT;
  const offsetY = viewportAspect >= 1.2 ? 0.04 : 0.02;
  return { halfImgW, halfImgH, offsetY };
}

function createVerifiedRenderTarget(THREE, renderer, width, height) {
  const gl = renderer.getContext();
  const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;

  const candidateTypes = [];
  if (isWebGL2 && gl.getExtension('EXT_color_buffer_float')) {
    candidateTypes.push(THREE.FloatType);
  } else if (!isWebGL2 && gl.getExtension('OES_texture_float') && gl.getExtension('WEBGL_color_buffer_float')) {
    candidateTypes.push(THREE.FloatType);
  }

  if (isWebGL2 && gl.getExtension('EXT_color_buffer_half_float')) {
    candidateTypes.push(THREE.HalfFloatType);
  } else if (!isWebGL2 && gl.getExtension('OES_texture_half_float') && gl.getExtension('EXT_color_buffer_half_float')) {
    candidateTypes.push(THREE.HalfFloatType);
  }

  if (isWebGL2 && candidateTypes.includes(THREE.FloatType) && !candidateTypes.includes(THREE.HalfFloatType)) {
    candidateTypes.push(THREE.HalfFloatType);
  }

  for (const type of candidateTypes) {
    const rt = new THREE.WebGLRenderTarget(width, height, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      format: THREE.RGBAFormat,
      type,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false,
    });

    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    renderer.setRenderTarget(prevTarget);

    if (status === gl.FRAMEBUFFER_COMPLETE) {
      return rt;
    }
    rt.dispose();
  }

  return null;
}

export function ParticleScatterHero({ stageRef, onModeChange, showBackdrop = true }) {
  const containerRef = useRef(null);
  const [profile, setProfile] = useState(() => getParticleHeroProfile());
  const [canvasReady, setCanvasReady] = useState(false);

  useEffect(() => {
    onModeChange?.(profile.enabled && canvasReady ? { mode: 'particles', count: profile.cols * profile.rows } : { mode: 'still', count: 0 });
  }, [profile, canvasReady, onModeChange]);

  useEffect(() => {
    const syncProfile = () => {
      const next = getParticleHeroProfile();
      setProfile((prev) =>
        prev.enabled === next.enabled &&
        prev.cols === next.cols &&
        prev.rows === next.rows &&
        prev.maxDpr === next.maxDpr
          ? prev
          : next
      );
      if (!next.enabled) setCanvasReady(false);
    };

    const getWidthBucket = () => (window.innerWidth < 768 ? 0 : window.innerWidth < 1024 ? 1 : 2);
    let widthBucket = getWidthBucket();

    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let resizeTimer = null;
    const onResize = () => {
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        const nextBucket = getWidthBucket();
        if (nextBucket === widthBucket) return;
        widthBucket = nextBucket;
        syncProfile();
      }, 180);
    };

    mq?.addEventListener?.('change', syncProfile);
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      mq?.removeEventListener?.('change', syncProfile);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  useEffect(() => {
    if (!profile.enabled) return;
    const container = containerRef.current;
    const pointerHost = stageRef?.current || container;
    if (!container || !pointerHost) return;

    const gridCols = profile.cols;
    const gridRows = profile.rows;
    const particleCount = gridCols * gridRows;

    let disposed = false;
    let rafId = 0;
    let setupRafId = 0;
    let fadeRafId = 0;
    let resizeRafId = 0;
    let bloomTimer = null;
    let cleanupFns = [];
    let idleHandle = null;
    let idleTimer = null;

    const nextFrame = () =>
      new Promise((resolve) => {
        setupRafId = requestAnimationFrame(() => {
          setupRafId = 0;
          resolve();
        });
      });

    cleanupFns.push(() => {
      if (idleHandle !== null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleHandle);
      }
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      if (bloomTimer !== null) window.clearTimeout(bloomTimer);
      if (setupRafId) cancelAnimationFrame(setupRafId);
      if (fadeRafId) cancelAnimationFrame(fadeRafId);
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      idleHandle = null;
      idleTimer = null;
      bloomTimer = null;
      setupRafId = 0;
      fadeRafId = 0;
      resizeRafId = 0;
    });

    (async () => {
      // Wait for first paint before loading the tree-shaken Three.js module
      // so the still canopy backdrop paints immediately without contention.
      await nextFrame();
      if (disposed) return;

      await new Promise((resolve) => {
        if (typeof window.requestIdleCallback === 'function') {
          idleHandle = window.requestIdleCallback(() => resolve(), { timeout: 650 });
        } else {
          idleTimer = window.setTimeout(resolve, 180);
        }
      });
      idleHandle = null;
      idleTimer = null;
      if (disposed) return;

      const THREE = await import('../lib/threeScatter');
      if (disposed) return;

      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, profile.maxDpr);

      let renderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: false,
          alpha: true,
          powerPreference: 'high-performance',
          stencil: false,
          depth: false,
        });
      } catch {
        setProfile({ enabled: false, cols: 0, rows: 0, maxDpr: 1 });
        return;
      }

      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      renderer.setClearColor(0x070907, 0);
      renderer.domElement.className =
        'pointer-events-none absolute inset-0 z-[1] block h-full w-full opacity-0 transition-opacity duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)]';
      renderer.domElement.style.willChange = 'transform, opacity';
      renderer.domElement.setAttribute('aria-hidden', 'true');

      const rtA = createVerifiedRenderTarget(THREE, renderer, gridCols, gridRows);
      const rtB = rtA ? createVerifiedRenderTarget(THREE, renderer, gridCols, gridRows) : null;

      if (!rtA || !rtB) {
        rtA?.dispose();
        rtB?.dispose();
        renderer.dispose();
        setProfile({ enabled: false, cols: 0, rows: 0, maxDpr: 1 });
        return;
      }

      const loader = new THREE.TextureLoader();
      let heroTexture;
      try {
        heroTexture = await new Promise((resolve, reject) => {
          loader.load(HERO_IMAGE_SRC, resolve, undefined, reject);
        });
      } catch {
        rtA.dispose();
        rtB.dispose();
        renderer.dispose();
        setProfile({ enabled: false, cols: 0, rows: 0, maxDpr: 1 });
        return;
      }

      if (disposed) {
        heroTexture.dispose();
        rtA.dispose();
        rtB.dispose();
        renderer.dispose();
        return;
      }

      heroTexture.minFilter = THREE.LinearFilter;
      heroTexture.magFilter = THREE.LinearFilter;
      heroTexture.wrapS = THREE.ClampToEdgeWrapping;
      heroTexture.wrapT = THREE.ClampToEdgeWrapping;
      heroTexture.generateMipmaps = false;

      // Yield a frame before building FBO materials & 90k particle buffers so startup stays non-blocking
      await nextFrame();
      if (disposed) {
        heroTexture.dispose();
        rtA.dispose();
        rtB.dispose();
        renderer.dispose();
        return;
      }

      container.appendChild(renderer.domElement);

      const fov = 40;
      let aspect = width / height;
      const camZ = 1.0 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
      const camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, 20);
      camera.position.set(0, 0, camZ);

      const metrics = computeImageWorldMetrics(aspect);

      const simScene = new THREE.Scene();
      const simCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const simQuadGeo = new THREE.PlaneGeometry(2, 2);

      const initMat = new THREE.ShaderMaterial({
        vertexShader: SIM_VERTEX_SHADER,
        fragmentShader: INIT_FRAGMENT_SHADER,
      });

      const simMat = new THREE.ShaderMaterial({
        vertexShader: SIM_VERTEX_SHADER,
        fragmentShader: buildSimFragmentShader(gridCols, gridRows),
        uniforms: {
          uState: { value: rtA.texture },
          uImgHalfSize: { value: new THREE.Vector2(metrics.halfImgW, metrics.halfImgH) },
          uImgOffset: { value: new THREE.Vector2(0, metrics.offsetY) },
          uMouse: { value: new THREE.Vector2(0, 0) },
          uMouseVel: { value: new THREE.Vector2(0, 0) },
          uMouseActive: { value: 0 },
          uPulsePos: { value: new THREE.Vector2(0, 0) },
          uPulseStrength: { value: 0 },
          uDt: { value: 1 / 60 },
          uTime: { value: 0 },
        },
      });

      const simQuad = new THREE.Mesh(simQuadGeo, initMat);
      simScene.add(simQuad);

      renderer.setRenderTarget(rtA);
      renderer.render(simScene, simCamera);
      renderer.setRenderTarget(rtB);
      renderer.render(simScene, simCamera);
      renderer.setRenderTarget(null);
      simQuad.material = simMat;
      initMat.dispose();

      await nextFrame();
      if (disposed) {
        simQuadGeo.dispose();
        simMat.dispose();
        heroTexture.dispose();
        rtA.dispose();
        rtB.dispose();
        renderer.dispose();
        renderer.domElement.remove();
        return;
      }

      const renderScene = new THREE.Scene();
      const particleGeo = new THREE.BufferGeometry();
      const dummyPositions = new Float32Array(particleCount * 3);
      const refUvs = new Float32Array(particleCount * 2);
      const hashes = new Float32Array(particleCount * 2);

      let ptr2 = 0;
      for (let row = 0; row < gridRows; row++) {
        const v = (row + 0.5) / gridRows;
        for (let col = 0; col < gridCols; col++) {
          const u = (col + 0.5) / gridCols;
          refUvs[ptr2] = u;
          refUvs[ptr2 + 1] = v;
          hashes[ptr2] = Math.abs(Math.sin(col * 12.9898 + row * 78.233) * 43758.5453) % 1;
          hashes[ptr2 + 1] = Math.abs(Math.sin(col * 39.3468 + row * 11.135) * 24634.6345) % 1;
          ptr2 += 2;
        }
      }

      particleGeo.setAttribute('position', new THREE.BufferAttribute(dummyPositions, 3));
      particleGeo.setAttribute('aRefUv', new THREE.BufferAttribute(refUvs, 2));
      particleGeo.setAttribute('aHash', new THREE.BufferAttribute(hashes, 2));

      const computePointSize = (wPx, hPx, currentDpr, worldHalfH) => {
        const imgHeightPx = hPx * worldHalfH;
        const imgWidthPx = imgHeightPx * IMAGE_ASPECT;
        const cellPx = Math.max(imgWidthPx / gridCols, imgHeightPx / gridRows);
        return cellPx * currentDpr * 1.54 * camZ;
      };

      const renderMat = new THREE.ShaderMaterial({
        vertexShader: RENDER_VERTEX_SHADER,
        fragmentShader: RENDER_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.NormalBlending,
        uniforms: {
          uState: { value: rtA.texture },
          uImage: { value: heroTexture },
          uImgHalfSize: { value: new THREE.Vector2(metrics.halfImgW, metrics.halfImgH) },
          uImgOffset: { value: new THREE.Vector2(0, metrics.offsetY) },
          uBasePointSize: { value: computePointSize(width, height, dpr, metrics.halfImgH) },
          uTime: { value: 0 },
        },
      });

      const points = new THREE.Points(particleGeo, renderMat);
      points.frustumCulled = false;
      renderScene.add(points);

      // Yield before compiling particle shaders so the first frame doesn't stack on top of buffer creation
      await nextFrame();
      if (disposed) {
        particleGeo.dispose();
        simQuadGeo.dispose();
        simMat.dispose();
        renderMat.dispose();
        heroTexture.dispose();
        rtA.dispose();
        rtB.dispose();
        renderer.dispose();
        renderer.domElement.remove();
        return;
      }

      let readTarget = rtA;
      let writeTarget = rtB;
      let targetMouseX = 0;
      let targetMouseY = 0;
      let smoothMouseX = 0;
      let smoothMouseY = 0;
      let targetMouseActive = 0;
      let smoothMouseActive = 0;
      let pulseStrength = 0;
      let pulseX = 0;
      let pulseY = 0.05;
      let userInteracted = false;
      let lastMoveTs = performance.now();
      let lastAmbientGustTs = lastMoveTs;
      let simActiveUntil = lastMoveTs + 2600;
      let cachedRect = container.getBoundingClientRect();
      let rectDirty = false;
      let lastScrollTs = 0;
      let lastResumeTs = lastMoveTs;
      let isInViewport = true;
      let isLoopRunning = false;
      let contextLost = false;

      const startTime = performance.now();
      let prevTime = startTime;
      let warmupFrames = 0;
      let slowWindowSum = 0;
      let slowWindowCount = 0;
      let slowStrikes = 0;
      let hasMarkedReady = false;

      const refreshRect = () => {
        if (disposed) return;
        cachedRect = container.getBoundingClientRect();
        rectDirty = false;
      };

      const resetPerfMonitor = (nowTs = performance.now()) => {
        warmupFrames = 0;
        slowWindowSum = 0;
        slowWindowCount = 0;
        slowStrikes = 0;
        lastResumeTs = nowTs;
      };

      const onScrollRefresh = () => {
        if (disposed) return;
        lastScrollTs = performance.now();
        rectDirty = true;
      };

      const renderFrame = (now) => {
        if (disposed || contextLost) {
          isLoopRunning = false;
          return;
        }

        if (!isInViewport || document.hidden) {
          isLoopRunning = false;
          return;
        }

        const rawDtMs = now - prevTime;
        prevTime = now;

        // Exclude scroll compositing & resume transition bursts from sustained-FPS checks
        const isSettlingAfterScrollOrResume = now - lastScrollTs < 450 || now - lastResumeTs < 500;
        if (warmupFrames < 45) {
          warmupFrames += 1;
        } else if (isSettlingAfterScrollOrResume) {
          slowWindowSum = 0;
          slowWindowCount = 0;
        } else if (rawDtMs > 0 && rawDtMs < 250) {
          slowWindowSum += rawDtMs;
          slowWindowCount += 1;
          if (slowWindowCount >= 45) {
            const avgMs = slowWindowSum / slowWindowCount;
            slowWindowSum = 0;
            slowWindowCount = 0;
            const slowThresholdMs = gridCols > 240 ? 55 : 85;
            if (avgMs > slowThresholdMs) {
              slowStrikes += 1;
              if (slowStrikes >= 3) {
                isLoopRunning = false;
                setCanvasReady(false);
                if (gridCols > 240) {
                  // Step down to the lighter 32k tier before ever giving up on particles
                  setProfile({ enabled: true, cols: 240, rows: 135, maxDpr: 1.25 });
                } else {
                  setProfile({ enabled: false, cols: 0, rows: 0, maxDpr: 1 });
                }
                return;
              }
            } else {
              slowStrikes = 0;
            }
          }
        }

        const dt = Math.min(Math.max(rawDtMs / 1000, 1 / 144), 0.033);
        const elapsedSec = (now - startTime) * 0.001;

        const sinceLastInteraction = now - lastMoveTs;
        const activeTarget = targetMouseActive && sinceLastInteraction < 2000 ? 1.0 : targetMouseActive ? 0.25 : 0.0;
        smoothMouseActive += (activeTarget - smoothMouseActive) * Math.min(1, dt * 8.0);

        const prevSmoothX = smoothMouseX;
        const prevSmoothY = smoothMouseY;
        smoothMouseX += (targetMouseX - smoothMouseX) * Math.min(1, dt * 20.0);
        smoothMouseY += (targetMouseY - smoothMouseY) * Math.min(1, dt * 20.0);

        const vx = (smoothMouseX - prevSmoothX) / dt;
        const vy = (smoothMouseY - prevSmoothY) / dt;

        pulseStrength *= Math.pow(0.08, dt * 6.0);
        if (pulseStrength < 0.005) pulseStrength = 0;

        // Gentle autonomous canopy wind pulse when pointer is idle so the field keeps breathing
        if (now - lastMoveTs > 3800 && now - lastAmbientGustTs > 5200 && pulseStrength < 0.02) {
          lastAmbientGustTs = now;
          pulseX = Math.sin(elapsedSec * 0.65) * 0.55;
          pulseY = Math.cos(elapsedSec * 0.48) * 0.25 + 0.08;
          pulseStrength = 0.24;
          simActiveUntil = now + 2200;
        }

        const needsSimPass =
          now < simActiveUntil || smoothMouseActive > 0.005 || pulseStrength > 0.005;

        if (needsSimPass) {
          simMat.uniforms.uState.value = readTarget.texture;
          simMat.uniforms.uMouse.value.set(smoothMouseX, smoothMouseY);
          simMat.uniforms.uMouseVel.value.set(vx, vy);
          simMat.uniforms.uMouseActive.value = smoothMouseActive;
          simMat.uniforms.uPulsePos.value.set(pulseX, pulseY);
          simMat.uniforms.uPulseStrength.value = pulseStrength;
          simMat.uniforms.uDt.value = dt;
          simMat.uniforms.uTime.value = elapsedSec;

          renderer.setRenderTarget(writeTarget);
          renderer.render(simScene, simCamera);
          renderer.setRenderTarget(null);

          const tmp = readTarget;
          readTarget = writeTarget;
          writeTarget = tmp;
          renderMat.uniforms.uState.value = readTarget.texture;
        }

        renderMat.uniforms.uTime.value = elapsedSec;
        renderer.render(renderScene, camera);

        if (!hasMarkedReady) {
          hasMarkedReady = true;
          // Wait one compositor frame after painting frame 0 at opacity: 0 so the
          // CSS cross-dissolve always animates cleanly on reload instead of snapping.
          fadeRafId = requestAnimationFrame(() => {
            fadeRafId = 0;
            if (disposed || contextLost) return;
            renderer.domElement.style.opacity = '1';
            setCanvasReady(true);
            // Trigger the gentle opening ripple only after the cross-dissolve settles
            bloomTimer = window.setTimeout(() => {
              bloomTimer = null;
              if (disposed || contextLost || userInteracted) return;
              const ts = performance.now();
              pulseX = 0;
              pulseY = 0.05;
              pulseStrength = 0.28;
              simActiveUntil = Math.max(simActiveUntil, ts + 2200);
              wakeLoop();
            }, 920);
          });
        }

        rafId = requestAnimationFrame(renderFrame);
      };

      const wakeLoop = (isResume = false) => {
        if (disposed || contextLost || isLoopRunning || !isInViewport || document.hidden) return;
        isLoopRunning = true;
        const nowTs = performance.now();
        prevTime = nowTs;
        if (isResume) {
          resetPerfMonitor(nowTs);
          simActiveUntil = Math.max(simActiveUntil, nowTs + 1800);
        }
        rafId = requestAnimationFrame(renderFrame);
      };

      const toWorldCoords = (clientX, clientY) => {
        const rect = cachedRect;
        if (!rect || rect.width <= 0 || rect.height <= 0) return null;
        const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
        const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);
        return { x: ndcX * aspect, y: ndcY };
      };

      const ensureInViewportFromPointer = () => {
        if (isInViewport) return true;
        const rect = container.getBoundingClientRect();
        cachedRect = rect;
        rectDirty = false;
        if (rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight) {
          isInViewport = true;
          lastResumeTs = performance.now();
          return true;
        }
        return false;
      };

      const resolvePointerWorld = (e, forceRefresh = false) => {
        if (disposed || contextLost) return null;
        const wasVisible = isInViewport;
        if (!ensureInViewportFromPointer()) return null;
        const ts = performance.now();
        if (forceRefresh || rectDirty || ts - lastScrollTs < 180) {
          refreshRect();
        }
        const world = toWorldCoords(e.clientX, e.clientY);
        if (!world) return null;
        return { world, ts, resumed: !wasVisible };
      };

      const onPointerEnter = () => {
        if (disposed || contextLost) return;
        const wasVisible = isInViewport;
        ensureInViewportFromPointer();
        refreshRect();
        if (!wasVisible) wakeLoop(true);
      };

      const onPointerMove = (e) => {
        const resolved = resolvePointerWorld(e, false);
        if (!resolved) return;
        const { world, ts, resumed } = resolved;
        targetMouseX = world.x;
        targetMouseY = world.y;
        if (targetMouseActive === 0) {
          smoothMouseX = world.x;
          smoothMouseY = world.y;
        }
        targetMouseActive = 1;
        userInteracted = true;
        lastMoveTs = ts;
        simActiveUntil = ts + 2600;
        wakeLoop(resumed);
      };

      const onPointerDown = (e) => {
        const resolved = resolvePointerWorld(e, true);
        if (!resolved) return;
        const { world, ts, resumed } = resolved;
        targetMouseX = world.x;
        targetMouseY = world.y;
        smoothMouseX = world.x;
        smoothMouseY = world.y;
        targetMouseActive = 1;
        userInteracted = true;
        pulseX = world.x;
        pulseY = world.y;
        pulseStrength = 1.0;
        lastMoveTs = ts;
        simActiveUntil = ts + 2800;
        wakeLoop(resumed);
      };

      const onPointerLeave = () => {
        if (disposed || contextLost) return;
        targetMouseActive = 0;
        const ts = performance.now();
        lastMoveTs = ts;
        simActiveUntil = ts + 2400;
        wakeLoop();
      };

      pointerHost.addEventListener('pointerenter', onPointerEnter, { passive: true });
      pointerHost.addEventListener('pointermove', onPointerMove, { passive: true });
      pointerHost.addEventListener('pointerdown', onPointerDown, { passive: true });
      pointerHost.addEventListener('pointerleave', onPointerLeave, { passive: true });
      window.addEventListener('scroll', onScrollRefresh, { passive: true });

      const onResize = () => {
        if (disposed || contextLost || resizeRafId) return;
        resizeRafId = requestAnimationFrame(() => {
          resizeRafId = 0;
          if (disposed || contextLost) return;
          refreshRect();
          resetPerfMonitor();
          const nextW = Math.max(1, container.clientWidth);
          const nextH = Math.max(1, container.clientHeight);
          const nextDpr = Math.min(window.devicePixelRatio || 1, profile.maxDpr);
          aspect = nextW / nextH;
          camera.aspect = aspect;
          camera.updateProjectionMatrix();
          renderer.setPixelRatio(nextDpr);
          renderer.setSize(nextW, nextH, false);

          const nextMetrics = computeImageWorldMetrics(aspect);
          simMat.uniforms.uImgHalfSize.value.set(nextMetrics.halfImgW, nextMetrics.halfImgH);
          simMat.uniforms.uImgOffset.value.set(0, nextMetrics.offsetY);
          renderMat.uniforms.uImgHalfSize.value.set(nextMetrics.halfImgW, nextMetrics.halfImgH);
          renderMat.uniforms.uImgOffset.value.set(0, nextMetrics.offsetY);
          renderMat.uniforms.uBasePointSize.value = computePointSize(nextW, nextH, nextDpr, nextMetrics.halfImgH);
          renderer.render(renderScene, camera);
        });
      };

      const resizeObserver = new ResizeObserver(onResize);
      resizeObserver.observe(container);

      const intersectionObserver = new IntersectionObserver(
        (entries) => {
          const latestEntry = entries[entries.length - 1];
          const nextVisible = latestEntry ? latestEntry.isIntersecting : true;
          const wasVisible = isInViewport;
          isInViewport = nextVisible;
          if (!isInViewport) {
            targetMouseActive = 0;
            return;
          }
          refreshRect();
          if (!wasVisible && !contextLost) {
            renderer.render(renderScene, camera);
          }
          wakeLoop(!wasVisible);
        },
        { threshold: 0.01 }
      );
      intersectionObserver.observe(container);

      const onVisibilityChange = () => {
        if (!document.hidden && isInViewport && !contextLost) {
          refreshRect();
          renderer.render(renderScene, camera);
          wakeLoop(true);
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);

      const onContextLost = (e) => {
        e.preventDefault();
        contextLost = true;
        isLoopRunning = false;
        if (fadeRafId) {
          cancelAnimationFrame(fadeRafId);
          fadeRafId = 0;
        }
        if (bloomTimer !== null) {
          window.clearTimeout(bloomTimer);
          bloomTimer = null;
        }
        cancelAnimationFrame(rafId);
        renderer.domElement.style.opacity = '0';
        setCanvasReady(false);
      };

      const onContextRestored = () => {
        if (disposed) return;
        contextLost = false;
        setCanvasReady(false);
        setProfile((prev) => (prev.enabled ? { ...prev } : getParticleHeroProfile()));
      };

      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      cleanupFns = [
        () => pointerHost.removeEventListener('pointerenter', onPointerEnter),
        () => pointerHost.removeEventListener('pointermove', onPointerMove),
        () => pointerHost.removeEventListener('pointerdown', onPointerDown),
        () => pointerHost.removeEventListener('pointerleave', onPointerLeave),
        () => window.removeEventListener('scroll', onScrollRefresh),
        () => resizeObserver.disconnect(),
        () => intersectionObserver.disconnect(),
        () => document.removeEventListener('visibilitychange', onVisibilityChange),
        () => renderer.domElement.removeEventListener('webglcontextlost', onContextLost),
        () => renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored),
      ];

      // Initial paint + brief settle run
      wakeLoop();

      cleanupFns.push(() => {
        isLoopRunning = false;
        cancelAnimationFrame(rafId);
        particleGeo.dispose();
        simQuadGeo.dispose();
        simMat.dispose();
        renderMat.dispose();
        heroTexture.dispose();
        rtA.dispose();
        rtB.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      });
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      cleanupFns.forEach((fn) => fn());
    };
  }, [profile, stageRef]);

  const showLiveParticles = profile.enabled && canvasReady;

  return (
    <div
      ref={containerRef}
      className={`pointer-events-none absolute inset-0 overflow-hidden ${showBackdrop ? 'bg-[#070907]' : 'z-[1]'}`}
      aria-hidden="true"
    >
      {showBackdrop && <HeroStillBackdrop hideImage={showLiveParticles} />}
    </div>
  );
}
