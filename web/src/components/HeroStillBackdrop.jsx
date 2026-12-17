import { AmbientCanopyField } from './AmbientCanopyField';

export const HERO_IMAGE_SRC = '/hero-canopy.webp';

export function HeroStillBackdrop({ hideImage = false }) {
  return (
    <>
      <img
        src={HERO_IMAGE_SRC}
        alt=""
        width={1376}
        height={768}
        decoding="sync"
        fetchPriority="high"
        className={`absolute inset-0 z-0 h-full w-full object-cover object-[50%_46%] transition-opacity duration-700 ${
          hideImage ? 'opacity-0' : 'hero-still-breath opacity-100'
        }`}
      />
      {/* Living bioluminescent ambient canopy glow across both WebGL and still backdrop */}
      <div
        className="verdant-aura-breathe pointer-events-none absolute inset-x-0 top-10 z-[1] h-[460px]"
        style={{
          background:
            'radial-gradient(ellipse 62% 52% at 50% 34%, rgba(198, 250, 50, 0.09) 0%, rgba(110, 148, 28, 0.04) 48%, rgba(8, 10, 7, 0) 78%)',
        }}
      />
      {!hideImage && (
        <div className="pointer-events-none absolute inset-0 z-[1] opacity-75">
          <AmbientCanopyField density={34} />
        </div>
      )}
      {/* Controlled dark scrim behind headline & CTAs for crisp WCAG contrast */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-[2] h-[420px]"
        style={{
          background:
            'radial-gradient(ellipse 74% 88% at 50% 24%, rgba(8, 10, 7, 0.78) 0%, rgba(8, 10, 7, 0.42) 56%, rgba(8, 10, 7, 0) 100%)',
        }}
      />
      {/* Subtle bottom edge blend into #080A07 */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-28 bg-gradient-to-b from-transparent to-[#080A07]" />
    </>
  );
}
