/** Logika murni untuk mockup siap cetak: profil produk, tata letak, dan pengecekan file. */

export type MockupKind = 'banner' | 'poster' | 'card' | 'sticker' | 'shirt' | 'xbanner';
export type MockupAnim = 'jatuh' | 'gulung' | 'zoom' | 'putar' | 'diam';
export type MockupEase = 'halus' | 'memantul' | 'elastis' | 'cepat';
export type MockupScene = 'dinding' | 'meja' | 'polos';

export interface MockupProfile {
  kind: MockupKind;
  /** Ukuran standar (lebar × tinggi, cm). Pelanggan tetap bisa mengubahnya. */
  presets: ReadonlyArray<readonly [number, number]>;
  /** Batas dpi efektif: minimum (cukup untuk jarak pandang) dan ideal. */
  dpiMin: number;
  dpiIdeal: number;
}

const LARGE_FORMAT: Pick<MockupProfile, 'dpiMin' | 'dpiIdeal'> = { dpiMin: 30, dpiIdeal: 50 };
const PRINT_FORMAT: Pick<MockupProfile, 'dpiMin' | 'dpiIdeal'> = { dpiMin: 150, dpiIdeal: 300 };

/** Profil untuk semua layanan siap cetak (requires_file), dikunci per id layanan. */
export const MOCKUP_PROFILES: Record<string, MockupProfile> = {
  'spanduk-flexi': {
    kind: 'banner',
    presets: [
      [300, 100],
      [300, 200],
      [400, 200],
    ],
    ...LARGE_FORMAT,
  },
  'x-banner': {
    kind: 'xbanner',
    presets: [
      [60, 160],
      [80, 180],
    ],
    ...LARGE_FORMAT,
  },
  'poster-a3': { kind: 'poster', presets: [[32.9, 48.3]], ...PRINT_FORMAT },
  'poster-a2': { kind: 'poster', presets: [[42, 59.4]], ...PRINT_FORMAT },
  'kartu-nama': { kind: 'card', presets: [[9, 5.5]], ...PRINT_FORMAT },
  'kartu-pos': { kind: 'card', presets: [[10, 15]], ...PRINT_FORMAT },
  'stiker-vinyl': {
    kind: 'sticker',
    presets: [
      [32.9, 48.3],
      [21, 29.7],
    ],
    ...PRINT_FORMAT,
  },
  'stiker-label': {
    kind: 'sticker',
    presets: [
      [5, 5],
      [7, 5],
      [10, 10],
    ],
    ...PRINT_FORMAT,
  },
  'kaos-dtf': {
    kind: 'shirt',
    presets: [
      [20, 25],
      [28, 35],
    ],
    ...PRINT_FORMAT,
  },
};

const FALLBACK_PROFILE: MockupProfile = {
  kind: 'poster',
  presets: [[30, 40]],
  ...PRINT_FORMAT,
};

export function mockupProfileFor(serviceId: string): MockupProfile {
  return MOCKUP_PROFILES[serviceId] ?? FALLBACK_PROFILE;
}

export const MOCKUP_ANIMATIONS: ReadonlyArray<{ key: MockupAnim; label: string }> = [
  { key: 'jatuh', label: 'Jatuh' },
  { key: 'gulung', label: 'Gulung' },
  { key: 'zoom', label: 'Zoom' },
  { key: 'putar', label: 'Putar 3D' },
  { key: 'diam', label: 'Tanpa animasi' },
];

/** Nilai easing GSAP untuk setiap pilihan di panel. */
export const MOCKUP_EASES: Record<MockupEase, { label: string; gsap: string }> = {
  halus: { label: 'Halus', gsap: 'power3.out' },
  memantul: { label: 'Memantul', gsap: 'back.out(1.6)' },
  elastis: { label: 'Elastis', gsap: 'elastic.out(1, 0.45)' },
  cepat: { label: 'Cepat', gsap: 'expo.out' },
};

export const MOCKUP_SCENES: ReadonlyArray<{ key: MockupScene; label: string }> = [
  { key: 'dinding', label: 'Dinding' },
  { key: 'meja', label: 'Meja' },
  { key: 'polos', label: 'Polos' },
];

export const MOCKUP_SPEEDS = [0.5, 1, 1.5, 2] as const;

/** Lebar:tinggi kaos (siluet SVG 200 × 220). */
export const SHIRT_RATIO = 200 / 220;

/** Ukuran terbesar kotak yang muat di dalam kotak (lebar, tinggi) dengan rasio tetap. */
export function fitBox(
  boxW: number,
  boxH: number,
  ratio: number,
): { w: number; h: number } {
  if (!(boxW > 0) || !(boxH > 0) || !(ratio > 0) || !Number.isFinite(ratio)) {
    return { w: 0, h: 0 };
  }
  if (boxW / boxH > ratio) {
    return { w: boxH * ratio, h: boxH };
  }
  return { w: boxW, h: boxW / ratio };
}

export interface MockupLayout {
  /** Ukuran seluruh objek (termasuk bingkai, tiang, atau siluet kaos). */
  outerW: number;
  outerH: number;
  /** Posisi dan ukuran area desain di dalam objek. */
  artX: number;
  artY: number;
  artW: number;
  artH: number;
}

/** Hitung tata letak objek mockup agar pas di dalam stage tanpa terpotong. */
export function layoutMockup(
  kind: MockupKind,
  stageW: number,
  stageH: number,
  ratio: number,
): MockupLayout {
  if (kind === 'shirt') {
    const shirt = fitBox(stageW * 0.86, stageH * 0.92, SHIRT_RATIO);
    const art = fitBox(shirt.w * 0.44, shirt.h * 0.36, ratio);
    return {
      outerW: shirt.w,
      outerH: shirt.h,
      artX: (shirt.w - art.w) / 2,
      artY: shirt.h * 0.2,
      artW: art.w,
      artH: art.h,
    };
  }

  if (kind === 'xbanner') {
    const art = fitBox(stageW * 0.5, stageH * 0.62, ratio);
    const pole = art.h * 0.36;
    return {
      outerW: art.w,
      outerH: art.h + pole,
      artX: 0,
      artY: 0,
      artW: art.w,
      artH: art.h,
    };
  }

  if (kind === 'poster') {
    const art = fitBox(stageW * 0.7, stageH * 0.78, ratio);
    const frame = art.w * 0.05;
    return {
      outerW: art.w + frame * 2,
      outerH: art.h + frame * 2,
      artX: frame,
      artY: frame,
      artW: art.w,
      artH: art.h,
    };
  }

  if (kind === 'sticker') {
    const art = fitBox(stageW * 0.66, stageH * 0.74, ratio);
    const border = art.w * 0.05;
    return {
      outerW: art.w + border * 2,
      outerH: art.h + border * 2,
      artX: border,
      artY: border,
      artW: art.w,
      artH: art.h,
    };
  }

  // banner dan card: kertas atau kain tanpa bingkai.
  const art = fitBox(stageW * 0.72, stageH * 0.7, ratio);
  return { outerW: art.w, outerH: art.h, artX: 0, artY: 0, artW: art.w, artH: art.h };
}

export interface ArtworkCheckInput {
  pxW: number;
  pxH: number;
  widthCm: number;
  heightCm: number;
  profile: Pick<MockupProfile, 'dpiMin' | 'dpiIdeal'>;
}

export interface ArtworkCheck {
  /** Persentase sisi file yang terpotong jika dipas penuh ke ukuran cetak (0 = pas). */
  cropPct: number;
  /** Resolusi efektif (dpi) pada sisi yang paling rendah. */
  dpi: number;
  level: 'baik' | 'cukup' | 'rendah';
}

const CM_PER_INCH = 2.54;

export function artworkCheck(input: ArtworkCheckInput): ArtworkCheck {
  const { pxW, pxH, widthCm, heightCm, profile } = input;
  const rFile = pxW / pxH;
  const rTarget = widthCm / heightCm;
  const cropPct = Math.round((1 - Math.min(rFile, rTarget) / Math.max(rFile, rTarget)) * 100);
  const dpi = Math.round(
    Math.min(pxW / (widthCm / CM_PER_INCH), pxH / (heightCm / CM_PER_INCH)),
  );
  const level = dpi >= profile.dpiIdeal ? 'baik' : dpi >= profile.dpiMin ? 'cukup' : 'rendah';
  return { cropPct, dpi, level };
}

/** Format cm untuk tampilan: koma desimal Indonesia, tanpa nol di belakang. */
export function formatCm(n: number): string {
  if (!Number.isFinite(n)) return '-';
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',');
}
