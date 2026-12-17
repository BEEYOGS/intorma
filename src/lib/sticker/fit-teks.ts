/**
 * Penyesuaian teks stiker cerdas (port `utils/smartTextFit.ts` repo
 * stiker-nama-generator).
 *
 * Aturan yang dipertahankan dari repo sumber:
 *   - 1 baris di ukuran dasar bila muat; bila tidak, turun bertahap 0,25 pt
 *     sampai 9,5 pt.
 *   - Baru pecah ke 2 baris: keterangan pasangan ("& Istri", "dan Suami",
 *     "sekeluarga", "/ Istri") di baris ke-2, atau pecah nama panjang.
 *   - Huruf tidak pernah dipotong di tengah kata.
 *   - Peringatan jujur bila font turun di bawah 9,5 pt atau teks tetap
 *     melebihi area aman.
 *
 * Pengukuran: memakai metrik OpenType font Geist yang sama dengan PDF/SVG
 * bila sudah didaftarkan (browser memuatnya async; tes mendaftarkan dari
 * berkas TTF di disk). Sebelum font siap, browser memakai `measureText`
 * kanvas dengan font Geist yang sama sebagai perkiraan.
 */
import {
  MAX_TEXT_HEIGHT_MM,
  MAX_TEXT_WIDTH_MM,
  MIN_ABSOLUTE_PT,
  MIN_SINGLE_LINE_PT,
  PT_TO_MM,
  fontStiker,
} from './tata-letak';
import type {
  FittedLine,
  FittedSticker,
  FitStrategy,
  FontStikerId,
  StickerItem,
} from './tipe';

/** Antarmuka minimal font opentype.js yang dibutuhkan pengukur. */
export interface FontMetrik {
  getAdvanceWidth(text: string, fontSize: number): number;
}

const fontTerdaftar = new Map<string, FontMetrik>();
const cacheLebar = new Map<string, number>();

/** Daftarkan font (atau `null` untuk melepas) agar pengukuran memakai metrik aslinya. */
export function daftarkanFontStiker(id: FontStikerId | string, font: FontMetrik | null): void {
  if (font) fontTerdaftar.set(id, font);
  else fontTerdaftar.delete(id);
  cacheLebar.clear();
}

/** Bersihkan cache lebar (dipakai tes / saat font berubah). */
export function kosongkanCacheUkur(): void {
  cacheLebar.clear();
}

/**
 * Ukur lebar teks dalam milimeter pada ukuran `fontSizePt`.
 * Memakai metrik OpenType bila font terdaftar (persis kurva PDF/SVG),
 * atau kanvas browser, atau perkiraan terakhir di lingkungan tanpa DOM.
 */
export function ukurLebarTeksMm(teks: string, fontId: string, fontSizePt: number): number {
  if (!teks) return 0;
  const roundedPt = Math.round(fontSizePt * 100) / 100;
  const kunci = `${fontId}|${roundedPt}|${teks}`;
  const tersimpan = cacheLebar.get(kunci);
  if (tersimpan !== undefined) return tersimpan;

  let lebar: number;
  const font = fontTerdaftar.get(fontId);
  if (font) {
    lebar = font.getAdvanceWidth(teks, roundedPt) * PT_TO_MM;
  } else if (typeof document !== 'undefined') {
    const kanvas = document.createElement('canvas');
    const ctx = kanvas.getContext('2d');
    const bobot = fontStiker(fontId).cssWeight;
    if (ctx) {
      ctx.font = `${bobot} ${roundedPt * (96 / 72)}px Geist, ui-sans-serif, system-ui, sans-serif`;
      lebar = (ctx.measureText(teks).width * 25.4) / 96;
    } else {
      lebar = teks.length * roundedPt * 0.52 * PT_TO_MM;
    }
  } else {
    lebar = teks.length * roundedPt * 0.52 * PT_TO_MM;
  }

  if (cacheLebar.size > 20000) cacheLebar.clear();
  cacheLebar.set(kunci, lebar);
  return lebar;
}

// Gelar depan umum pada undangan di Indonesia (case-insensitive)
const LEADING_TITLES = new Set([
  'bp', 'bp.', 'bpk', 'bpk.', 'bapak', 'ibu', 'ibu.', 'lbu', 'lbu.',
  'sdr', 'sdr.', 'sdri', 'sdri.', 'dr', 'dr.', 'drs', 'drs.', 'dra', 'dra.',
  'ir', 'ir.', 'prof', 'prof.', 'h', 'h.', 'hj', 'hj.', 'ust', 'ust.',
  'ustadz', 'ustadzah', 'kh', 'kh.', 'k.h.', 'pdt', 'pdt.', 'pdm', 'pdm.',
  'pdp', 'pdp.', 'ev', 'ev.', 'rm', 'rm.', 'ps', 'ps.', 'ns', 'ns.',
  'keluarga', 'kel', 'kel.', 'mamah', 'mama', 'bang', 'cici', 'ko', 'koh',
  'om', 'tante', 'manager', 'p.',
]);

/** Membersihkan spasi berlebih tanpa mengubah kapitalisasi asli teks. */
export function cleanStickerText(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

function isLeadingTitleToken(token: string): boolean {
  return LEADING_TITLES.has(token.toLowerCase());
}

interface HasilFitFont {
  fontSizePt: number;
  widthMm: number;
  fits: boolean;
}

/**
 * Cari ukuran font terbesar pada rentang [minPt, maxPt] (langkah 0,25 pt)
 * agar teks muat <= maxWidthMm.
 */
function findFittingFontSize(
  text: string,
  fontId: FontStikerId,
  maxPt: number,
  minPt: number,
  maxWidthMm: number,
): HasilFitFont {
  const atMax = ukurLebarTeksMm(text, fontId, maxPt);
  if (atMax <= maxWidthMm) {
    return { fontSizePt: maxPt, widthMm: atMax, fits: true };
  }

  for (let pt = Math.floor(maxPt * 4) / 4; pt >= minPt; pt = Math.round((pt - 0.25) * 100) / 100) {
    if (pt > maxPt) continue;
    const w = ukurLebarTeksMm(text, fontId, pt);
    if (w <= maxWidthMm) {
      return { fontSizePt: pt, widthMm: w, fits: true };
    }
  }

  const atMin = ukurLebarTeksMm(text, fontId, minPt);
  if (atMin <= maxWidthMm) {
    return { fontSizePt: minPt, widthMm: atMin, fits: true };
  }

  return { fontSizePt: minPt, widthMm: atMin, fits: false };
}

/**
 * Strategi A: deteksi pemisahan pasangan/keluarga:
 * "& Istri", "& Suami", "dan Istri", "sekeluarga", "/ Istri", dst.
 */
function tryPartnerSplit(text: string): [string, string] | null {
  const ampMatch = text.match(/^(.+?)\s*(&\s*\S.*)$/);
  if (ampMatch) {
    const left = ampMatch[1].trim();
    const right = ampMatch[2].trim();
    if (left.length > 0 && right.length > 1) {
      return [left, right];
    }
  }

  const danMatch = text.match(/^(.+?)\s+(dan\s+\S.*)$/i);
  if (danMatch) {
    return [danMatch[1].trim(), danMatch[2].trim()];
  }

  const sekeluargaMatch = text.match(/^(.+?)\s+(sekeluarga\b.*)$/i);
  if (sekeluargaMatch) {
    return [sekeluargaMatch[1].trim(), sekeluargaMatch[2].trim()];
  }

  const slashPartnerMatch = text.match(
    /^(.+?)\s*(\/\s*(?:Istri|Suami|Keluarga|Kel\.?|Partner).*)$/i,
  );
  if (slashPartnerMatch) {
    return [slashPartnerMatch[1].trim(), slashPartnerMatch[2].trim()];
  }

  return null;
}

/**
 * Strategi B: pecah nama individu panjang + gelar menjadi 2 baris natural.
 * Gelar depan + minimal 1 kata nama utama tetap di baris 1.
 */
function findBestNameSplit(
  text: string,
  fontId: FontStikerId,
  baseFontPt: number,
  maxTextWidthMm: number,
  maxLineHeightPt: number,
): { line1: FittedLine; line2: FittedLine; strategy: FitStrategy } {
  const tokens = text.split(' ').filter(Boolean);
  if (tokens.length <= 1) {
    const fit = findFittingFontSize(
      text,
      fontId,
      Math.min(baseFontPt, maxLineHeightPt),
      MIN_ABSOLUTE_PT,
      maxTextWidthMm,
    );
    return {
      line1: { text, fontSizePt: fit.fontSizePt, widthMm: fit.widthMm },
      line2: { text: '', fontSizePt: fit.fontSizePt, widthMm: 0 },
      strategy: 'two-line-fallback',
    };
  }

  let titleCount = 0;
  while (titleCount < tokens.length - 1 && isLeadingTitleToken(tokens[titleCount])) {
    titleCount++;
  }

  const minSplitIdx = Math.min(tokens.length - 1, titleCount + 1);
  const maxLinePt = Math.min(baseFontPt, maxLineHeightPt);

  let bestCandidate: {
    line1: FittedLine;
    line2: FittedLine;
    score: number;
    fitsIdeal: boolean;
  } | null = null;

  for (let k = minSplitIdx; k < tokens.length; k++) {
    const left = tokens.slice(0, k).join(' ');
    const right = tokens.slice(k).join(' ');

    const fit1Ideal = findFittingFontSize(left, fontId, maxLinePt, MIN_SINGLE_LINE_PT, maxTextWidthMm);
    const fit1 = fit1Ideal.fits
      ? fit1Ideal
      : findFittingFontSize(left, fontId, MIN_SINGLE_LINE_PT, MIN_ABSOLUTE_PT, maxTextWidthMm);

    const maxLine2Pt = Math.min(maxLinePt, fit1.fontSizePt);
    const fit2Ideal = findFittingFontSize(right, fontId, maxLine2Pt, MIN_SINGLE_LINE_PT, maxTextWidthMm);
    const fit2 = fit2Ideal.fits
      ? fit2Ideal
      : findFittingFontSize(
          right,
          fontId,
          Math.min(MIN_SINGLE_LINE_PT, fit1.fontSizePt),
          MIN_ABSOLUTE_PT,
          maxTextWidthMm,
        );

    const fitsIdeal = fit1Ideal.fits && fit2Ideal.fits;
    const fitsAbsolute = fit1.fits && fit2.fits;

    let score = 0;
    if (fitsIdeal) score += 10000;
    else if (fitsAbsolute) score += 5000;

    if (fit1.widthMm > maxTextWidthMm) {
      score -= (fit1.widthMm - maxTextWidthMm) * 500;
    }
    if (fit2.widthMm > maxTextWidthMm) {
      score -= (fit2.widthMm - maxTextWidthMm) * 500;
    }

    const minPt = Math.min(fit1.fontSizePt, fit2.fontSizePt);
    score += minPt * 300;
    score += (fit1.fontSizePt + fit2.fontSizePt) * 50;

    if (left.endsWith(',')) score += 180;

    const diff = Math.abs(fit1.widthMm - fit2.widthMm);
    score -= diff * 8;
    if (fit1.widthMm >= fit2.widthMm) score += 20;

    if (tokens.slice(k).length === 1 && right.length <= 2) {
      score -= 250;
    }

    if (!bestCandidate || score > bestCandidate.score) {
      bestCandidate = {
        line1: { text: left, fontSizePt: fit1.fontSizePt, widthMm: fit1.widthMm },
        line2: { text: right, fontSizePt: fit2.fontSizePt, widthMm: fit2.widthMm },
        score,
        fitsIdeal,
      };
    }
  }

  const chosen = bestCandidate!;
  return {
    line1: chosen.line1,
    line2: chosen.line2,
    strategy: chosen.fitsIdeal ? 'two-line-name' : 'two-line-fallback',
  };
}

/**
 * Susun 2 baris untuk pola pasangan/keluarga (Strategi A):
 * baris 1 = nama utama, baris 2 = keterangan pasangan; baris 2 ±92% baris 1.
 */
function buildPartnerLines(
  parts: [string, string],
  fontId: FontStikerId,
  baseFontSizePt: number,
  maxTextWidthMm: number,
  maxTwoLineHeightPt: number,
): { lines: FittedLine[]; usedFallback: boolean } | null {
  const [part1, part2] = parts;
  const maxLine1Pt = Math.min(baseFontSizePt, maxTwoLineHeightPt);

  const fit1Ideal = findFittingFontSize(part1, fontId, maxLine1Pt, MIN_SINGLE_LINE_PT, maxTextWidthMm);
  const fit1 = fit1Ideal.fits
    ? fit1Ideal
    : findFittingFontSize(part1, fontId, MIN_SINGLE_LINE_PT, MIN_ABSOLUTE_PT, maxTextWidthMm);

  const maxLine2Pt = Math.min(
    fit1.fontSizePt,
    Math.max(MIN_SINGLE_LINE_PT, Math.round(fit1.fontSizePt * 0.92 * 4) / 4),
  );
  const fit2Ideal = findFittingFontSize(part2, fontId, maxLine2Pt, MIN_SINGLE_LINE_PT, maxTextWidthMm);
  const fit2 = fit2Ideal.fits
    ? fit2Ideal
    : findFittingFontSize(part2, fontId, MIN_SINGLE_LINE_PT, MIN_ABSOLUTE_PT, maxTextWidthMm);

  if (!fit1.fits || !fit2.fits) return null;

  return {
    lines: [
      { text: part1, fontSizePt: fit1.fontSizePt, widthMm: fit1.widthMm },
      { text: part2, fontSizePt: fit2.fontSizePt, widthMm: fit2.widthMm },
    ],
    usedFallback:
      !fit1Ideal.fits ||
      !fit2Ideal.fits ||
      fit1.fontSizePt < MIN_SINGLE_LINE_PT ||
      fit2.fontSizePt < MIN_SINGLE_LINE_PT,
  };
}

/**
 * Hitung tata letak & penyesuaian teks cerdas untuk 1 stiker.
 * `partnerOnSecondLine`: paksa keterangan pasangan selalu di baris ke-2.
 */
export function fitStickerText(
  item: StickerItem,
  fontId: FontStikerId,
  baseFontSizePt: number,
  maxTextWidthMm: number = MAX_TEXT_WIDTH_MM,
  maxTextHeightMm: number = MAX_TEXT_HEIGHT_MM,
  partnerOnSecondLine = false,
): FittedSticker {
  const text = cleanStickerText(item.editedText);
  if (!text) {
    return { item, lines: [], fitStrategy: 'single-base', isWarning: false };
  }

  const maxSingleLineHeightPt = Math.max(
    MIN_SINGLE_LINE_PT,
    Math.floor((maxTextHeightMm / (PT_TO_MM * 1.1)) * 4) / 4,
  );
  const maxTwoLineHeightPt = Math.max(
    MIN_ABSOLUTE_PT,
    Math.floor((maxTextHeightMm / (PT_TO_MM * 2.28)) * 4) / 4,
  );
  const effectiveSingleMaxPt = Math.min(baseFontSizePt, maxSingleLineHeightPt);

  const partnerSplit = tryPartnerSplit(text);

  // 0. Opsi "Pasangan di baris ke-2": paksa pemisahan sebelum mencoba 1 baris.
  if (partnerOnSecondLine && partnerSplit) {
    const forced = buildPartnerLines(
      partnerSplit,
      fontId,
      baseFontSizePt,
      maxTextWidthMm,
      maxTwoLineHeightPt,
    );
    if (forced) {
      return {
        item,
        lines: forced.lines,
        fitStrategy: 'two-line-partner',
        isWarning: forced.usedFallback,
        warningReason: forced.usedFallback
          ? `Font diperkecil di bawah 9.5 pt (${Math.min(
              ...forced.lines.map((l) => l.fontSizePt),
            )} pt) agar muat ${maxTextWidthMm.toFixed(0)} mm`
          : undefined,
      };
    }
  }

  // 1. Prioritas 1 baris pada ukuran font dasar.
  const atBase = ukurLebarTeksMm(text, fontId, effectiveSingleMaxPt);
  if (atBase <= maxTextWidthMm) {
    return {
      item,
      lines: [{ text, fontSizePt: effectiveSingleMaxPt, widthMm: atBase }],
      fitStrategy: 'single-base',
      isWarning: false,
    };
  }

  // 2. Skala turun bertahap hingga minimum 9,5 pt agar tetap 1 baris.
  const scaledSingle = findFittingFontSize(
    text,
    fontId,
    effectiveSingleMaxPt,
    MIN_SINGLE_LINE_PT,
    maxTextWidthMm,
  );
  if (scaledSingle.fits) {
    return {
      item,
      lines: [{ text, fontSizePt: scaledSingle.fontSizePt, widthMm: scaledSingle.widthMm }],
      fitStrategy: 'single-scaled',
      isWarning: false,
    };
  }

  // 3. Pecah ke 2 baris: Strategi A (keterangan pasangan/keluarga).
  if (partnerSplit) {
    const partner = buildPartnerLines(
      partnerSplit,
      fontId,
      baseFontSizePt,
      maxTextWidthMm,
      maxTwoLineHeightPt,
    );
    if (partner) {
      const minPt = Math.min(...partner.lines.map((l) => l.fontSizePt));
      return {
        item,
        lines: partner.lines,
        fitStrategy: partner.usedFallback ? 'two-line-fallback' : 'two-line-partner',
        isWarning: partner.usedFallback,
        warningReason: partner.usedFallback
          ? `Font diperkecil di bawah 9.5 pt (${minPt} pt) agar muat ${maxTextWidthMm.toFixed(0)} mm`
          : undefined,
      };
    }
  }

  // 4. Strategi B: pecah nama panjang + gelar (dan fallback ekstrem).
  const splitResult = findBestNameSplit(
    text,
    fontId,
    baseFontSizePt,
    maxTextWidthMm,
    maxTwoLineHeightPt,
  );
  const lines = [splitResult.line1, splitResult.line2].filter((l) => l.text.length > 0);
  const stillOverflows = lines.some((l) => l.widthMm > maxTextWidthMm);
  const belowIdeal = lines.some((l) => l.fontSizePt < MIN_SINGLE_LINE_PT);

  let warningReason: string | undefined;
  if (stillOverflows) {
    warningReason = `Teks sangat panjang — melebihi ${maxTextWidthMm.toFixed(0)} mm, pertimbangkan edit singkat.`;
  } else if (belowIdeal) {
    const minPt = Math.min(...lines.map((l) => l.fontSizePt));
    warningReason = `Font diturunkan ke ${minPt} pt (< 9.5 pt) agar muat di area aman ${maxTextWidthMm.toFixed(0)} mm.`;
  }

  return {
    item,
    lines,
    fitStrategy: splitResult.strategy,
    isWarning: stillOverflows || belowIdeal,
    warningReason,
  };
}
