import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AmbientCanopyField } from './AmbientCanopyField';

export const HERO_IMAGE_SRC = '/hero-canopy.webp';

export function HeroStillBackdrop({ hideImage = false }) {
  const imgRef = useRef(null);
  const [imgReady, setImgReady] = useState(false);
  const [mountAmbient, setMountAmbient] = useState(!hideImage);
  const [pauseDrift, setPauseDrift] = useState(false);

  // Skip the fade-in delay when the hero image is already decoded in cache.
  useLayoutEffect(() => {
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setImgReady(true);
    }
  }, []);

  // Keep the ambient mote canvas and drift animation alive through the full
  // 900ms cross-dissolve so neither vanishes or snaps back mid-fade.
  useEffect(() => {
    if (!hideImage) {
      setMountAmbient(true);
      setPauseDrift(false);
      return undefined;
    }
    const timerId = window.setTimeout(() => {
      setMountAmbient(false);
      setPauseDrift(true);
    }, 950);
    return () => window.clearTimeout(timerId);
  }, [hideImage]);

  return (
    <>
      <img
        ref={imgRef}
        src={HERO_IMAGE_SRC}
        alt=""
        width={1376}
        height={768}
        decoding="async"
        fetchPriority="high"
        onLoad={() => setImgReady(true)}
        style={{ animationPlayState: pauseDrift ? 'paused' : undefined }}
        className={`hero-still-breath absolute inset-0 z-0 h-full w-full object-cover object-[50%_46%] transition-opacity duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          !hideImage && imgReady ? 'opacity-100' : 'opacity-0'
        }`}
      />
      {/* Living bioluminescent ambient canopy glow across both WebGL and still backdrop */}
      <div
        className="verdant-aura-breathe pointer-events-none absolute inset-x-0 top-10 z-[1] h-[460px]"
        style={{
          background:
            'radial-gradient(ellipse 62% 52% at 50% 34%, rgba(180, 238, 43, 0.09) 0%, rgba(95, 135, 22, 0.04) 48%, rgba(7, 9, 7, 0) 78%)',
        }}
      />
      {mountAmbient && (
        <div
          className={`pointer-events-none absolute inset-0 z-[1] transition-opacity duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
            hideImage ? 'opacity-0' : 'opacity-75'
          }`}
        >
          <AmbientCanopyField density={34} />
        </div>
      )}
      {/* Controlled dark scrim behind headline & CTAs for crisp WCAG contrast */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-[2] h-[420px]"
        style={{
          background:
            'radial-gradient(ellipse 74% 88% at 50% 24%, rgba(7, 9, 7, 0.78) 0%, rgba(7, 9, 7, 0.42) 56%, rgba(7, 9, 7, 0) 100%)',
        }}
      />
      {/* Subtle bottom edge blend into #070907 */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-28 bg-gradient-to-b from-transparent to-[#070907]" />
    </>
  );
}
