/**
 * Dekorasi hero berbasis SVG. Murni aria-hidden: tidak mengulang teks, tidak
 * menyimpan data, dan tidak boleh mengubah makna halaman.
 */
export function HeroMotionArt() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      data-motion="hero-art"
      viewBox="0 0 520 420"
      fill="none"
      className="pointer-events-none absolute -right-10 top-4 hidden h-[420px] w-[520px] text-accent opacity-60 lg:block"
    >
      <path
        data-motion="orbit-path"
        id="hero-orbit-path"
        d="M64 252 C64 142 150 62 260 62 C380 62 456 136 456 224 C456 318 372 374 268 374 C156 374 64 330 64 252"
        stroke="currentColor"
        strokeOpacity="0.16"
        strokeWidth="1"
      />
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
      <circle data-motion="orbit" r="4" fill="currentColor" fillOpacity="0.85" />
    </svg>
  );
}
