/**
 * Dekorasi hero berbasis SVG. Murni aria-hidden.
 *
 * Hanya garis yang tergambar (DrawSVG) sebagai aksen ringan. Tidak ada animasi
 * berulang atau fisika dekoratif agar motion tetap purposeful.
 */
export function HeroMotionArt() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      data-motion="hero-art"
      viewBox="0 0 520 420"
      fill="none"
      className="pointer-events-none absolute -right-10 top-4 hidden h-[420px] w-[520px] text-accent opacity-50 lg:block"
    >
      <path
        data-motion="draw"
        d="M112 300 L112 118 L300 118"
        stroke="currentColor"
        strokeOpacity="0.34"
        strokeWidth="1.25"
        strokeLinecap="square"
      />
      <path
        data-motion="draw"
        d="M300 118 L408 226 L300 334 L112 334"
        stroke="currentColor"
        strokeOpacity="0.26"
        strokeWidth="1.25"
        strokeLinecap="square"
      />
      <path
        data-motion="draw"
        d="M180 226 H440"
        stroke="currentColor"
        strokeOpacity="0.22"
        strokeWidth="1"
        strokeLinecap="square"
      />
    </svg>
  );
}