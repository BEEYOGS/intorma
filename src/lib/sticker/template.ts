/**
 * Template desain Alat Stiker: simpan, validasi, dan muat pengaturan.
 *
 * Kenapa JSON, bukan menyimpan seluruh keadaan halaman: yang diinginkan
 * pemilik produk adalah "template yang sudah dikustom lalu dipakai lagi".
 * Yang membentuk tampilan stiker hanya `StickerSettings` (font, bentuk,
 * warna, padding, tata letak, mode PDF). Daftar nama sengaja TIDAK ikut
 * disimpan — data pelanggan tidak boleh menempel pada berkas template yang
 * dibagikan bebas.
 *
 * Berkas template adalah masukan tidak tepercaya: bisa berasal dari mesin
 * lain, versi lama, atau hasil suntingan tangan. Karena itu setiap nilai
 * divalidasi dan dikembalikan ke nilai aman yang terdekat, bukan diterima
 * mentah. Template yang rusak harus memberi pesan jelas, bukan membuat
 * halaman kosong tanpa penjelasan.
 */
import type {
  FontStikerId,
  LayoutConfig,
  MediaOrientation,
  PdfCanvasMode,
  StickerSettings,
  StickerShape,
} from './tipe';

/** Naikkan bila bentuk template berubah dan versi lama tidak bisa dibaca. */
export const TEMPLATE_VERSION = 1;

export const TEMPLATE_KIND = 'intorma-sticker-template';

export interface StickerTemplate {
  kind: typeof TEMPLATE_KIND;
  version: number;
  name: string;
  createdAt: string;
  settings: StickerSettings;
}

export type HasilMuatTemplate =
  | { ok: true; template: StickerTemplate; peringatan: string[] }
  | { ok: false; error: string };

/** Batas jumlah template tersimpan di browser agar localStorage tidak penuh. */
export const TEMPLATE_TERSIMPAN_MAKS = 30;

/** Nama kunci localStorage milik daftar template alat stiker. */
export const TEMPLATE_STORAGE_KEY = 'intorma.stiker.templates';

/**
 * Tambahkan template ke daftar tersimpan.
 * Nama yang sama (tanpa beda huruf besar/kecil) MENGGANTIKAN yang lama: nama
 * adalah identitas yang dilihat pengguna, dan dua template bernama sama akan
 * membingungkan saat memilih. Paling baru di urutan pertama, daftar dibatasi.
 */
export function tambahTersimpan(
  daftar: readonly StickerTemplate[],
  baru: StickerTemplate,
): StickerTemplate[] {
  const kunci = baru.name.trim().toLowerCase();
  const tanpa = daftar.filter((t) => t.name.trim().toLowerCase() !== kunci);
  return [baru, ...tanpa].slice(0, TEMPLATE_TERSIMPAN_MAKS);
}

/** Hapus template tersimpan berdasarkan nama (tanpa beda huruf besar/kecil). */
export function hapusTersimpan(
  daftar: readonly StickerTemplate[],
  nama: string,
): StickerTemplate[] {
  const kunci = String(nama ?? '').trim().toLowerCase();
  return daftar.filter((t) => t.name.trim().toLowerCase() !== kunci);
}

/**
 * Baca daftar template dari teks localStorage.
 * localStorage bisa berisi data rusak atau versi lama; entri yang tidak sah
 * dibuang satu per satu, bukan membuat seluruh daftar hilang.
 */
export function bacaDaftarTersimpan(
  teks: string | null,
  cadangan: StickerSettings,
): StickerTemplate[] {
  if (!teks) return [];
  let mentah: unknown;
  try {
    mentah = JSON.parse(teks);
  } catch {
    return [];
  }
  if (!Array.isArray(mentah)) return [];
  const hasil: StickerTemplate[] = [];
  for (const entri of mentah) {
    const coba = muatTemplate(JSON.stringify(entri), cadangan);
    if (coba.ok) hasil.push(coba.template);
    if (hasil.length >= TEMPLATE_TERSIMPAN_MAKS) break;
  }
  return hasil;
}

const FONT_IDS: FontStikerId[] = ['geist-regular', 'geist-medium', 'geist-semibold', 'geist-bold'];
const SHAPES: StickerShape[] = ['rounded', 'rectangle', 'pill', 'circle', 'chamfer'];
const PDF_MODES: PdfCanvasMode[] = ['white-canvas', 'canvas-with-outline', 'text-only'];
const ORIENTATIONS: MediaOrientation[] = ['portrait', 'landscape'];

/**
 * Batas ukuran yang masuk akal untuk template stiker. Nilai di luar batas
 * diklem, bukan ditolak: template lama tetap terpakai, dan tata letak sendiri
 * sudah menangani sel yang tidak muat.
 */
const BATAS = {
  mm: { min: 5, max: 2000 },
  fontPt: { min: 4, max: 200 },
  gapMm: { min: 0, max: 100 },
  outlineMm: { min: 0, max: 10 },
  radiusMm: { min: 0, max: 500 },
  cols: { min: 1, max: 200 },
  rows: { min: 1, max: 200 },
  paddingMm: { min: 0, max: 100 },
};

function angka(nilai: unknown, batas: { min: number; max: number }, cadangan: number): number {
  const n = Number(nilai);
  if (!Number.isFinite(n)) return cadangan;
  return Math.min(batas.max, Math.max(batas.min, n));
}

function bulat(nilai: unknown, batas: { min: number; max: number }, cadangan: number): number {
  return Math.round(angka(nilai, batas, cadangan));
}

function pilihan<T extends string>(nilai: unknown, daftar: T[], cadangan: T): T {
  return daftar.includes(nilai as T) ? (nilai as T) : cadangan;
}

function boolean(nilai: unknown, cadangan: boolean): boolean {
  return typeof nilai === 'boolean' ? nilai : cadangan;
}

/**
 * Warna harus `#rgb`, `#rrggbb`, atau fungsi warna CSS sederhana.
 * Nilai lain (termasuk `url(...)` yang bisa memuat sumber daya luar)
 * diganti warna cadangan agar template tidak menyuntikkan apa pun ke SVG.
 */
function warna(nilai: unknown, cadangan: string): string {
  const teks = String(nilai ?? '').trim();
  if (/^#[0-9a-f]{3}$/i.test(teks) || /^#[0-9a-f]{6}$/i.test(teks)) return teks;
  if (/^[a-z]{3,20}$/i.test(teks)) return teks;
  return cadangan;
}

function teksPendek(nilai: unknown, maks: number, cadangan = ''): string {
  const teks = String(nilai ?? '').replace(/\s+/g, ' ').trim();
  return (teks || cadangan).slice(0, maks);
}

function susunTataLetak(mentah: Record<string, unknown>, cadangan: LayoutConfig): LayoutConfig {
  return {
    mediaPresetId: teksPendek(mentah.mediaPresetId, 60, cadangan.mediaPresetId),
    mediaWidthMm: angka(mentah.mediaWidthMm, BATAS.mm, cadangan.mediaWidthMm),
    mediaHeightMm: angka(mentah.mediaHeightMm, BATAS.mm, cadangan.mediaHeightMm),
    orientation: pilihan(mentah.orientation, ORIENTATIONS, cadangan.orientation),
    stickerPresetId: teksPendek(mentah.stickerPresetId, 60, cadangan.stickerPresetId),
    stickerWidthMm: angka(mentah.stickerWidthMm, BATAS.mm, cadangan.stickerWidthMm),
    stickerHeightMm: angka(mentah.stickerHeightMm, BATAS.mm, cadangan.stickerHeightMm),
    gapMm: angka(mentah.gapMm, BATAS.gapMm, cadangan.gapMm),
    autoGrid: boolean(mentah.autoGrid, cadangan.autoGrid),
    customCols: bulat(mentah.customCols, BATAS.cols, cadangan.customCols),
    customRows: bulat(mentah.customRows, BATAS.rows, cadangan.customRows),
    minMarginMm: angka(mentah.minMarginMm, BATAS.mm, cadangan.minMarginMm),
    paddingXMm: angka(mentah.paddingXMm, BATAS.paddingMm, cadangan.paddingXMm),
    paddingYMm: angka(mentah.paddingYMm, BATAS.paddingMm, cadangan.paddingYMm),
  };
}

/**
 * Validasi pengaturan dari masukan tak tepercaya.
 * `cadangan` menentukan nilai bila kolom hilang/rusak.
 */
export function susunPengaturan(
  mentah: unknown,
  cadangan: StickerSettings,
): { settings: StickerSettings; peringatan: string[] } {
  const peringatan: string[] = [];
  if (!mentah || typeof mentah !== 'object' || Array.isArray(mentah)) {
    return { settings: cadangan, peringatan: ['Isi pengaturan bukan objek; memakai bawaan.'] };
  }
  const o = mentah as Record<string, unknown>;

  if (!FONT_IDS.includes(o.fontId as FontStikerId)) peringatan.push('Font tidak dikenal; memakai font bawaan.');
  if (!SHAPES.includes(o.shape as StickerShape)) peringatan.push('Bentuk tidak dikenal; memakai bentuk bawaan.');

  const layoutMentah =
    o.layout && typeof o.layout === 'object' && !Array.isArray(o.layout)
      ? (o.layout as Record<string, unknown>)
      : {};
  if (!o.layout || typeof o.layout !== 'object') peringatan.push('Tata letak hilang; memakai tata letak bawaan.');

  const settings: StickerSettings = {
    fontId: pilihan(o.fontId, FONT_IDS, cadangan.fontId),
    baseFontSizePt: angka(o.baseFontSizePt, BATAS.fontPt, cadangan.baseFontSizePt),
    partnerOnSecondLine: boolean(o.partnerOnSecondLine, cadangan.partnerOnSecondLine),
    shape: pilihan(o.shape, SHAPES, cadangan.shape),
    cornerRadiusMm: angka(o.cornerRadiusMm, BATAS.radiusMm, cadangan.cornerRadiusMm),
    canvasColor: warna(o.canvasColor, cadangan.canvasColor),
    textColor: warna(o.textColor, cadangan.textColor),
    outlineColor: warna(o.outlineColor, cadangan.outlineColor),
    outlineWidthMm: angka(o.outlineWidthMm, BATAS.outlineMm, cadangan.outlineWidthMm),
    showPreviewGuides: boolean(o.showPreviewGuides, cadangan.showPreviewGuides),
    pdfCanvasMode: pilihan(o.pdfCanvasMode, PDF_MODES, cadangan.pdfCanvasMode),
    showEmptyCutLines: boolean(o.showEmptyCutLines, cadangan.showEmptyCutLines),
    layout: susunTataLetak(layoutMentah, cadangan.layout),
  };
  return { settings, peringatan };
}

/** Buat berkas template dari pengaturan sekarang. */
export function buatTemplate(
  settings: StickerSettings,
  nama: string,
  createdAt = new Date().toISOString(),
): StickerTemplate {
  return {
    kind: TEMPLATE_KIND,
    version: TEMPLATE_VERSION,
    name: teksPendek(nama, 60, 'Template tanpa nama'),
    createdAt,
    // Salin supaya pemanggil tidak bisa mengubah template lewat referensi.
    settings: susunPengaturan(JSON.parse(JSON.stringify(settings)), settings).settings,
  };
}

/** Nama berkas aman untuk template (tanpa karakter yang ditolak sistem berkas). */
export function namaBerkasTemplate(nama: string): string {
  const bersih = String(nama ?? '')
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .toLowerCase()
    .slice(0, 48);
  return `template-stiker-${bersih || 'tanpa-nama'}.json`;
}

/**
 * Muat template dari teks JSON. `cadangan` dipakai untuk kolom yang hilang
 * pada versi lama, sehingga template lama tetap terpakai.
 */
export function muatTemplate(
  teks: string,
  cadangan: StickerSettings,
): HasilMuatTemplate {
  let mentah: unknown;
  try {
    mentah = JSON.parse(String(teks ?? ''));
  } catch {
    return { ok: false, error: 'Berkas template bukan JSON yang sah.' };
  }
  if (!mentah || typeof mentah !== 'object' || Array.isArray(mentah)) {
    return { ok: false, error: 'Berkas template tidak berisi objek pengaturan.' };
  }
  const o = mentah as Record<string, unknown>;
  if (o.kind !== TEMPLATE_KIND) {
    return { ok: false, error: 'Berkas ini bukan template stiker INTORMA.' };
  }
  const versi = Number(o.version);
  if (!Number.isInteger(versi) || versi < 1) {
    return { ok: false, error: 'Versi template tidak dikenali.' };
  }
  if (versi > TEMPLATE_VERSION) {
    return {
      ok: false,
      error: `Template dibuat aplikasi yang lebih baru (versi ${versi}). Perbarui aplikasi dulu.`,
    };
  }

  const { settings, peringatan } = susunPengaturan(o.settings, cadangan);
  if (versi < TEMPLATE_VERSION) {
    peringatan.push(`Template versi ${versi} dimuat dengan penyesuaian ke versi ${TEMPLATE_VERSION}.`);
  }
  return {
    ok: true,
    template: {
      kind: TEMPLATE_KIND,
      version: TEMPLATE_VERSION,
      name: teksPendek(o.name, 60, 'Template tanpa nama'),
      createdAt: teksPendek(o.createdAt, 40),
      settings,
    },
    peringatan,
  };
}
