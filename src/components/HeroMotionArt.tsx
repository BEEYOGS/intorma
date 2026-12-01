/**
 * Dekorasi hero berbasis SVG. Murni aria-hidden: tidak mengulang teks, tidak
 * menyimpan data, dan tidak boleh mengubah makna halaman.
 *
 * Bentuk besar memakai MorphSVG, garis memakai DrawSVG, satu titik mengikuti
 * MotionPath, dan potongan kertas kecil memakai Physics2D. Semua efek dimatikan
 * oleh MotionEffects saat prefers-reduced-motion aktif.
 */
export function HeroMotionArt() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      data-motion="hero-art"
      viewBox="0 0 560 460"
      fill="none"
      className="pointer-events-none absolute -right-16 top-0 hidden h-[460px] w-[560px] text-accent opacity-60 lg:block"
    >
      <path
        data-motion="morph"
        d="M360 110 C420 118 470 168 462 230 C454 292 400 332 336 322 C272 312 232 264 238 202 C244 140 300 102 360 110 Z"
        fill="currentColor"
        fillOpacity="0.08"
        stroke="currentColor"
        strokeOpacity="0.18"
        strokeWidth="1"
      />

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

      <g data-motion="paper" transform="translate(392 164) rotate(-14)">
        <rect width="34" height="44" rx="2" fill="currentColor" fillOpacity="0.08" stroke="currentColor" strokeOpacity="0.22" />
        <path d="M8 14 H26 M8 21 H22 M8 28 H18" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1" />
      </g>
      <g data-motion="paper" transform="translate(456 286) rotate(9)">
        <rect width="28" height="38" rx="2" fill="currentColor" fillOpacity="0.06" stroke="currentColor" strokeOpacity="0.18" />
        <path d="M7 13 H21 M7 20 H17" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1" />
      </g>
      <g data-motion="physics" transform="translate(470 104)">
        <rect width="18" height="18" rx="2" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeOpacity="0.25" />
      </g>

      <circle data-motion="orbit" r="4" fill="currentColor" fillOpacity="0.85" />
    </svg>
  );
}