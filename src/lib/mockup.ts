/** Logika murni untuk mockup siap cetak: profil produk, tata letak, dan pengecekan file. */

export type MockupKind = 'banner' | 'poster' | 'card' | 'sticker' | 'shirt' | 'xbanner' | 'idcard';
/** Jenis objek yang digambar dengan kotak (kaos punya geometri sendiri). */
export type BoxMockupKind = Exclude<MockupKind, 'shirt'>;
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
      [80, 200],
      [100, 300],
      [100, 500],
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
  'poster-a3': { kind: 'poster', presets: [[29.7, 42]], ...PRINT_FORMAT },
  'poster-a2': { kind: 'poster', presets: [[42, 59.4]], ...PRINT_FORMAT },
  'kartu-nama': { kind: 'card', presets: [[9, 5.5]], ...PRINT_FORMAT },
  'kartu-pos': { kind: 'card', presets: [[10, 15]], ...PRINT_FORMAT },
  // CR80 standar industri: 85,6 × 54 mm, sudut membulat, tebal 0,76 mm.
  'id-card': { kind: 'idcard', presets: [[8.6, 5.4]], ...PRINT_FORMAT },
  'stiker-vinyl': {
    kind: 'sticker',
    presets: [
      [15, 15],
      [21, 29.7],
    ],
    ...PRINT_FORMAT,
  },
  'stiker-label': {
    kind: 'sticker',
    presets: [
      [5, 5],
      [7.5, 7.5],
      [9, 5],
    ],
    ...PRINT_FORMAT,
  },
  'kaos-dtf': {
    kind: 'shirt',
    // Ukuran M depan. Kaos memakai area cetak dari pilihan ukuran dan posisi.
    presets: [[25.4, 33]],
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

/* ---------- Penempatan desain di area cetak ---------- */

export type ArtFit = 'cover' | 'contain';

export interface ArtPlacement {
  /** Geser horizontal dalam persen lebar area cetak. */
  xPct: number;
  /** Geser vertikal dalam persen tinggi area cetak (positif = ke bawah di layar). */
  yPct: number;
  /** Perbesaran terhadap area cetak, 1 = pas. */
  scale: number;
  /** Rotasi derajat, searah jarum jam. */
  rotation: number;
  /** cover = penuhi area (bisa terpotong), contain = seluruh desain terlihat. */
  fit: ArtFit;
}

export const ART_PLACEMENT_LIMIT = 90;
export const ART_SCALE_MIN = 0.3;
export const ART_SCALE_MAX = 2.5;

export const DEFAULT_ART_PLACEMENT: ArtPlacement = {
  xPct: 0,
  yPct: 0,
  scale: 1,
  rotation: 0,
  fit: 'cover',
};

/** Bersihkan nilai dari slider/drag agar selalu masuk akal, tanpa pernah NaN. */
export function normalizeArtPlacement(input?: Partial<ArtPlacement> | null): ArtPlacement {
  const num = (value: unknown, min: number, max: number, fallback: number): number => {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  return {
    xPct: num(input?.xPct, -ART_PLACEMENT_LIMIT, ART_PLACEMENT_LIMIT, 0),
    yPct: num(input?.yPct, -ART_PLACEMENT_LIMIT, ART_PLACEMENT_LIMIT, 0),
    scale: num(input?.scale, ART_SCALE_MIN, ART_SCALE_MAX, 1),
    rotation: num(input?.rotation, -180, 180, 0),
    fit: input?.fit === 'contain' ? 'contain' : 'cover',
  };
}

/** Geser desain dari posisi sekarang, tetap di dalam batas aman. */
export function nudgeArtPlacement(
  current: ArtPlacement,
  dxPct: number,
  dyPct: number,
): ArtPlacement {
  const base = normalizeArtPlacement(current);
  return normalizeArtPlacement({ ...base, xPct: base.xPct + dxPct, yPct: base.yPct + dyPct });
}

/** Transformasi CSS yang sama dengan urutan rotasi di shader 3D. */
export function artPlacementTransform(placement: ArtPlacement): string {
  const p = normalizeArtPlacement(placement);
  return `translate(${p.xPct}%, ${p.yPct}%) rotate(${p.rotation}deg) scale(${p.scale})`;
}

/* ---------- Finishing permukaan (pratinjau visual) ---------- */

export type MockupFinish = 'matte' | 'satin' | 'glossy';

export const MOCKUP_FINISHES: ReadonlyArray<{
  key: MockupFinish;
  label: string;
  hint: string;
}> = [
  { key: 'matte', label: 'Matte', hint: 'Permukaan doff, nyaman untuk teks kecil.' },
  { key: 'satin', label: 'Satin', hint: 'Sedikit memantul, warna tetap dalam.' },
  { key: 'glossy', label: 'Glossy', hint: 'Mengkilap, kontras tinggi untuk grafis.' },
];

export const MOCKUP_FINISH_LOOK: Record<
  MockupFinish,
  { roughness: number; metalness: number; envMapIntensity: number; sheen: number }
> = {
  matte: { roughness: 0.9, metalness: 0, envMapIntensity: 0.45, sheen: 0.15 },
  satin: { roughness: 0.55, metalness: 0.03, envMapIntensity: 0.8, sheen: 0.3 },
  glossy: { roughness: 0.22, metalness: 0.06, envMapIntensity: 1.15, sheen: 0.5 },
};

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
  kind: BoxMockupKind,
  stageW: number,
  stageH: number,
  ratio: number,
): MockupLayout {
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

  if (kind === 'idcard') {
    // CR80: desain full-bleed, sudut kartu membulat seperti blanko PVC/PET.
    const card = fitBox(stageW * 0.68, stageH * 0.68, ratio);
    return {
      outerW: card.w,
      outerH: card.h,
      artX: 0,
      artY: 0,
      artW: card.w,
      artH: card.h,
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

/* ---------- Kaos ---------- */

export type ShirtView = 'depan' | 'belakang';

export interface ShirtFit {
  /** Kode ukuran kaos dari katalog (s, m, l, xl, xxl, xxxl). */
  size: string;
  view: ShirtView;
  /** Jenis oversized: badan lebih lebar dan sedikit lebih panjang. */
  oversized?: boolean;
  /** Area desain yang dipilih, cm. */
  artWCm: number;
  artHCm: number;
}

/** Ukuran dewasa: lebar dada (LD) dan panjang badan (PJ), cm. */
const SHIRT_SIZES: Record<string, { lebarDadaCm: number; panjangCm: number }> = {
  s: { lebarDadaCm: 46, panjangCm: 68 },
  m: { lebarDadaCm: 48, panjangCm: 70 },
  l: { lebarDadaCm: 50, panjangCm: 72 },
  xl: { lebarDadaCm: 52, panjangCm: 74 },
  xxl: { lebarDadaCm: 54, panjangCm: 76 },
  xxxl: { lebarDadaCm: 57, panjangCm: 78 },
};

/** Area cetak DTF maksimum (lebar × tinggi, inci) per ukuran. Rentang sumber: 10–12 in depan, 11–14 in belakang. */
const SHIRT_PRINT_IN: Record<ShirtView, Record<string, readonly [number, number]>> = {
  depan: {
    s: [10, 13],
    m: [10, 13],
    l: [11, 14],
    xl: [11, 14],
    xxl: [12, 15],
    xxxl: [12, 15],
  },
  belakang: {
    s: [11, 14],
    m: [11, 14],
    l: [11, 14],
    xl: [11, 14],
    xxl: [12, 14],
    xxxl: [12, 14],
  },
};

/** Jarak batas bawah kerah ke area cetak: sekitar 3–5 in di depan, 1–2 in di belakang. */
const SHIRT_GAP_IN: Record<ShirtView, number> = { depan: 3.5, belakang: 2 };

/** Pengali ukuran untuk kaos oversized (acuan, bukan standar pabrik). */
const SHIRT_OVERSIZED = { lebar: 1.1, panjang: 1.04 };

/** Warna tampilan kaos per kode warna katalog. */
export const SHIRT_COLOR_HEX: Record<string, string> = {
  putih: '#f4f4f5',
  hitam: '#18181b',
  navy: '#1e3a5f',
  abu: '#9ca3af',
  maroon: '#6b1d2a',
};

/**
 * Siluet SVG kaos (viewBox 200 × 220). Lebar dada = x 34–166 (132 satuan),
 * panjang badan = y 12–214 (202 satuan), dan batas bawah kerah di y 22.
 */
const SHIRT_VIEWBOX = { w: 200, h: 220 };
const SHIRT_CHEST_UNITS = 132;
const SHIRT_LENGTH_UNITS = 202;
const SHIRT_COLLAR_UNIT_Y = 22;
/** Hem bawah siluet (y = 214 pada viewBox). */
const SHIRT_HEM_UNIT_Y = 214;

function shirtSpec(size: string, oversized = false): { lebarDadaCm: number; panjangCm: number } {
  const base = SHIRT_SIZES[size] ?? SHIRT_SIZES.m;
  if (!oversized) return base;
  return {
    lebarDadaCm: round1(base.lebarDadaCm * SHIRT_OVERSIZED.lebar),
    panjangCm: round1(base.panjangCm * SHIRT_OVERSIZED.panjang),
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Area cetak maksimum (cm) untuk ukuran dan tampak kaos. */
export function shirtPrintAreaCm(size: string, view: ShirtView): { w: number; h: number } {
  const [wIn, hIn] = SHIRT_PRINT_IN[view][size] ?? SHIRT_PRINT_IN[view].m;
  return { w: round1(wIn * CM_PER_INCH), h: round1(hIn * CM_PER_INCH) };
}

/**
 * Skala tetap (px per cm) untuk semua ukuran, dihitung dari kaos terbesar.
 * Dengan skala ini, kaos S terlihat lebih kecil dari XXXL.
 */
function shirtPxPerCm(stageW: number, stageH: number): number {
  const sizes = Object.values(SHIRT_SIZES);
  // Skala memakai ukuran oversized terbesar, agar mengganti jenis tidak mengubah skala tampilan.
  const maxW = Math.max(...sizes.map((s) => (SHIRT_VIEWBOX.w * s.lebarDadaCm * SHIRT_OVERSIZED.lebar) / SHIRT_CHEST_UNITS));
  const maxH = Math.max(...sizes.map((s) => (SHIRT_VIEWBOX.h * s.panjangCm * SHIRT_OVERSIZED.panjang) / SHIRT_LENGTH_UNITS));
  return Math.min((stageW * 0.86) / maxW, (stageH * 0.92) / maxH);
}

/** Ukuran kaos dalam cm untuk model 3D: skala per satuan siluet dan posisi area cetak dari hem bawah. */
export function shirtModelCm(size: string, view: ShirtView, oversized = false) {
  const spec = shirtSpec(size, oversized);
  const cmPerX = spec.lebarDadaCm / SHIRT_CHEST_UNITS;
  const cmPerY = spec.panjangCm / SHIRT_LENGTH_UNITS;
  const gapCm = SHIRT_GAP_IN[view] * CM_PER_INCH;
  return {
    lebarDadaCm: spec.lebarDadaCm,
    panjangCm: spec.panjangCm,
    cmPerX,
    cmPerY,
    /** Batas atas area cetak diukur dari hem bawah, cm. */
    artTopDariHemCm: (SHIRT_HEM_UNIT_Y - SHIRT_COLLAR_UNIT_Y) * cmPerY - gapCm,
  };
}

/** Tata letak kaos: siluet sesuai LD/PJ, desain diletakkan di bawah kerah. */
export function shirtLayout(stageW: number, stageH: number, fit: ShirtFit): MockupLayout {
  const spec = shirtSpec(fit.size, fit.oversized);
  const k = shirtPxPerCm(stageW, stageH);
  const cmPerX = spec.lebarDadaCm / SHIRT_CHEST_UNITS;
  const cmPerY = spec.panjangCm / SHIRT_LENGTH_UNITS;
  const outerW = SHIRT_VIEWBOX.w * cmPerX * k;
  const outerH = SHIRT_VIEWBOX.h * cmPerY * k;
  const artTopCm = SHIRT_COLLAR_UNIT_Y * cmPerY + SHIRT_GAP_IN[fit.view] * CM_PER_INCH;
  const artW = fit.artWCm * k;
  const artH = fit.artHCm * k;
  return {
    outerW,
    outerH,
    artX: (outerW - artW) / 2,
    artY: artTopCm * k,
    artW,
    artH,
  };
}
