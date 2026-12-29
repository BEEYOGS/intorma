import React from 'react';

/**
 * Logo resmi in.torma langsung dari aset vektor asli (/int.svg & /int-dark.svg).
 * Aplikasi sepenuhnya gelap (Obsidian Geist Nyx v2):
 * - Default / varian gelap -> /int.svg (putih)
 * - Varian terang (mis. kertas nota) -> /int-dark.svg (#111111)
 *
 * `width`/`height` intrinsik WAJIB ada. Tanpa itu, bitmap SVG dirender dengan
 * lebar intrinsiknya dan `w-auto` (width:auto) mengambil lebar itu — pernah
 * terukur di viewport 534px: logo melar sampai 1142px dan seluruh halaman bisa
 * digeser mendatar. Dengan atribut intrinsik, CSS `h-5`/`h-6` + `w-auto`
 * mempertahankan rasio aspek dan lebarnya ikut mengecil.
 *
 * Angka di bawah adalah `viewBox` asli dari public/int.svg, dibulatkan ke
 * piksel. Bukan karangan: berkas SVG itu berukuran "11.811in x 2.54488in"
 * (rasio 4.64108); 1134/244 = 4.64754, jadi rasio ini dijaga oleh
 * `src/lib/a11y-focus.test.ts`.
 */
const RASIO_LEBAR = 11811;
const RASIO_TINGGI = 2545;

export function BrandLogo({
  className = 'h-6 w-auto',
  variant = 'auto',
}: {
  className?: string;
  variant?: 'auto' | 'dark' | 'light';
}) {
  const src = variant === 'light' ? '/int-dark.svg' : '/int.svg';

  return (
    <img
      src={src}
      alt="in.torma"
      width={RASIO_LEBAR}
      height={RASIO_TINGGI}
      className={`block select-none object-contain ${className}`}
      draggable={false}
    />
  );
}
