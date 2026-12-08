/**
 * Alat bantu desainer & operator cetak (spesifikasi internal §5.1).
 * Semua perhitungan murni di sini: tidak menyentuh jaringan, jadi bisa dipakai
 * di halaman admin, diuji unit, dan nanti dipakai ulang oleh server bila perlu.
 */

export type LengthUnit = 'mm' | 'cm' | 'm' | 'in';

export const LENGTH_UNITS: ReadonlyArray<{ value: LengthUnit; label: string; toMm: number }> = [
  { value: 'mm', label: 'Milimeter (mm)', toMm: 1 },
  { value: 'cm', label: 'Sentimeter (cm)', toMm: 10 },
  { value: 'm', label: 'Meter (m)', toMm: 1000 },
  { value: 'in', label: 'Inci (in)', toMm: 25.4 },
];

export const DPI_PRESETS = [72, 150, 300] as const;

/** Batas aman agar input aneh tidak menghasilkan angka tak terbatas. */
export const MAX_LENGTH_MM = 100_000; // 100 m
export const MAX_TOTAL_PIXELS = 200_000;

function finitePositive(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

export function toMillimeters(value: number, unit: LengthUnit): number | null {
  const amount = finitePositive(value);
  const factor = LENGTH_UNITS.find((item) => item.value === unit)?.toMm;
  if (amount === null || !factor) return null;
  const mm = amount * factor;
  return mm <= MAX_LENGTH_MM ? mm : null;
}

export function fromMillimeters(mm: number, unit: LengthUnit): number {
  const factor = LENGTH_UNITS.find((item) => item.value === unit)?.toMm ?? 1;
  return mm / factor;
}

/** Bulatkan angka panjang ke presisi desainer (2 desimal), tanpa nol berlebih. */
export function roundLength(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Jumlah piksel yang dibutuhkan untuk ukuran fisik tertentu pada DPI tertentu. */
export function pixelsAtDpi(mm: number, dpi: number): number | null {
  const size = finitePositive(mm);
  const density = finitePositive(dpi);
  if (size === null || density === null) return null;
  return Math.max(1, Math.round((size / 25.4) * density));
}

/** DPI efektif sebuah gambar pada ukuran cetak tertentu. */
export function effectiveDpi(pixels: number, mm: number): number | null {
  const px = finitePositive(pixels);
  const size = finitePositive(mm);
  if (px === null || size === null) return null;
  return Math.round((px / (size / 25.4)) * 10) / 10;
}

export function squareMeters(widthMm: number, heightMm: number): number | null {
  const width = finitePositive(widthMm);
  const height = finitePositive(heightMm);
  if (width === null || height === null) return null;
  // Luas disimpan 4 desimal agar waste pada bahan kecil tidak hilang karena pembulatan.
  return Math.round((width / 1000) * (height / 1000) * 10_000) / 10_000;
}

export interface LengthConversion {
  mm: number;
  cm: number;
  m: number;
  inch: number;
  areaM2: number | null;
  pixels: Record<number, number>;
}

/** Konversi satu nilai panjang + luas (bila tinggi diisi) + kebutuhan piksel. */
export function convertLength(
  value: number,
  unit: LengthUnit,
  heightMm?: number | null,
): LengthConversion | null {
  const mm = toMillimeters(value, unit);
  if (mm === null) return null;
  const high = heightMm && heightMm > 0 ? heightMm : null;
  return {
    mm: roundLength(mm),
    cm: roundLength(fromMillimeters(mm, 'cm')),
    m: roundLength(fromMillimeters(mm, 'm')),
    inch: roundLength(fromMillimeters(mm, 'in')),
    areaM2: high ? squareMeters(mm, high) : null,
    pixels: Object.fromEntries(
      DPI_PRESETS.map((dpi) => [dpi, pixelsAtDpi(mm, dpi) ?? 0]),
    ),
  };
}

export type EyeletEdge = 'top' | 'bottom' | 'left' | 'right';

export interface EyeletPoint {
  edge: EyeletEdge;
  /** Posisi dari sudut kiri atas kanvas, dalam cm. */
  x: number;
  y: number;
}

export interface EyeletPlan {
  count: number;
  perimeterM: number;
  spacingCm: number;
  perEdge: Record<EyeletEdge, number>;
  points: EyeletPoint[];
  warning: string | null;
  error?: string;
}

const EYELET_MIN_SIDE_CM = 20;
export const EYELET_MAX_SPACING_CM = 100;
export const EYELET_MIN_SPACING_CM = 10;

function edgePositions(lengthCm: number, spacingCm: number): number {
  // Mata ayam selalu di kedua ujung sisi; jarak antar titik tidak melebihi permintaan.
  return Math.max(2, Math.ceil(lengthCm / spacingCm) + 1);
}

/** Rencana titik mata ayam mengelilingi banner (spesifikasi §5.1 butir 2). */
export function eyeletPlan(
  widthCm: number,
  heightCm: number,
  spacingCm = 50,
): EyeletPlan {
  const width = finitePositive(widthCm);
  const height = finitePositive(heightCm);
  const spacing = finitePositive(spacingCm);
  const empty: EyeletPlan = {
    count: 0,
    perimeterM: 0,
    spacingCm: 0,
    perEdge: { top: 0, bottom: 0, left: 0, right: 0 },
    points: [],
    warning: null,
  };
  if (width === null || height === null || spacing === null) {
    return { ...empty, error: 'Isi lebar, tinggi, dan jarak mata ayam dengan angka lebih dari 0.' };
  }
  if (width < EYELET_MIN_SIDE_CM || height < EYELET_MIN_SIDE_CM) {
    return {
      ...empty,
      error: `Sisi terpendek minimal ${EYELET_MIN_SIDE_CM} cm agar mata ayam tidak merobek bahan.`,
    };
  }
  const effectiveSpacing = Math.min(Math.max(spacing, EYELET_MIN_SPACING_CM), EYELET_MAX_SPACING_CM);
  const top = edgePositions(width, effectiveSpacing);
  const bottom = top;
  const left = edgePositions(height, effectiveSpacing);
  const right = left;
  const points: EyeletPoint[] = [];
  for (let index = 0; index < top; index += 1) {
    const x = roundLength((width / (top - 1)) * index);
    points.push({ edge: 'top', x, y: 0 });
    points.push({ edge: 'bottom', x, y: roundLength(height) });
  }
  for (let index = 1; index < left - 1; index += 1) {
    const y = roundLength((height / (left - 1)) * index);
    points.push({ edge: 'left', x: 0, y });
    points.push({ edge: 'right', x: roundLength(width), y });
  }
  const count = points.length;
  const warning =
    count > 120
      ? `Rencana ini butuh ${count} mata ayam. Pertimbangkan jarak lebih lebar agar tidak memakan waktu finishing.`
      : null;
  return {
    count,
    perimeterM: roundLength((2 * (width + height)) / 100),
    spacingCm: effectiveSpacing,
    perEdge: { top, bottom, left, right },
    points,
    warning: count > MAX_TOTAL_PIXELS ? null : warning,
  };
}

export interface ImposeTrial {
  orientation: 'normal' | 'rotated';
  columns: number;
  rows: number;
  count: number;
  usedAreaM2: number;
  wastePercent: number;
}

export interface ImposeResult {
  sheetAreaM2: number;
  itemAreaM2: number;
  best: ImposeTrial | null;
  alternative: ImposeTrial | null;
  error?: string;
}

function trial(
  sheetW: number,
  sheetH: number,
  itemW: number,
  itemH: number,
  gap: number,
  margin: number,
  orientation: 'normal' | 'rotated',
): ImposeTrial | null {
  const usableW = sheetW - margin * 2;
  const usableH = sheetH - margin * 2;
  const w = orientation === 'normal' ? itemW : itemH;
  const h = orientation === 'normal' ? itemH : itemW;
  if (usableW < w || usableH < h) return null;
  const columns = Math.floor((usableW + gap) / (w + gap));
  const rows = Math.floor((usableH + gap) / (h + gap));
  const count = Math.max(0, columns) * Math.max(0, rows);
  if (count < 1) return null;
  const sheetArea = (sheetW / 1000) * (sheetH / 1000);
  const usedArea = (count * (itemW / 1000) * (itemH / 1000));
  return {
    orientation,
    columns,
    rows,
    count,
    usedAreaM2: Math.round(usedArea * 10_000) / 10_000,
    wastePercent: Math.round((1 - usedArea / sheetArea) * 1000) / 10,
  };
}

/** Hitung jumlah desain yang muat di satu lembar/roll (spesifikasi §5.1 butir 3). */
export function imposeSheet(input: {
  sheetWidthMm: number;
  sheetHeightMm: number;
  itemWidthMm: number;
  itemHeightMm: number;
  gapMm?: number;
  marginMm?: number;
}): ImposeResult {
  const sheetW = finitePositive(input.sheetWidthMm);
  const sheetH = finitePositive(input.sheetHeightMm);
  const itemW = finitePositive(input.itemWidthMm);
  const itemH = finitePositive(input.itemHeightMm);
  const gap = input.gapMm === undefined ? 0 : Math.max(0, Number(input.gapMm) || 0);
  const margin = input.marginMm === undefined ? 0 : Math.max(0, Number(input.marginMm) || 0);
  const empty: ImposeResult = { sheetAreaM2: 0, itemAreaM2: 0, best: null, alternative: null };
  if (sheetW === null || sheetH === null || itemW === null || itemH === null) {
    return { ...empty, error: 'Isi ukuran kertas/bahan dan ukuran desain dengan angka lebih dari 0.' };
  }
  if (margin * 2 >= sheetW || margin * 2 >= sheetH) {
    return { ...empty, error: 'Margin terlalu besar untuk ukuran bahan.' };
  }
  const normal = trial(sheetW, sheetH, itemW, itemH, gap, margin, 'normal');
  const rotated = trial(sheetW, sheetH, itemW, itemH, gap, margin, 'rotated');
  const trials = [normal, rotated].filter((item): item is ImposeTrial => item !== null);
  const sheetAreaM2 = squareMeters(sheetW, sheetH) ?? 0;
  if (trials.length === 0) {
    return {
      ...empty,
      sheetAreaM2,
      itemAreaM2: squareMeters(itemW, itemH) ?? 0,
      error: 'Desain lebih besar dari area bahan yang bisa dicetak.',
    };
  }
  trials.sort((a, b) => b.count - a.count || a.wastePercent - b.wastePercent);
  return {
    sheetAreaM2,
    itemAreaM2: squareMeters(itemW, itemH) ?? 0,
    best: trials[0],
    alternative: trials[1] ?? null,
  };
}

export interface ViewingRecommendation {
  distanceM: number;
  dpi: number;
  minTextMm: number;
  minTextPt: number;
  mediaHint: string;
  error?: string;
}

/**
 * Rekomendasi DPI & ukuran huruf minimum menurut jarak baca (spesifikasi §5.1 butir 4).
 * Acuan: 300 DPI nyaman pada 25 cm, menurun linear terhadap jarak (batas 20-300 DPI),
 * dan tinggi huruf ±1 inci per 10 kaki jarak baca (8,3 mm per meter).
 */
export function viewingRecommendation(distanceM: number): ViewingRecommendation {
  const distance = finitePositive(distanceM);
  if (distance === null || distance > 200) {
    return {
      distanceM: 0,
      dpi: 0,
      minTextMm: 0,
      minTextPt: 0,
      mediaHint: '',
      error: 'Jarak baca harus antara 0,1 m dan 200 m.',
    };
  }
  const dpi = Math.min(300, Math.max(20, Math.round((300 * 0.25) / distance)));
  const minTextMm = roundLength(distance * 8.3);
  const mediaHint =
    distance <= 0.5
      ? 'Brosur, kartu nama, nota'
      : distance <= 2
        ? 'Poster, X-banner, spanduk toko'
        : distance <= 10
        ? 'Baliho jalan, neon box besar'
        : 'Billboard, reklame jarak jauh';
  return {
    distanceM: distance,
    dpi,
    minTextMm,
    minTextPt: roundLength(minTextMm * 2.8346),
    mediaHint,
  };
}

/** Ringkasan teks siap tempel ke catatan SPK / WhatsApp. */
export function printNote(summary: {
  title: string;
  lines: Array<[string, string]>;
}): string {
  const head = summary.title.trim();
  const body = summary.lines
    .filter(([, value]) => value.trim().length > 0)
    .map(([label, value]) => `${label}: ${value}`)
    .join('\n');
  return body ? `${head}\n${body}` : head;
}
