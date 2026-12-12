export const HERO_IMAGE_SRC = '/hero-canopy.webp';

export function HeroStillBackdrop({ hideImage = false }) {
  return (
    <>
      <img
        src={HERO_IMAGE_SRC}
        alt=""
        width={1376}
        height={768}
        decoding="async"
        fetchPriority="high"
        className={`absolute inset-0 z-0 h-full w-full object-cover object-[50%_46%] transition-opacity duration-500 ${
          hideImage ? 'opacity-0' : 'opacity-100'
        }`}
      />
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
