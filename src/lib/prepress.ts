/**
 * Pemeriksa Pre-Press sisi klien (murni, tanpa DOM/API luar).
 *
 * Memeriksa risiko salah cetak sebelum pesanan masuk produksi:
 * - resolusi efektif (PPI) terhadap ukuran cetak (cm)
 * - kecocokan rasio aspek gambar terhadap ukuran cetak (cm)
 * - pengingat area bleed (bangsi) dan mode warna CMYK
 *
 * Bersifat edukatif & tidak mengarang angka: file vektor/PDF/CDR/AI/TIFF/ZIP
 * yang tidak bisa dibaca dimensinya di browser ditandai sebagai info.
 */
import type { ServiceCategory } from './types';

export type PrepressTone = 'ok' | 'warn' | 'bad' | 'info';

export interface PrepressCheckItem {
  key: 'resolution' | 'aspect' | 'bleed' | 'format';
  tone: PrepressTone;
  title: string;
  detail: string;
}

export interface PrepressInput {
  fileName: string;
  fileType?: string;
  widthPx?: number | null;
  heightPx?: number | null;
  widthCm?: number | string | null;
  heightCm?: number | string | null;
  category?: ServiceCategory;
  serviceId?: string;
}

export interface PrepressReport {
  effectivePpi: number | null;
  widthPpi: number | null;
  heightPpi: number | null;
  targetMinPpi: number;
  isLargeFormat: boolean;
  aspectDiffPct: number | null;
  bleedRecommendation: string;
  checks: PrepressCheckItem[];
  hasWarning: boolean;
  hasCritical: boolean;
}

const CM_PER_INCH = 2.54;
const VECTOR_EXTS = new Set(['pdf', 'ai', 'cdr', 'eps', 'svg']);
const ARCHIVE_EXTS = new Set(['zip', 'rar', '7z']);
const RASTER_SOURCE_EXTS = new Set(['psd', 'tif', 'tiff']);

function parsePositiveCm(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(String(value).replace(/[^\d.,]/g, '').replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

function getExtension(fileName: string): string {
  const parts = fileName.trim().toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

function isLargeFormatPrint(widthCm: number | null, heightCm: number | null, serviceId = ''): boolean {
  const id = serviceId.toLowerCase();
  if (/spanduk|banner|flexi|baliho|backdrop|umbul/.test(id)) return true;
  if (widthCm && heightCm) return Math.max(widthCm, heightCm) >= 100;
  return false;
}

export function getBleedRecommendation(params: {
  widthCm: number | null;
  heightCm: number | null;
  category?: ServiceCategory;
  serviceId?: string;
}): string {
  const id = (params.serviceId ?? '').toLowerCase();
  if (isLargeFormatPrint(params.widthCm, params.heightCm, id)) {
    return 'Sisakan bangsi / area lipat & mata ayam minimal 3–5 cm di tiap sisi luar, hindari teks penting terlalu dekat ke tepi.';
  }
  if (/stiker|sticker|kartu|id-card|idcard|brosur|flyer|undangan|label|kemasan|box/.test(id)) {
    return 'Siapkan bleed (bangsi) 3 mm di tiap sisi luar dan area aman teks minimal 3–5 mm dari garis potong.';
  }
  if (params.category === 'print') {
    return 'Siapkan bleed (bangsi) minimal 3 mm untuk cetak dekat (atau 3–5 cm untuk spanduk/banner besar) dan gunakan profil warna CMYK.';
  }
  return 'Pastikan aset logo/teks beresolusi tinggi atau vektor (PDF/AI/SVG/CDR) dengan margin aman di tiap sisi.';
}

export function analyzePrepressFile(input: PrepressInput): PrepressReport {
  const fileName = input.fileName.trim();
  const ext = getExtension(fileName);
  const widthCm = parsePositiveCm(input.widthCm);
  const heightCm = parsePositiveCm(input.heightCm);
  const widthPx =
    typeof input.widthPx === 'number' && Number.isFinite(input.widthPx) && input.widthPx > 0
      ? input.widthPx
      : null;
  const heightPx =
    typeof input.heightPx === 'number' && Number.isFinite(input.heightPx) && input.heightPx > 0
      ? input.heightPx
      : null;

  const largeFormat = isLargeFormatPrint(widthCm, heightCm, input.serviceId);
  const targetMinPpi = largeFormat ? 72 : 300;
  const criticalPpi = largeFormat ? 40 : 150;
  const bleedRecommendation = getBleedRecommendation({
    widthCm,
    heightCm,
    category: input.category,
    serviceId: input.serviceId,
  });

  const checks: PrepressCheckItem[] = [];
  let widthPpi: number | null = null;
  let heightPpi: number | null = null;
  let effectivePpi: number | null = null;
  let aspectDiffPct: number | null = null;

  if (widthPx && heightPx && widthCm && heightCm) {
    widthPpi = Math.round(widthPx / (widthCm / CM_PER_INCH));
    heightPpi = Math.round(heightPx / (heightCm / CM_PER_INCH));
    effectivePpi = Math.min(widthPpi, heightPpi);

    if (effectivePpi >= targetMinPpi) {
      checks.push({
        key: 'resolution',
        tone: 'ok',
        title: `Resolusi memadai (${effectivePpi} PPI)`,
        detail: `${widthPx}×${heightPx} px pada ${widthCm}×${heightCm} cm memenuhi standar ${largeFormat ? 'cetak besar/outdoor' : 'cetak dekat'} (min. ${targetMinPpi} PPI).`,
      });
    } else if (effectivePpi >= criticalPpi) {
      checks.push({
        key: 'resolution',
        tone: 'warn',
        title: `Resolusi di bawah ideal (${effectivePpi} PPI)`,
        detail: `Standar ${largeFormat ? 'cetak besar' : 'cetak dekat'} adalah ${targetMinPpi} PPI. Gambar berisiko agak buram; gunakan file resolusi lebih tinggi atau vektor bila tersedia.`,
      });
    } else {
      checks.push({
        key: 'resolution',
        tone: 'bad',
        title: `Resolusi terlalu rendah (${effectivePpi} PPI)`,
        detail: `${widthPx}×${heightPx} px terlalu kecil untuk ukuran ${widthCm}×${heightCm} cm (min. ${targetMinPpi} PPI). Hasil cetak berisiko pecah/blur.`,
      });
    }

    const fileRatio = widthPx / heightPx;
    const printRatio = widthCm / heightCm;
    aspectDiffPct = Math.round((Math.abs(fileRatio - printRatio) / printRatio) * 100);

    if (aspectDiffPct <= 5) {
      checks.push({
        key: 'aspect',
        tone: 'ok',
        title: 'Rasio file sesuai ukuran cetak',
        detail: `Proporsi gambar cocok dengan bidang ${widthCm}×${heightCm} cm (selisih ${aspectDiffPct}%).`,
      });
    } else if (aspectDiffPct <= 15) {
      checks.push({
        key: 'aspect',
        tone: 'warn',
        title: `Rasio agak berbeda (${aspectDiffPct}%)`,
        detail: `Proporsi file sedikit berbeda dari ${widthCm}×${heightCm} cm. Tim studio mungkin perlu memotong (crop) atau menambah tepi.`,
      });
    } else {
      checks.push({
        key: 'aspect',
        tone: 'bad',
        title: `Rasio tidak cocok (${aspectDiffPct}%)`,
        detail: `Proporsi gambar berbeda jauh dari bidang ${widthCm}×${heightCm} cm. Pastikan orientasi (lanskap/potret) sudah sesuai agar desain tidak terpotong.`,
      });
    }
  } else if (widthPx && heightPx) {
    checks.push({
      key: 'format',
      tone: 'info',
      title: `Dimensi gambar terbaca (${widthPx}×${heightPx} px)`,
      detail: 'Isi ukuran lebar & tinggi (cm) agar PPI dan kecocokan rasio dihitung otomatis.',
    });
  } else if (VECTOR_EXTS.has(ext)) {
    checks.push({
      key: 'format',
      tone: 'ok',
      title: `Format vektor / siap cetak (.${ext.toUpperCase()})`,
      detail: 'Pastikan font sudah di-outline/curve dan gambar tertanam beresolusi minimal 300 DPI (CMYK).',
    });
  } else if (RASTER_SOURCE_EXTS.has(ext)) {
    checks.push({
      key: 'format',
      tone: 'info',
      title: `File sumber besar (.${ext.toUpperCase()})`,
      detail: 'Dimensi piksel tidak dibaca di browser. Tim pre-press akan mengecek PPI, layer, dan profil CMYK sebelum cetak.',
    });
  } else if (ARCHIVE_EXTS.has(ext)) {
    checks.push({
      key: 'format',
      tone: 'info',
      title: `Arsip desain (.${ext.toUpperCase()})`,
      detail: 'Sertakan seluruh aset gambar & font atau versi PDF siap cetak di dalam arsip.',
    });
  } else if (fileName) {
    checks.push({
      key: 'format',
      tone: 'info',
      title: 'Pemeriksaan otomatis terbatas',
      detail: 'Format ini akan diperiksa manual oleh tim pre-press in.torma sebelum masuk mesin cetak.',
    });
  }

  checks.push({
    key: 'bleed',
    tone: 'info',
    title: largeFormat ? 'Pengingat bangsi & mata ayam' : 'Pengingat area bleed (bangsi)',
    detail: bleedRecommendation,
  });

  const hasWarning = checks.some((c) => c.tone === 'warn');
  const hasCritical = checks.some((c) => c.tone === 'bad');

  return {
    effectivePpi,
    widthPpi,
    heightPpi,
    targetMinPpi,
    isLargeFormat: largeFormat,
    aspectDiffPct,
    bleedRecommendation,
    checks,
    hasWarning,
    hasCritical,
  };
}
