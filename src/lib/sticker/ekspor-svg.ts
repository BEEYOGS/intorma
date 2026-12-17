/**
 * Ekspor stiker ke SVG dengan HURUF SEBAGAI BENTUK (path), bukan teks hidup.
 *
 * ============================================================================
 * KENAPA INI ADA, PADAHAL PDF SUDAH MEMUAT FONT TERTANAM
 * ============================================================================
 * Pemilik: "saya buka d corel jadi nya cume text dan minta jenis font pada
 * corel". Penyebab dan perbaikan PDF dijelaskan di `ekspor-pdf.ts`.
 *
 * Tetapi tersematnya font di PDF tetap menyisakan dua hal:
 *   1. CorelDRAW/driver RIP tertentu masih boleh memilih "substitute font"
 *      bila ia tidak mengenali nama font di dalam berkas.
 *   2. Teks hidup bisa bergeser saat diedit (kerning, hinting, versi font
 *      berbeda di mesin desainer).
 *
 * SVG di modul ini menghilangkan kedua kemungkinan itu: setiap huruf diubah
 * menjadi `<path>` lewat `opentype.js`. Tidak ada elemen `<text>` sama sekali,
 * jadi tidak ada font untuk ditanyakan. Ini format paling aman untuk dikirim
 * ke percetakan dan dibuka di Corel/Illustrator.
 *
 * KONSEKUENSI YANG HARUS DISEBUT KE PENGGUNA: teks tidak lagi bisa diedit
 * sebagai teks. Karena itu PDF (font tertanam) tetap jadi ekspor utama, dan
 * SVG outline adalah pilihan kedua.
 */

import { PADDING_MM } from './geometry';
import type { BarisStiker, Bentuk, OpsiEkspor } from './ekspor-pdf';
import {
  PT_TO_MM,
  buildStickerShapeSvgPath,
  computeGridLayout,
  getLineYPositionsMm,
  getStickerPositionForLayout,
} from './tata-letak';
import type { ComputedGridLayout, FittedSticker, StickerSettings } from './tipe';

/** Hasil ekspor SVG. */
export interface HasilSvg {
  svg: string;
  lembar: number;
  stiker: number;
  /** Jumlah huruf yang menjadi path (untuk dilaporkan ke pengguna). */
  huruf: number;
  /** Huruf yang tidak ada di font (jadi `.notdef`), harus 0 untuk data Latin. */
  hurufHilang: string[];
}

/** Antarmuka minimal font opentype.js yang dibutuhkan modul ini. */
export interface FontOutline {
  unitsPerEm: number;
  ascender: number;
  descender: number;
  tables?: { os2?: { sCapHeight?: number } };
  charToGlyph(c: string): { index: number };
  getPath(text: string, x: number, y: number, fontSize: number): { toPathData(precision?: number): string };
  getAdvanceWidth(text: string, fontSize: number): number;
}

/** Escapes teks untuk atribut XML. */
function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Angka mm -> string tanpa notasi ilmiah dan tanpa nol berlebih. */
function n(v: number): string {
  const s = v.toFixed(3);
  return s.replace(/\.?0+$/, '') || '0';
}

/**
 * Jalur bentuk stiker sebagai atribut SVG.
 *
 * Memakai pendekatan yang sama dengan `gambarBentuk` di `ekspor-pdf` supaya
 * bentuk di PDF dan SVG tidak mungkin berbeda.
 */
export function bentukSvg(bentuk: Bentuk, lebar: number, tinggi: number, radiusMm: number): string {
  const L = lebar;
  const T = tinggi;

  switch (bentuk) {
    case 'persegi':
      return `<rect x="0" y="0" width="${n(L)}" height="${n(T)}"`;
    case 'lengkung': {
      const r = Math.min(radiusMm, L / 2, T / 2);
      return `<rect x="0" y="0" width="${n(L)}" height="${n(T)}" rx="${n(r)}"`;
    }
    case 'kapsul':
      return `<rect x="0" y="0" width="${n(L)}" height="${n(T)}" rx="${n(Math.min(L, T) / 2)}"`;
    case 'lingkaran':
      return `<ellipse cx="${n(L / 2)}" cy="${n(T / 2)}" rx="${n(L / 2)}" ry="${n(T / 2)}"`;
    case 'heksagon': {
      const cxm = L / 2;
      const cym = T / 2;
      const titik = [
        [cxm, 0],
        [L, cym / 2],
        [L, T - cym / 2],
        [cxm, T],
        [0, T - cym / 2],
        [0, cym / 2],
      ];
      return `<polygon points="${titik.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}"`;
    }
    case 'chamfer': {
      const c = Math.max(1, Math.min(radiusMm > 0 ? radiusMm : 3, L / 3, T / 3));
      const titik = [
        [c, 0],
        [L - c, 0],
        [L, c],
        [L, T - c],
        [L - c, T],
        [c, T],
        [0, T - c],
        [0, c],
      ];
      return `<polygon points="${titik.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}"`;
    }
  }
}

/**
 * Bangun berkas SVG multi-halaman? SVG tidak punya konsep halaman, jadi
 * setiap lembar menjadi berkas sendiri. Fungsi ini mengembalikan satu lembar.
 */
export function buatSvgStiker(
  opsi: {
    tataLetak: OpsiEkspor['tataLetak'];
    stiker: OpsiEkspor['stiker'];
    daftar: BarisStiker[];
    warnaTeks: { r: number; g: number; b: number };
    paddingXMm?: number;
    paddingYMm?: number;
    jarakBaris?: number;
    garisPotong?: boolean;
    font: FontOutline;
    /** Indeks lembar (0-based). */
    halaman: number;
  },
): HasilSvg {
  const t = opsi.tataLetak;
  /*
   * NAMA FIELD `OpsiEkspor`: `lebarMm`/`tinggiMm`, bukan `lebar`/`tinggi`.
   * Saya sempat menulis `const { lebar, tinggi }` sehingga keduanya
   * `undefined` dan gagal jauh di dalam `n()` sebagai "Cannot read
   * properties of undefined (reading 'toFixed')" — galat yang tidak
   * menunjuk penyebabnya.
   */
  const lebar = opsi.stiker.lebarMm;
  const tinggi = opsi.stiker.tinggiMm;
  const { bentuk, radiusMm, latar, garis } = opsi.stiker;
  const padX = opsi.paddingXMm ?? PADDING_MM.x;
  const padY = opsi.paddingYMm ?? PADDING_MM.y;
  const jarakBaris = opsi.jarakBaris ?? 1.25;

  const lbrLembar = t.gridLebar + 2 * t.marginX;
  const tgiLembar = t.gridTinggi + 2 * t.marginY;
  const lebarDalam = Math.max(1, lebar - 2 * padX);

  const warna = (w: { r: number; g: number; b: number }) =>
    `rgb(${Math.round(w.r * 255)} ${Math.round(w.g * 255)} ${Math.round(w.b * 255)})`;

  const isi: string[] = [];
  let huruf = 0;
  const hilang = new Set<string>();

  const awal = opsi.halaman * t.perLembar;
  const akhir = Math.min(opsi.daftar.length, awal + t.perLembar);

  for (let i = awal; i < akhir; i++) {
    const data = opsi.daftar[i];
    if (!data) continue;

    const slot = i - awal;
    const kolom = slot % t.kolom;
    const baris = Math.floor(slot / t.kolom);
    const x0 = t.marginX + kolom * (lebar + 1);
    const y0 = t.marginY + baris * (tinggi + 1);

    isi.push(`  <g transform="translate(${n(x0)} ${n(y0)})">`);

    if (latar) {
      /* Bentuk stiker terisi solid, bukan outline. */
      isi.push(`    ${bentukSvg(bentuk, lebar, tinggi, radiusMm)} fill="${esc(warna(latar))}" />`);
    }
    if (garis) {
      const g = bentukSvg(bentuk, lebar, tinggi, radiusMm);
      isi.push(`    ${g} fill="none" stroke="${esc(warna(garis))}" stroke-width="0.1" />`);
    }
    if (opsi.garisPotong) {
      /*
       * Garis potong (panduan plotter): tipis, abu-abu muda, terpisah dari
       * garis tepi stiker. Tanpa `stroke-dasharray` karena plotter butuh
       * jalur kontinu; versi PDF memakai pola yang sama.
       */
      const g = bentukSvg(bentuk, lebar, tinggi, Math.min(radiusMm, 3));
      isi.push(`    ${g} fill="none" stroke="#9ca3af" stroke-width="0.1" />`);
    }

    /* Teks -> path. */
    const ukuranMm = (data.ukuranPt * 25.4) / 72;
    const tinggiBaris = ukuranMm * jarakBaris;
    const pusatBlok = tinggi / 2 - ((data.baris.length - 1) * tinggiBaris) / 2;

    data.baris.forEach((teks, j) => {
      if (!teks) return;

      for (const ch of teks) {
        if (opsi.font.charToGlyph(ch).index === 0 && ch.trim()) hilang.add(ch);
      }

      /*
       * Ukuran akhir: bila teks masih lebih lebar dari area aman, perkecil
       * HANYA baris ini. Sama seperti di PDF, supaya tidak pernah keluar.
       */
      let uk = ukuranMm;
      const wAwal = opsi.font.getAdvanceWidth(teks, ukuranMm);
      if (wAwal > lebarDalam && wAwal > 0) uk = ukuranMm * (lebarDalam / wAwal);
      const lebarTeks = opsi.font.getAdvanceWidth(teks, uk);
      const xTeks = (lebar - lebarTeks) / 2;

      /*
       * BASELINE. `getPath(text, x, y, size)` menaruh baseline huruf di `y`
       * dengan sumbu Y ke ATAS. Kotak huruf membentang dari `ascender` (positif)
       * sampai `descender` (negatif) dalam satuan font.
       *
       * Untuk menengahkan kotak huruf pada pusat baris:
       *   bagian atas kotak (dalam mm, Y ke atas)   = y + asc*uk
       *   bagian bawah kotak                        = y + desc*uk
       *   pusat kotak                               = y + (asc + desc)/2 * uk
       * Ingin pusat kotak tepat di baris itu (cantiknya, (asc+desc)/2 ≈ 0,355
       * untuk Geist sehingga koreksinya kecil tetapi bukan nol):
       *   y = pusatBaris - (asc + desc)/2 * uk
       *
       * Koordinat baris di SVG memakai Y ke BAWAH, jadi `pusatBaris` = pusat
       * blok + j * tinggi baris (tidak perlu dibalik karena seluruh grup
       * stiker berada di ruang SVG).
       */
      const asc = opsi.font.ascender / opsi.font.unitsPerEm;
      const desc = opsi.font.descender / opsi.font.unitsPerEm;
      const pusatBaris = pusatBlok + j * tinggiBaris;
      const dasar = pusatBaris - ((asc + desc) / 2) * uk;

      /*
       * SUMBU Y — jebakan yang tertangkap HANYA lewat render, bukan lewat tes,
       * dan butuh DUA kali perbaikan.
       *
       * Fakta: `getPath(text, x, y, size)` menghasilkan glyph yang tumbuh KE
       * ATAS dari baseline `y` (huruf kecil naik, descender turun). SVG juga
       * punya Y ke bawah, tetapi itu tidak membuat glyph-nya terbalik: yang
       * membuat terbalik adalah saya MEMBALIK bidangnya.
       *
       * Percobaan 1: <g transform="translate(0 tinggi) scale(1 -1)"> — semua
       *              huruf tercermin dan urutan baris terbalik.
       * Percobaan 2: <path transform="translate(0 2*dasar) scale(1 -1)"> —
       *              MASIH tercermin; membalik di level path sama saja.
       *
       * Yang benar: JANGAN membalik sama sekali. Hitung baseline langsung
       * dalam koordinat SVG:
       *   garis dasar baris (SVG) = pusatBaris + (asc + desc)/2 * uk
       * karena bagian atas glyph (asc, positif ke atas) menjadi LEBIH KECIL
       * dalam koordinat SVG, sehingga baseline harus digeser ke bawah.
       */
      const dasarSvg = pusatBaris + ((asc + desc) / 2) * uk;
      const jalur = opsi.font.getPath(teks, xTeks, dasarSvg, uk).toPathData(2);
      if (jalur) {
        huruf += teks.length;
        isi.push(`      <path d="${jalur}" fill="${esc(warna(opsi.warnaTeks))}" />`);
      }
    });

    isi.push('  </g>');
  }

  const svg = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(lbrLembar)}mm" height="${n(tgiLembar)}mm" viewBox="0 0 ${n(lbrLembar)} ${n(tgiLembar)}">`,
    '  <!-- Huruf sudah menjadi bentuk (path). Tidak ada teks hidup, jadi tidak ada font yang diminta. -->',
    `  <rect x="0" y="0" width="${n(lbrLembar)}" height="${n(tgiLembar)}" fill="#ffffff" />`,
    ...isi,
    '</svg>',
  ].join('\n');

  return { svg, lembar: 1, stiker: akhir - awal, huruf, hurufHilang: [...hilang] };
}

// ---------------------------------------------------------------------------
// Ekspor SVG outline untuk tata letak baru (multi-bentuk + multi-baris)
// ---------------------------------------------------------------------------

export interface OpsiSvgVektor {
  /** Stiker yang sudah di-fitting. */
  daftar: FittedSticker[];
  pengaturan: StickerSettings;
  /** Opsional: grid yang sudah dihitung; default dari pengaturan. */
  grid?: ComputedGridLayout;
  /** Font opentype.js yang sudah di-parse. */
  font: FontOutline;
  /** Indeks halaman 0-based. */
  halaman: number;
}

function warnaRgbDariHex(hex: string): string {
  const bersih = hex.replace('#', '').trim();
  const penuh =
    bersih.length === 3
      ? bersih
          .split('')
          .map((c) => c + c)
          .join('')
      : bersih;
  if (!/^[0-9a-f]{6}$/i.test(penuh)) throw new Error(`warna tidak sah: ${hex}`);
  const r = parseInt(penuh.slice(0, 2), 16);
  const g = parseInt(penuh.slice(2, 4), 16);
  const b = parseInt(penuh.slice(4, 6), 16);
  return `rgb(${r} ${g} ${b})`;
}

/**
 * SVG outline untuk tata letak baru: setiap huruf menjadi `<path>`, tidak ada
 * `<text>`/`font-family`. Canvas mengikuti `pdfCanvasMode` (solid atau
 * transparan) dan bentuk mengikuti jalur yang sama dengan pratinjau/PDF.
 */
export function buatSvgStikerVektor(opsi: OpsiSvgVektor): HasilSvg {
  const { pengaturan } = opsi;
  const grid = opsi.grid ?? computeGridLayout(pengaturan.layout, pengaturan.shape);
  const daftar = opsi.daftar;
  const perLembar = grid.stickersPerPage;
  const mulai = Math.max(0, opsi.halaman) * perLembar;
  const akhir = Math.min(daftar.length, mulai + perLembar);
  const pageStickers = daftar.slice(mulai, akhir);

  const lbrLembar = grid.sheetWidthMm;
  const tgiLembar = grid.sheetHeightMm;
  const modeCanvas = pengaturan.pdfCanvasMode;
  const adaCanvas = modeCanvas !== 'text-only';
  const denganOutline = modeCanvas === 'canvas-with-outline';
  const slotCount =
    adaCanvas && pengaturan.showEmptyCutLines ? perLembar : pageStickers.length;

  const isi: string[] = [];
  let huruf = 0;
  const hilang = new Set<string>();

  const canvasFill = warnaRgbDariHex(pengaturan.canvasColor);
  const textFill = warnaRgbDariHex(pengaturan.textColor);
  const outlineStroke = denganOutline
    ? warnaRgbDariHex(pengaturan.outlineColor)
    : null;
  const outlineWidth = Math.max(0.05, pengaturan.outlineWidthMm);

  const capHeightUnits =
    opsi.font.tables?.os2?.sCapHeight ?? opsi.font.ascender * 0.72;
  const capRatio = capHeightUnits / opsi.font.unitsPerEm;

  const shapePath = buildStickerShapeSvgPath(
    0,
    0,
    grid.stickerWidthMm,
    grid.stickerHeightMm,
    pengaturan.shape,
    pengaturan.cornerRadiusMm,
  );

  for (let slot = 0; slot < slotCount; slot++) {
    const fitted = pageStickers[slot];
    const punyaTeks = Boolean(fitted && fitted.lines.some((l) => l.text.length > 0));
    if (!adaCanvas && !punyaTeks) continue;

    const { xMm, yMm } = getStickerPositionForLayout(slot, grid);
    isi.push(`  <g transform="translate(${n(xMm)} ${n(yMm)})">`);

    if (adaCanvas) {
      const outlineAttr = denganOutline
        ? ` stroke="${outlineStroke}" stroke-width="${n(outlineWidth)}"`
        : '';
      isi.push(
        `    <path d="${esc(shapePath)}" fill="${canvasFill}"${outlineAttr} />`,
      );
    }

    if (fitted && fitted.lines.length > 0) {
      const yPositions = getLineYPositionsMm(
        0,
        fitted.lines.map((l) => l.fontSizePt),
        grid.stickerHeightMm,
      );

      fitted.lines.forEach((line, lineIdx) => {
        if (!line.text) return;
        for (const ch of line.text) {
          if (opsi.font.charToGlyph(ch).index === 0 && ch.trim()) hilang.add(ch);
        }

        const lebarTeksMm =
          opsi.font.getAdvanceWidth(line.text, line.fontSizePt) * PT_TO_MM;
        const xTeks = (grid.stickerWidthMm - lebarTeksMm) / 2;
        const baseline =
          yPositions[lineIdx] + (capRatio / 2) * line.fontSizePt * PT_TO_MM;
        const jalur = opsi.font
          .getPath(line.text, xTeks, baseline, line.fontSizePt)
          .toPathData(2);
        if (jalur) {
          huruf += line.text.length;
          isi.push(`    <path d="${jalur}" fill="${textFill}" />`);
        }
      });
    }

    isi.push('  </g>');
  }

  const svg = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(lbrLembar)}mm" height="${n(tgiLembar)}mm" viewBox="0 0 ${n(lbrLembar)} ${n(tgiLembar)}">`,
    '  <!-- Huruf sudah menjadi bentuk (path). Tidak ada teks hidup, jadi tidak ada font yang diminta. -->',
    `  <rect x="0" y="0" width="${n(lbrLembar)}" height="${n(tgiLembar)}" fill="#ffffff" />`,
    ...isi,
    '</svg>',
  ].join('\n');

  return {
    svg,
    lembar: 1,
    stiker: pageStickers.length,
    huruf,
    hurufHilang: [...hilang],
  };
}

/**
 * Berapa lembar yang akan dihasilkan — dipakai UI untuk memberi tahu pengguna
 * bahwa SVG diekspor per lembar (SVG tidak punya halaman).
 */
export function jumlahBerkasSvg(total: number, perLembar: number): number {
  if (perLembar <= 0) return 0;
  return Math.ceil(total / perLembar);
}
