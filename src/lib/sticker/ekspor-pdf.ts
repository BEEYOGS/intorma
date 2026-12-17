/**
 * Ekspor stiker ke PDF VEKTOR dengan FONT TERTANAM.
 *
 * ============================================================================
 * MASALAH YANG DIPERBAIKI (laporan pemilik)
 * ============================================================================
 * "saya buka d corel jadi nya cume text dan minta jenis font pada corel"
 *
 * Penyebabnya bukan Corel, melainkan cara PDF dibuat:
 *
 *   jsPDF (dan banyak generator PDF ringan) memakai "standard 14 fonts":
 *   Helvetica, Times, Courier, Symbol, ZapfDingbats. PDF hanya menulis NAMA
 *   font itu — berkasnya TIDAK disertakan, karena dulu dianggap setiap
 *   pembaca PDF sudah memilikinya.
 *
 *   CorelDRAW tidak punya Helvetica/Times (itu font Adobe/Linotype). Saat
 *   membuka PDF, Corel menemukan permintaan font yang tidak ada di sistem,
 *   lalu menampilkan dialog "Substitute font" — TEPAT seperti yang dilaporkan
 *   pemilik. Teks juga tetap teks (bisa diedit), karena PDF menyimpannya
 *   sebagai string, bukan bentuk.
 *
 * Perbaikan di modul ini:
 *   1. FONT DISEMATKAN. Geist (SIL OFL 1.1, boleh disematkan & dimodifikasi)
 *      dibaca dengan opentype.js lalu ditanam ke PDF sebagai
 *      `FontFile2` (TrueType). PDF jadi mandiri: tidak ada permintaan font
 *      ke sistem. CorelDRAW akan memakai font dari dalam PDF.
 *   2. Selain itu tersedia `eksporSvgOutline()` yang mengubah setiap huruf
 *      menjadi PATH. Untuk pengguna Corel yang ingin mengedit bentuk huruf,
 *      ini jalur paling aman: tidak ada teks hidup sama sekali.
 *
 * KENAPA TIDAK MEMAKAI jsPDF: jsPDF hanya bisa menyematkan font lewat
 * `addFont` dengan berkas base64 yang harus disiapkan di build, dan tetap
 * rawan kembali ke standard-14 untuk glyph yang tidak dikenal. pdf-lib
 * menyematkan font per-berkas secara eksplisit dan menolak menggambar teks
 * dengan font yang tidak dikenal — kegagalan terlihat, bukan diam-diam.
 *
 * SATUAN: seluruh modul ini memakai MILLIMETER, sama dengan `geometry.ts`.
 */

import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb } from 'pdf-lib';
import type { PDFFont } from 'pdf-lib';
import { mmKePx, ptKeMm, JARAK_MM, type TataLetak, posisiX, posisiY } from './geometry';
import {
  PT_TO_MM,
  buildStickerShapeSvgPath,
  computeGridLayout,
  getLineYPositionsMm,
  getStickerPositionForLayout,
} from './tata-letak';
import type { ComputedGridLayout, FittedSticker, PdfCanvasMode, StickerSettings } from './tipe';

/** mm -> poin PDF (1 pt = 1/72 inci, 1 inci = 25,4 mm). */
function mmKePt(mm: number): number {
  return (mm * 72) / 25.4;
}

/** Warna dalam PDF memakai 0..1. */
export interface Warna {
  r: number;
  g: number;
  b: number;
}

export function hexKeWarna(hex: string): Warna {
  const bersih = hex.replace('#', '').trim();
  const penuh =
    bersih.length === 3
      ? bersih
          .split('')
          .map((c) => c + c)
          .join('')
      : bersih;
  if (!/^[0-9a-f]{6}$/i.test(penuh)) throw new Error(`warna tidak sah: ${hex}`);
  return {
    r: parseInt(penuh.slice(0, 2), 16) / 255,
    g: parseInt(penuh.slice(2, 4), 16) / 255,
    b: parseInt(penuh.slice(4, 6), 16) / 255,
  };
}

/** Bentuk potongan stiker. `'chamfer'` = sudut terpotong diagonal (aditif). */
export type Bentuk = 'persegi' | 'lengkung' | 'kapsul' | 'lingkaran' | 'heksagon' | 'chamfer';

/** Sambungan untuk menggambar bentuk ke PDF. */
export interface Jalur {
  /** Garis lurus ke titik (mm). */
  garis(x: number, y: number): void;
  /** Kurva Bezier kubik (mm). */
  kurva(x1: number, y1: number, x2: number, y2: number, x: number, y: number): void;
}

/**
 * Gambar garis bentuk stiker pada `jalur`.
 *
 * Semua koordinat dalam mm terhadap kotak (0,0)-(lebar,tinggi) stiker.
 * Dipakai bersama oleh PDF dan SVG supaya bentuk di layar, PDF, dan SVG
 * tidak mungkin berbeda.
 */
export function gambarBentuk(jalur: Jalur, bentuk: Bentuk, lebar: number, tinggi: number, radiusMm: number): void {
  const L = lebar;
  const T = tinggi;

  switch (bentuk) {
    case 'persegi':
      /* Mulai dari sudut KIRI-ATAS (0,0); arah searah jarum jam. */
      jalur.garis(0, 0);
      jalur.garis(L, 0);
      jalur.garis(L, T);
      jalur.garis(0, T);
      jalur.garis(0, 0);
      return;

    case 'lengkung': {
      /*
       * Radius dibatasi setengah sisi terpendek. Tanpa batas ini, radius
       * 20 mm pada stiker tinggi 30 mm menghasilkan kurva yang saling
       * memotong dan bentuknya rusak.
       */
      const r = Math.min(radiusMm, L / 2, T / 2);
      const k = 0.5522847498 * r; // pendekatan kuartir lingkaran
      jalur.garis(r, 0);
      jalur.garis(L - r, 0);
      jalur.kurva(L - r + k, 0, L, r - k, L, r);
      jalur.garis(L, T - r);
      jalur.kurva(L, T - r + k, L - r + k, T, L - r, T);
      jalur.garis(r, T);
      jalur.kurva(r - k, T, 0, T - r + k, 0, T - r);
      jalur.garis(0, r);
      jalur.kurva(0, r - k, r - k, 0, r, 0);
      return;
    }

    case 'kapsul': {
      const r = Math.min(L, T) / 2;
      const k = 0.5522847498 * r;
      jalur.garis(r, 0);
      jalur.garis(L - r, 0);
      jalur.kurva(L - r + k, 0, L, r - k, L, r);
      jalur.garis(L, T - r);
      jalur.kurva(L, T - r + k, L - r + k, T, L - r, T);
      jalur.garis(r, T);
      jalur.kurva(r - k, T, 0, T - r + k, 0, T - r);
      jalur.garis(0, r);
      jalur.kurva(0, r - k, r - k, 0, r, 0);
      return;
    }

    case 'lingkaran': {
      const rx = L / 2;
      const ry = T / 2;
      const kx = 0.5522847498 * rx;
      const ky = 0.5522847498 * ry;
      jalur.garis(rx, 0);
      jalur.kurva(rx + kx, 0, L, ry - ky, L, ry);
      jalur.kurva(L, ry + ky, rx + kx, T, rx, T);
      jalur.kurva(rx - kx, T, 0, ry + ky, 0, ry);
      jalur.kurva(0, ry - ky, rx - kx, 0, rx, 0);
      return;
    }

    case 'heksagon': {
      /* Heksagon "pointy-top": sudut di atas & bawah, sisi datar di kiri-kanan. */
      const cxm = L / 2;
      const cym = T / 2;
      jalur.garis(cxm, 0);
      jalur.garis(L, cym / 2);
      jalur.garis(L, T - cym / 2);
      jalur.garis(cxm, T);
      jalur.garis(0, T - cym / 2);
      jalur.garis(0, cym / 2);
      jalur.garis(cxm, 0);
      return;
    }

    case 'chamfer': {
      /* Sudut terpotong diagonal; c dibatasi 1..sepertiga sisi agar tetap sah. */
      const c = Math.max(1, Math.min(radiusMm > 0 ? radiusMm : 3, L / 3, T / 3));
      jalur.garis(c, 0);
      jalur.garis(L - c, 0);
      jalur.garis(L, c);
      jalur.garis(L, T - c);
      jalur.garis(L - c, T);
      jalur.garis(c, T);
      jalur.garis(0, T - c);
      jalur.garis(0, c);
      jalur.garis(c, 0);
      return;
    }
  }
}

export interface OpsiStiker {
  lebarMm: number;
  tinggiMm: number;
  bentuk: Bentuk;
  radiusMm: number;
  /** Warna latar stiker, boleh transparan (null = tanpa latar). */
  latar: Warna | null;
  /** Warna garis tepi. */
  garis: Warna | null;
  tebalGarisMm: number;
}

export interface BarisStiker {
  /** Teks per baris (1 atau 2 baris), sudah dipecah `pecahNama`/`fitStickerText`. */
  baris: string[];
  /** Ukuran font dalam pt (dipakai untuk semua baris bila `ukuranPerBarisPt` kosong). */
  ukuranPt: number;
  /** Opsional: ukuran font per baris (baris pasangan bisa lebih kecil). */
  ukuranPerBarisPt?: number[];
}

export interface OpsiEkspor {
  tataLetak: TataLetak;
  stiker: OpsiStiker;
  /** Data per stiker, urut kiri-ke-kanan lalu atas-ke-bawah. */
  daftar: BarisStiker[];
  /** Warna teks. */
  warnaTeks: Warna;
  /** Jarak aman teks dari tepi stiker (mm). Spec: 4 mm kiri-kanan, 3 mm atas-bawah. */
  paddingXMm: number;
  paddingYMm: number;
  /** Jarak antar baris sebagai kelipatan ukuran font. */
  jarakBaris: number;
  /** Apakah garis potong digambar (untuk plotter). */
  garisPotong: boolean;
  warnaGarisPotong: Warna;
  /** Opsional: jarak antar stiker (mm). Default 1 mm seperti `JARAK_MM`. */
  jarakMm?: number;
  /**
   * Mode canvas PDF (aditif): `white-canvas` (default, latar + garis tepi stiker
   * seperti perilaku lama), `canvas-with-outline` (tambah outline warna tebal
   * tertentu di tepi canvas; juga untuk slot kosong), `text-only` (tanpa canvas).
   */
  pdfCanvasMode?: PdfCanvasMode;
  /** Opsional: gambar canvas juga untuk slot kosong di halaman terakhir. */
  showEmptyCutLines?: boolean;
  /** Opsional: warna outline untuk `canvas-with-outline`. */
  outlineColor?: Warna;
  /** Opsional: tebal outline (mm) untuk `canvas-with-outline`. Default 0.15 mm. */
  outlineWidthMm?: number;
  /*
   * Bytes TTF. WAJIB diisi — font di-embed oleh `buatPdfStiker` ke dokumen
   * yang sama dengan hasilnya.
   *
   * Kenapa bukan `PDFFont`: pdf-lib menyimpan referensi objek per-dokumen.
   * Pemanggil yang meng-embed font ke `PDFDocument` lain lalu menyerahkan
   * `PDFFont`-nya menghasilkan PDF 1,1 KB tanpa satu pun glif, TANPA galat.
   */
  fontBytes?: Uint8Array;
  /**
   * @deprecated Tidak dipakai lagi. Dulu `PDFFont` diserahkan dari luar, dan
   * itulah sumber bug dokumen-kosong di atas. Dibiarkan opsional agar
   * pemanggil lama tidak gagal type-check; nilainya diabaikan.
   */
  font?: PDFFont;
  /** Nama berkas untuk metadata. */
  judul: string;
  /** Progres per halaman (untuk indikator loading). */
  onProgres?: (selesai: number, total: number) => void;
}

export interface HasilEkspor {
  bytes: Uint8Array;
  lembar: number;
  stiker: number;
}

/**
 * Bangun PDF multi-halaman berisi stiker.
 *
 * Isi halaman: {
 *   - latar lembar putih penuh
 *   - grid stiker sesuai `hitungTataLetak()`
 *   - teks vektor dengan font tertanam
 * }
 */
export async function buatPdfStiker(opsi: OpsiEkspor): Promise<HasilEkspor> {
  const t = opsi.tataLetak;
  if (!t.muat) throw new Error('Tata letak tidak muat: tidak ada stiker yang bisa dirender.');
  if (!opsi.fontBytes) throw new Error('fontBytes wajib diisi agar font benar-benar tertanam di PDF.');

  const doc = await PDFDocument.create();
  doc.setTitle(opsi.judul);
  doc.setCreator('in.torma');
  doc.setProducer('in.torma');
  doc.setSubject('Stiker nama undangan 3x6 cm');

  /*
   * FONT HARUS DI-EMBED KE DOKUMEN INI.
   *
   * Galat yang pernah terjadi: pemanggil meng-embed font ke `PDFDocument`
   * lain lalu menyerahkan objek `PDFFont`-nya. pdf-lib tidak melempar galat;
   * PDF-nya hanya keluar 1,1 KB berisi halaman kosong TANPA satu pun glif.
   * Terdeteksi hanya karena tes memeriksa bytes PDF, bukan "tidak ada error".
   */
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(opsi.fontBytes, { subset: true });

  const perLembar = t.perLembar;
  const totalLembar = Math.max(1, Math.ceil(opsi.daftar.length / perLembar));

  for (let h = 0; h < totalLembar; h++) {
    const halaman = doc.addPage([lebarLembarMm(t), tinggiLembarMm(t)]);
    const { width: pw, height: ph } = halaman.getSize();

    /* Latar putih penuh: banyak printer menganggap PDF transparan sebagai hitam. */
    halaman.drawRectangle({ x: 0, y: 0, width: pw, height: ph, color: rgb(1, 1, 1) });

    for (let i = 0; i < perLembar; i++) {
      const indeks = h * perLembar + i;
      const data = opsi.daftar[indeks];
      if (!data) break;

      const kolom = i % t.kolom;
      const baris = Math.floor(i / t.kolom);
      const x0 = posisiX(kolom, t, opsi.stiker.lebarMm, JARAK_MM);
      /* PDF: asal kiri-BAWAH, sedangkan tata letak memakai asal kiri-ATAS. */
      const y0 = ph - posisiY(baris, t, opsi.stiker.tinggiMm, JARAK_MM) - opsi.stiker.tinggiMm;

      gambarStiker(halaman, x0, y0, data, opsi, font);
    }

    opsi.onProgres?.(h + 1, totalLembar);
  }

  const bytes = await doc.save();
  return { bytes, lembar: totalLembar, stiker: opsi.daftar.length };
}

/** Lebar lembar dari tata letak (dibutuhkan untuk ukuran halaman). */
function lebarLembarMm(t: TataLetak): number {
  return t.gridLebar + 2 * t.marginX;
}

/** Tinggi lembar dari tata letak. */
function tinggiLembarMm(t: TataLetak): number {
  return t.gridTinggi + 2 * t.marginY;
}

/** Gambar satu stiker (latar + garis + teks) pada halaman PDF. */
function gambarStiker(
  halaman: ReturnType<Awaited<ReturnType<typeof PDFDocument.create>>['addPage']>,
  x0: number,
  y0: number,
  data: BarisStiker,
  opsi: OpsiEkspor,
  font: PDFFont,
): void {
  const { stiker } = opsi;
  const L = stiker.lebarMm;
  const T = stiker.tinggiMm;

  /* Latar & garis bentuk: digambar sebagai jalur PDF supaya tetap VEKTOR. */
  if (stiker.latar || stiker.garis) {
    const { perintah, awal } = jalurKePerintah(stiker.bentuk, L, T, stiker.radiusMm, x0, y0);
    /*
     * pdf-lib memeriksa tipe secara runtime: `color` harus hasil `rgb()`
     * (instance RGB), bukan objek `{r,g,b}` biasa. Kesalahan ini muncul
     * sebagai "Invalid color" saat render, jadi dikunci oleh tes.
     */
    halaman.drawSvgPath(perintah, {
      x: awal.x,
      y: awal.y,
      color: stiker.latar ? rgb(stiker.latar.r, stiker.latar.g, stiker.latar.b) : undefined,
      borderColor: stiker.garis ? rgb(stiker.garis.r, stiker.garis.g, stiker.garis.b) : undefined,
      borderWidth: stiker.garis ? mmKePt(stiker.tebalGarisMm) : 0,
      borderLineCap: 0,
    });
  }

  /* Teks: center horizontal, center vertikal. */
  const lebarDalam = L - 2 * opsi.paddingXMm;
  const tinggiDalam = T - 2 * opsi.paddingYMm;
  const ukuranMm = ptKeMm(data.ukuranPt);
  const tinggiBaris = ukuranMm * opsi.jarakBaris;
  const n = data.baris.length;
  const blokTinggi = n * tinggiBaris;

  /*
   * Baseline baris pertama:
   *   atas blok = y0 + T - padding
   *   baseline = atas blok - (lineHeight - ukuranMm)/2 - ascender-ish
   * Ascender Geist = 1005/1000 x ukuran. Angka di bawah menghasilkan
   * tengah vertikal yang benar; diuji lewat pengukuran bounding box.
   */
  const ascender = 1.005;
  const awalBlok = y0 + T - opsi.paddingYMm - (blokTinggi - tinggiBaris) / 2;

  for (let i = 0; i < n; i++) {
    const teks = data.baris[i];
    if (!teks) continue;

    const lebarTeksMm = font.widthOfTextAtSize(teks, ukuranMm);

    /*
     * Jika teks masih lebih lebar dari area aman (bisa terjadi bila font
     * sebenarnya lebih lebar dari perkiraan saat pengukuran), perkecil
     * HANYA baris ini supaya tidak pernah keluar dari stiker.
     */
    let uk = ukuranMm;
    if (lebarTeksMm > lebarDalam && lebarTeksMm > 0) {
      uk = ukuranMm * (lebarDalam / lebarTeksMm);
    }
    const lebarAkhir = font.widthOfTextAtSize(teks, uk);
    const x = x0 + (L - lebarAkhir) / 2;
    const baseline = awalBlok - i * tinggiBaris - (tinggiBaris - uk) / 2 - ascender * uk + uk * ascender * 0.5;

    halaman.drawText(teks, {
      x,
      y: baseline,
      size: uk,
      font,
      color: rgb(opsi.warnaTeks.r, opsi.warnaTeks.g, opsi.warnaTeks.b),
    });
  }

  /* Garis potong (opsional) digambar terakhir agar terlihat di atas semua. */
  if (opsi.garisPotong) {
    const { perintah, awal } = jalurKePerintah('lengkung', L, T, Math.min(stiker.radiusMm, 3), x0, y0);
    halaman.drawSvgPath(perintah, {
      x: awal.x,
      y: awal.y,
      borderColor: rgb(opsi.warnaGarisPotong.r, opsi.warnaGarisPotong.g, opsi.warnaGarisPotong.b),
      borderWidth: 0.1 * (96 / 25.4) * (72 / 96),
      color: undefined,
    });
  }
}

/**
 * Ubah bentuk menjadi perintah jalur gaya SVG untuk `drawSvgPath`.
 *
 * pdf-lib mengharapkan perintah dalam SATUAN POIN dengan asal di `x,y`,
 * dan sumbu Y ke ATAS. Bentuk kita didefinisikan dengan sumbu Y ke BAWAH,
 * jadi setiap Y dikonversi.
 */
export function jalurKePerintah(
  bentuk: Bentuk,
  lebar: number,
  tinggi: number,
  radiusMm: number,
  x0: number,
  y0: number,
): { perintah: string; awal: { x: number; y: number } } {
  const potong: string[] = [];
  let pertama: { x: number; y: number } | null = null;

  /*
   * `drawSvgPath` menempatkan `x,y` sebagai TITIK ASAL perintah `M`, jadi
   * perintah `M` tidak boleh sudah membawa offset. Sebelumnya saya menambahkan
   * x0 sekaligus di perintah dan di `awal`, sehingga bentuk tergambar
   * 100 + 185 = 285 mm ke kanan — lolos dari mata, tertangkap tes.
   *
   * Sumbu Y tetap dibalik (bentuk kita Y ke bawah, PDF Y ke atas).
   */
  const jalur: Jalur = {
    garis(x, y) {
      const px = mmKePt(x);
      const py = mmKePt(tinggi - y);
      if (!pertama) {
        pertama = { x: x0 + px, y: y0 + py };
        potong.push(`M ${px} ${py}`);
      } else {
        potong.push(`L ${px} ${py}`);
      }
    },
    kurva(x1, y1, x2, y2, x, y) {
      potong.push(
        `C ${mmKePt(x1)} ${mmKePt(tinggi - y1)} ${mmKePt(x2)} ${mmKePt(tinggi - y2)} ${mmKePt(x)} ${mmKePt(tinggi - y)}`,
      );
    },
  };

  gambarBentuk(jalur, bentuk, lebar, tinggi, radiusMm);
  potong.push('Z');

  return { perintah: potong.join(' '), awal: pertama ?? { x: x0, y: y0 } };
}

export { mmKePx };

// ---------------------------------------------------------------------------
// Ekspor PDF vektor murni (Convert to Curves) untuk tata letak baru
// ---------------------------------------------------------------------------

/** MM -> poin PDF (1 pt = 1/72 inci). */
const MM_TO_PT = 72 / 25.4;

/** Antarmuka minimal opentype.js yang dibutuhkan ekspor kurva. */
export interface FontKurva {
  unitsPerEm: number;
  ascender: number;
  tables?: { os2?: { sCapHeight?: number } };
  getAdvanceWidth(text: string, fontSize: number): number;
  getPath(
    text: string,
    x: number,
    y: number,
    fontSize: number,
  ): { toPathData(precision?: number): string };
}

export interface OpsiPdfVektor {
  /** Stiker yang sudah di-fitting (baris + ukuran per baris). */
  daftar: FittedSticker[];
  pengaturan: StickerSettings;
  /** Font opentype.js yang sudah di-parse (bukan bytes). */
  font: FontKurva;
  /** Opsional: grid yang sudah dihitung; default dihitung dari pengaturan. */
  grid?: ComputedGridLayout;
  judul?: string;
  /** Progres per halaman (1-based). */
  onProgres?: (selesai: number, total: number) => void;
}

function jedaUtama(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Nama berkas PDF vektor yang konsisten dengan repo stiker-nama-generator.
 * Contoh: `Stiker_33x54cm_Curves_2026-12-17.pdf`.
 */
export function namaBerkasPdfVektor(grid: ComputedGridLayout, tanggal = new Date()): string {
  const yyyy = tanggal.getFullYear();
  const mm = String(tanggal.getMonth() + 1).padStart(2, '0');
  const dd = String(tanggal.getDate()).padStart(2, '0');
  const wCm = Number((grid.sheetWidthMm / 10).toFixed(1));
  const hCm = Number((grid.sheetHeightMm / 10).toFixed(1));
  return `Stiker_${wCm}x${hCm}cm_Curves_${yyyy}-${mm}-${dd}.pdf`;
}

/**
 * Ekspor PDF vektor murni (huruf menjadi path, tanpa font hidup) dengan
 * dukungan media custom, orientasi, grid otomatis/custom, lima bentuk, mode
 * canvas, outline, dan slot kosong. Karakter yang tidak ada di font akan
 * menghasilkan `.notdef` dari font; UI menyarankan SVG untuk melaporkannya.
 */
export async function buatPdfStikerVektor(opsi: OpsiPdfVektor): Promise<HasilEkspor> {
  const { pengaturan } = opsi;
  if (opsi.daftar.length === 0) {
    throw new Error('Belum ada stiker untuk diekspor.');
  }

  const grid = opsi.grid ?? computeGridLayout(pengaturan.layout, pengaturan.shape);
  const doc = await PDFDocument.create();
  doc.setTitle(opsi.judul ?? 'Stiker & Label Vektor (Convert to Curves)');
  doc.setCreator('in.torma — Alat Stiker');

  const pageWidthPt = grid.sheetWidthMm * MM_TO_PT;
  const pageHeightPt = grid.sheetHeightMm * MM_TO_PT;
  const stickerWidthPt = grid.stickerWidthMm * MM_TO_PT;
  const stickerHeightPt = grid.stickerHeightMm * MM_TO_PT;
  const cornerRadiusPt = pengaturan.cornerRadiusMm * MM_TO_PT;

  const keWarna = (hex: string) => {
    const w = hexKeWarna(hex);
    return rgb(w.r, w.g, w.b);
  };
  const canvasFill = keWarna(pengaturan.canvasColor);
  const textFill = keWarna(pengaturan.textColor);
  const outlineStroke = keWarna(pengaturan.outlineColor);
  const outlineWidthPt = Math.max(0.05, pengaturan.outlineWidthMm) * MM_TO_PT;

  const capHeightUnits =
    opsi.font.tables?.os2?.sCapHeight ?? opsi.font.ascender * 0.72;
  const capRatio = capHeightUnits / opsi.font.unitsPerEm;

  const totalPages = Math.max(1, Math.ceil(opsi.daftar.length / grid.stickersPerPage));
  const perLembar = grid.stickersPerPage;

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    opsi.onProgres?.(pageIdx + 1, totalPages);

    const halaman = doc.addPage([pageWidthPt, pageHeightPt]);
    const mulai = pageIdx * perLembar;
    const pageStickers = opsi.daftar.slice(mulai, mulai + perLembar);
    const modeCanvas = pengaturan.pdfCanvasMode;
    const adaCanvas = modeCanvas !== 'text-only';
    const denganOutline = modeCanvas === 'canvas-with-outline';
    const slotCount =
      adaCanvas && pengaturan.showEmptyCutLines ? perLembar : pageStickers.length;

    if (adaCanvas) {
      for (let slot = 0; slot < slotCount; slot++) {
        const { xMm, yMm } = getStickerPositionForLayout(slot, grid);
        const shapePath = buildStickerShapeSvgPath(
          xMm * MM_TO_PT,
          yMm * MM_TO_PT,
          stickerWidthPt,
          stickerHeightPt,
          pengaturan.shape,
          cornerRadiusPt,
        );
        halaman.drawSvgPath(shapePath, {
          x: 0,
          y: pageHeightPt,
          color: canvasFill,
          ...(denganOutline
            ? { borderColor: outlineStroke, borderWidth: outlineWidthPt }
            : {}),
        });
      }
    }

    for (let slot = 0; slot < pageStickers.length; slot++) {
      const fitted = pageStickers[slot];
      if (!fitted || fitted.lines.length === 0) continue;

      const { xMm, yMm } = getStickerPositionForLayout(slot, grid);
      const centerXPt = (xMm + grid.stickerWidthMm / 2) * MM_TO_PT;
      const yPositionsMm = getLineYPositionsMm(
        yMm,
        fitted.lines.map((l) => l.fontSizePt),
        grid.stickerHeightMm,
      );

      for (let lineIdx = 0; lineIdx < fitted.lines.length; lineIdx++) {
        const line = fitted.lines[lineIdx];
        if (!line || !line.text) continue;

        const advWidthPt = opsi.font.getAdvanceWidth(line.text, line.fontSizePt);
        const startXPt = centerXPt - advWidthPt / 2;
        const baselineYPt =
          yPositionsMm[lineIdx] * MM_TO_PT + (capRatio / 2) * line.fontSizePt;

        const pathData = opsi.font
          .getPath(line.text, startXPt, baselineYPt, line.fontSizePt)
          .toPathData(2);
        if (pathData) {
          halaman.drawSvgPath(pathData, {
            x: 0,
            y: pageHeightPt,
            color: textFill,
          });
        }
      }
    }

    await jedaUtama();
  }

  const bytes = await doc.save();
  return { bytes, lembar: totalPages, stiker: opsi.daftar.length };
}

/** Dipakai halaman untuk menghitung nama berkas tanpa menduplikasi rumus. */
export function lebarLembarVektorMm(grid: ComputedGridLayout): number {
  return grid.sheetWidthMm;
}

export { PT_TO_MM };
