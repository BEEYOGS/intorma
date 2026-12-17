/**
 * Nilai awal & util Alat Stiker in.torma.
 *
 * Semua contoh nama di sini SINTETIS. Jangan pernah menyalin data pelanggan
 * (XLSX 452 nama) ke repo atau ke contoh bawaan.
 */
import {
  CUT_LINE_COLOR,
  CUT_LINE_WIDTH_MM,
  DEFAULT_BASE_FONT_PT,
  DEFAULT_CORNER_RADIUS_MM,
  DEFAULT_FONT_STIKER_ID,
  DEFAULT_LAYOUT_CONFIG,
  fontStiker,
} from '../../../lib/sticker/tata-letak';
import type { FontMetrik } from '../../../lib/sticker/fit-teks';
import type { FontOutline } from '../../../lib/sticker/ekspor-svg';
import type {
  FontStikerId,
  LayoutConfig,
  StickerItem,
  StickerSettings,
} from '../../../lib/sticker/tipe';

/** Konfigurasi awal: 33×54 cm, stiker 6×3 cm, font Geist SemiBold 14 pt. */
export function buatPengaturanAwal(): StickerSettings {
  return {
    fontId: DEFAULT_FONT_STIKER_ID,
    baseFontSizePt: DEFAULT_BASE_FONT_PT,
    partnerOnSecondLine: true,
    shape: 'rounded',
    cornerRadiusMm: DEFAULT_CORNER_RADIUS_MM,
    canvasColor: '#FFFFFF',
    textColor: '#000000',
    outlineColor: CUT_LINE_COLOR,
    outlineWidthMm: CUT_LINE_WIDTH_MM,
    showPreviewGuides: true,
    pdfCanvasMode: 'white-canvas',
    showEmptyCutLines: false,
    layout: { ...DEFAULT_LAYOUT_CONFIG },
  };
}

/** Preset lama in.torma yang tetap dipertahankan (satuan mm). */
export const PRESET_LAMA = [
  {
    id: 'undangan',
    label: 'Nama undangan (6 × 3 cm)',
    lebarMm: 60,
    tinggiMm: 30,
    jarakMm: 1,
    paddingX: 4,
    paddingY: 3,
  },
  {
    id: 'label',
    label: 'Label produk (4 × 2 cm)',
    lebarMm: 40,
    tinggiMm: 20,
    jarakMm: 2,
    paddingX: 3,
    paddingY: 3,
  },
  {
    id: 'kartu',
    label: 'Kartu ucapan (9 × 5,4 cm)',
    lebarMm: 90,
    tinggiMm: 54,
    jarakMm: 3,
    paddingX: 5,
    paddingY: 4,
  },
  {
    id: 'amplop',
    label: 'Label amplop (10 × 4 cm)',
    lebarMm: 100,
    tinggiMm: 40,
    jarakMm: 2,
    paddingX: 5,
    paddingY: 4,
  },
  {
    id: 'tag',
    label: 'Tag gantung (5 × 5 cm)',
    lebarMm: 50,
    tinggiMm: 50,
    jarakMm: 2,
    paddingX: 4,
    paddingY: 4,
  },
] as const;

/** Ukuran lembar lama yang belum ada di `MEDIA_PRESETS` repo (A3+ 32,9×48,3). */
export const MEDIA_LAMA_TAMBAHAN = [
  {
    id: 'a3plus-lama',
    label: 'A3+ lama (32,9 × 48,3 cm)',
    widthMm: 329,
    heightMm: 483,
  },
] as const;

export const NAMA_CONTOH_SINTETIS = [
  'Nadia Contoh Satu',
  'Rian Contoh Dua',
  'Salsa Contoh Tiga & Istri',
  'Bagas Contoh Empat & Suami',
  'Keluarga Contoh Lima sekeluarga',
  'Dinda Contoh Enam, S.Kom.',
  'Fajar Contoh Tujuh / Istri',
  'Raden Contoh Delapan Wicaksana Pratama Kusumawardhana',
  'Contoh Sembilan',
  'Contoh Sepuluh',
  'Contoh Sebelas',
  'Contoh Dua Belas',
] as const;

export function buatItemContohSintetis(): StickerItem[] {
  return NAMA_CONTOH_SINTETIS.map((teks, idx) => ({
    id: `contoh-sintetis-${idx}`,
    rawText: teks,
    editedText: teks,
    originalIndex: idx,
  }));
}

export function keSatuan(mm: number, unit: 'cm' | 'mm'): number {
  return unit === 'cm'
    ? Number((mm / 10).toFixed(2))
    : Number(mm.toFixed(1));
}

export function dariSatuan(nilai: number, unit: 'cm' | 'mm'): number {
  return unit === 'cm' ? nilai * 10 : nilai;
}

export function patchDimensi(
  layout: LayoutConfig,
  patch: Partial<LayoutConfig>,
): LayoutConfig {
  return { ...layout, ...patch };
}

export interface FontSiap {
  bytes: Uint8Array;
  font: FontOutline & FontMetrik;
}

/**
 * Muat berkas font Geist dari `/public/fonts` lalu parse dengan opentype.js.
 * Dipakai untuk pengukuran teks, ekspor PDF kurva, dan SVG outline.
 */
export async function muatFontStiker(fontId: FontStikerId): Promise<FontSiap> {
  const info = fontStiker(fontId);
  const res = await fetch(`/fonts/${info.berkas}`);
  if (!res.ok) throw new Error(`Font ${info.label} tidak bisa dimuat.`);
  const asli = await res.arrayBuffer();
  const bytes = new Uint8Array(asli.slice(0));
  const { default: opentype } = await import('opentype.js');
  // opentype.parse menerima ArrayBuffer; salinan mencegah buffer asli terdetach.
  const font = opentype.parse(asli.slice(0)) as unknown as FontOutline & FontMetrik;
  return { bytes, font };
}
