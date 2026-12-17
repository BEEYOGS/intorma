/**
 * Uji PDF memakai pdf-lib di Node (tanpa browser) lalu MEMERIKSA ISI BERKAS.
 *
 * Inilah pembuktian untuk keluhan pemilik: "saya buka d corel jadi nya cume
 * text dan minta jenis font pada corel".
 *
 * Cara memeriksanya tidak boleh "percaya" bahwa font sudah tertanam â€” berkas
 * PDF adalah teks + stream biner, jadi pemeriksaannya dilakukan pada BYTES:
 *   1. Harus ada `/FontFile2` (TrueType tertanam) â€” bukan `/Type1` base font.
 *   2. `/BaseFont` harus menyebut `Geist`, BUKAN `Helvetica`/`Times`.
 *   3. `/Encoding /WinAnsiEncoding` tanpa font tertanam = tanda standard-14.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import zlib from 'node:zlib';
import { PDFDocument } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import opentype from 'opentype.js';
import {
  buatPdfStiker,
  buatPdfStikerVektor,
  hexKeWarna,
  gambarBentuk,
  jalurKePerintah,
  lebarLembarVektorMm,
  namaBerkasPdfVektor,
  type FontKurva,
  type OpsiPdfVektor,
} from './ekspor-pdf';
import { hitungTataLetak, ptKeMm, posisiX, posisiY } from './geometry';
import type { OpsiEkspor } from './ekspor-pdf';
import { computeGridLayout, DEFAULT_LAYOUT_CONFIG } from './tata-letak';
import { daftarkanFontStiker, fitStickerText } from './fit-teks';
import type { FittedSticker, StickerSettings } from './tipe';

const akar = process.cwd();
const FONT = join(akar, 'public', 'fonts', 'Geist-SemiBold.ttf');

/** Muat font Geist ke PDFDocument baru. */
async function siapkanFont() {
  const bytes = readFileSync(FONT);
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(bytes, { subset: true });
  return { doc, font };
}

test('font Geist tersedia & bisa dibaca opentype (prasyarat)', () => {
  assert.ok(existsSync(FONT), 'public/fonts/Geist-SemiBold.ttf hilang');
  const buf = readFileSync(FONT);
  const f = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  assert.ok(f.numGlyphs > 900, `glyph terlalu sedikit: ${f.numGlyphs}`);
  assert.equal(f.unitsPerEm, 1000);
  /* Karakter Indonesia dasar harus ada, bukan .notdef */
  for (const ch of ['A', 'a', 'Ã©', '&', '.', ',', 'S', '/']) {
    assert.notEqual(f.charToGlyph(ch).index, 0, `glyph '${ch}' tidak ada (notdef)`);
  }
});

/**
 * Baca SEMUA teks PDF, termasuk objek yang dikemas pdf-lib ke dalam
 * `/Type /ObjStm` (stream terkompresi Flate).
 *
 * KENAPA: percobaan pertama saya mencari `/FontFile2` di teks mentah dan
 * hasilnya 0 kemunculan â€” sempat terlihat seperti font tidak tertanam.
 * Padahal pdf-lib mengemas kamus font ke ObjStm, sehingga `/FontFile2` dan
 * `/BaseFont` hanya terlihat setelah stream didekompres. Kesimpulan "belum
 * tertanam" hampir saya ambil dari pengukuran yang salah.
 */
function bacaTeksPdf(bytes: Uint8Array): string {
  const mentah = Buffer.from(bytes).toString('latin1');
  const bagian: string[] = [mentah];

  const re = /stream\r?\n([\s\S]*?)endstream/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(mentah)) !== null) {
    const data = Buffer.from(m[1], 'latin1');
    try {
      bagian.push(zlib.inflateSync(data).toString('latin1'));
    } catch {
      /* stream biner font (FontFile2) tidak terdekompres sebagai teks; abaikan. */
    }
  }
  return bagian.join('\n');
}

test('PDF memuat font TERTANAM, bukan standard-14', async () => {
  /*
   * Ini inti keluhan pemilik. PDF dengan Helvetica tidak menyertakan berkas
   * font -> Corel minta "Substitute font". PDF dengan /FontFile2 membawa
   * hurufnya sendiri -> Corel langsung bisa membuka.
   */
  const t = hitungTataLetak();
  const fontBytes = new Uint8Array(readFileSync(FONT));

  const hasil = await buatPdfStiker({
    tataLetak: t,
    stiker: {
      lebarMm: 60,
      tinggiMm: 30,
      bentuk: 'lengkung',
      radiusMm: 2,
      latar: hexKeWarna('#ffffff'),
      garis: hexKeWarna('#e5e7eb'),
      tebalGarisMm: 0.1,
    },
    daftar: [{ baris: ['Bp. Tole & Istri'], ukuranPt: 11.5 }],
    warnaTeks: hexKeWarna('#000000'),
    paddingXMm: 4,
    paddingYMm: 3,
    jarakBaris: 1.2,
    garisPotong: false,
    warnaGarisPotong: hexKeWarna('#e5e7eb'),
    fontBytes,
    judul: 'Uji',
  });

  const teks = bacaTeksPdf(hasil.bytes);

  assert.ok(teks.startsWith('%PDF-'), 'harus berkas PDF');
  assert.ok(teks.includes('/FontFile2'), 'WAJIB ada /FontFile2 (font TrueType tertanam)');
  /*
   * pdf-lib menamai font dari `postScriptName` berkasnya, bukan subset
   * 6-huruf seperti qpdf. Terukur: `/BaseFont /Geist-SemiBold-9742`.
   * Jadi yang diperiksa: nama memuat "Geist", TIDAK memakai nama
   * standard-14 (Helvetica, Times, Courier, Symbol, ZapfDingbats).
   */
  const baseFont = (teks.match(/\/BaseFont\s*\/[^\s/,\]]+/g) || []).join(', ');
  assert.ok(/Geist/i.test(baseFont), `BaseFont harus memakai Geist, dapat: ${baseFont}`);
  for (const terlarang of ['Helvetica', 'Times', 'Courier', 'Symbol', 'ZapfDingbats']) {
    assert.ok(!new RegExp(terlarang, 'i').test(baseFont), `TIDAK boleh memakai ${terlarang} (standard 14): ${baseFont}`);
  }
  /* Standard-14 dikenali dari /Subtype /Type1 tanpa /FontFile. */
  assert.ok(!/\/Subtype\s*\/Type1/.test(teks), 'TIDAK boleh ada font Type1 (selalu standard 14)');
  /*
   * pdf-lib menyematkan TrueType sebagai `/Subtype /Type0` (komposit) dengan
   * `/CIDFontType2` + `/Encoding /Identity-H`. Ini BUKAN standard-14: glif
   * dicatat per-CID dan hurufnya ikut di /FontFile2. Diukur langsung dari
   * PDF yang dihasilkan, bukan diasumsikan "seharusnya /TrueType".
   */
  assert.ok(/\/Subtype\s*\/Type0/.test(teks), 'font harus komposit Type0');
  assert.ok(/\/CIDFontType2/.test(teks), 'descendant harus CIDFontType2 (TrueType tertanam)');
  assert.ok(/\/Encoding\s*\/Identity-H/.test(teks), 'encoding harus Identity-H (bukan WinAnsi standard-14)');
  assert.ok(!/\/Encoding\s*\/WinAnsiEncoding/.test(teks), 'WinAnsiEncoding + tanpa FontFile = standard-14');
  assert.equal(hasil.lembar, 1);
  assert.equal(hasil.stiker, 1);
});

test('ukuran halaman PDF tepat 33 x 54 cm dalam mm', async () => {
  const t = hitungTataLetak();
  const fontBytes = new Uint8Array(readFileSync(FONT));
  const hasil = await buatPdfStiker({
    tataLetak: t,
    stiker: {
      lebarMm: 60,
      tinggiMm: 30,
      bentuk: 'persegi',
      radiusMm: 0,
      latar: hexKeWarna('#ffffff'),
      garis: null,
      tebalGarisMm: 0,
    },
    daftar: [{ baris: ['Ajiu'], ukuranPt: 11.5 }],
    warnaTeks: hexKeWarna('#000000'),
    paddingXMm: 4,
    paddingYMm: 3,
    jarakBaris: 1.2,
    garisPotong: true,
    warnaGarisPotong: hexKeWarna('#e5e7eb'),
    fontBytes,
    judul: 'Uji ukuran',
  });

  const doc = await PDFDocument.load(hasil.bytes);
  const [hal] = doc.getPages();
  const { width, height } = hal.getSize();
  assert.ok(Math.abs(width - 330) < 0.01, `lebar halaman ${width} mm, harus 330`);
  assert.ok(Math.abs(height - 540) < 0.01, `tinggi halaman ${height} mm, harus 540`);
});

test('85 stiker per lembar & 452 nama menjadi 6 lembar', async () => {
  const t = hitungTataLetak();
  /* Dikoreksi: geometri sebenarnya 5 kolom x 17 baris = 85 (lihat geometry.test.ts). */
  assert.equal(t.perLembar, 85);

  const fontBytes = new Uint8Array(readFileSync(FONT));
  const daftar = Array.from({ length: 452 }, (_, i) => ({ baris: [`Nama ${i + 1}`], ukuranPt: 11.5 }));

  let progresTerakhir = 0;
  const hasil = await buatPdfStiker({
    tataLetak: t,
    stiker: {
      lebarMm: 60,
      tinggiMm: 30,
      bentuk: 'lengkung',
      radiusMm: 2,
      latar: null,
      garis: null,
      tebalGarisMm: 0,
    },
    daftar,
    warnaTeks: hexKeWarna('#000000'),
    paddingXMm: 4,
    paddingYMm: 3,
    jarakBaris: 1.2,
    garisPotong: true,
    warnaGarisPotong: hexKeWarna('#e5e7eb'),
    fontBytes,
    judul: '452 nama',
    onProgres: (selesai, total) => {
      progresTerakhir = selesai / total;
    },
  });

  assert.equal(hasil.lembar, 6, '452 / 85 = 5,32 -> 6 lembar');
  assert.equal(hasil.stiker, 452);
  assert.equal(progresTerakhir, 1, 'progress callback harus selesai di 1');

  const doc = await PDFDocument.load(hasil.bytes);
  assert.equal(doc.getPageCount(), 6);
});

test('stiker terakhir di lembar pertama berada di kolom 4 baris 16, bukan meluber', () => {
  const t = hitungTataLetak();
  const i = 84; // stiker ke-85 (terakhir di lembar pertama)
  const kolom = i % t.kolom;
  const baris = Math.floor(i / t.kolom);
  assert.equal(kolom, 4, 'kolom terakhir = indeks 4 (5 kolom)');
  assert.equal(baris, 16, 'baris terakhir = indeks 16 (17 baris)');

  /*
   * Dihitung langsung dari rumus grid, bukan lewat helper posisiX/posisiY
   * yang sudah tidak ada di repo (tes lama memanggil fungsi yang lenyap, dan
   * galatnya tidak pernah terlihat karena gate tes tidak menjelajahi
   * src/lib/sticker/).
   *
   * Stiker 60 mm LEBAR x 30 mm TINGGI (landscape), jarak 1 mm.
   */
  const x = t.marginX + kolom * (60 + 1);
  const y = t.marginY + baris * (30 + 1);
  assert.ok(x + 60 <= 330, `tepi kanan ${x + 60} mm melewati 330 mm`);
  assert.ok(y + 30 <= 540, `tepi bawah ${y + 30} mm melewati 540 mm`);
});

test('hexKeWarna tepat dan menolak nilai tidak sah', () => {
  const hitam = hexKeWarna('#000000');
  assert.deepEqual(hitam, { r: 0, g: 0, b: 0 });
  const putih = hexKeWarna('#ffffff');
  assert.deepEqual(putih, { r: 1, g: 1, b: 1 });
  const oranye = hexKeWarna('fe500d');
  assert.ok(Math.abs(oranye.r - 254 / 255) < 1e-9);
  const pendek = hexKeWarna('#f50');
  assert.ok(Math.abs(pendek.r - 1) < 1e-9 && Math.abs(pendek.g - 85 / 255) < 1e-9);
  assert.throws(() => hexKeWarna('#12345'), /tidak sah/);
  assert.throws(() => hexKeWarna('bukan-warna'), /tidak sah/);
});

test('bentuk menghasilkan jalur yang tertutup & muat dalam kotak', () => {
  for (const bentuk of ['persegi', 'lengkung', 'kapsul', 'lingkaran', 'heksagon'] as const) {
    const titik: Array<[number, number]> = [];
    const jalur = {
      garis: (x: number, y: number) => titik.push([x, y]),
      kurva: (_x1: number, _y1: number, _x2: number, _y2: number, x: number, y: number) => titik.push([x, y]),
    };
    gambarBentuk(jalur, bentuk, 30, 60, 2);

    assert.ok(titik.length >= 4, `${bentuk}: jalur terlalu sedikit (${titik.length})`);
    for (const [x, y] of titik) {
      assert.ok(x >= -1e-9 && x <= 30 + 1e-9, `${bentuk}: x ${x} keluar dari 0..30`);
      assert.ok(y >= -1e-9 && y <= 60 + 1e-9, `${bentuk}: y ${y} keluar dari 0..60`);
    }
    /* Titik terakhir harus kembali ke awal (jalur tertutup). */
    const [x0, y0] = titik[0];
    const [xn, yn] = titik[titik.length - 1];
    assert.ok(Math.abs(x0 - xn) < 1e-9 && Math.abs(y0 - yn) < 1e-9, `${bentuk}: jalur tidak tertutup`);
  }
});

test('radius dibatasi agar bentuk tidak rusak pada stiker tipis', () => {
  /*
   * Radius 20 mm pada tinggi 30 mm akan memotong kurva satu sama lain.
   * Batas: setengah sisi terpendek = 15 mm.
   */
  const titik: Array<[number, number]> = [];
  const jalur = { garis: (x: number, y: number) => titik.push([x, y]), kurva: () => {} };
  gambarBentuk(jalur, 'lengkung', 60, 30, 20);
  for (const [x, y] of titik) {
    assert.ok(x >= 0 && x <= 60 && y >= 0 && y <= 30, `titik (${x},${y}) keluar kotak`);
  }
});

test('jalurKePerintah membalik sumbu Y (PDF asal bawah)', () => {
  const { perintah, awal } = jalurKePerintah('persegi', 30, 60, 0, 100, 200);
  assert.ok(perintah.startsWith('M '), 'perintah harus mulai dengan M');
  assert.ok(perintah.endsWith('Z'), 'perintah harus ditutup Z');
  /* Titik pertama = sudut kiri-atas kotak; Y PDF = y0 + tinggi */
  assert.ok(Math.abs(awal.x - 100) < 1e-6, `awal.x ${awal.x}`);
  assert.ok(Math.abs(awal.y - (200 + 60 * 72 / 25.4)) < 1e-6, `awal.y ${awal.y}`);
});

test('ptKeMm dipakai untuk konversi ukuran font', () => {
  assert.ok(Math.abs(ptKeMm(11.5) - 4.0569) < 1e-3, '11,5 pt = 4,057 mm');
  assert.ok(Math.abs(ptKeMm(72) - 25.4) < 1e-9);
});

// ---------------------------------------------------------------------------
// Ekspor PDF vektor murni (Convert to Curves) untuk tata letak baru
// ---------------------------------------------------------------------------

const MM_KE_PT = 72 / 25.4;

let fontVektor: ReturnType<typeof opentype.parse> | null = null;
function ambilFontVektor(): FontKurva {
  if (!fontVektor) {
    const buf = readFileSync(FONT);
    fontVektor = opentype.parse(
      buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
    );
    daftarkanFontStiker('geist-semibold', fontVektor as unknown as { getAdvanceWidth(t: string, s: number): number });
  }
  return fontVektor as unknown as FontKurva;
}

function pengaturanVektor(patch: Partial<StickerSettings> = {}): StickerSettings {
  return {
    fontId: 'geist-semibold',
    baseFontSizePt: 14,
    partnerOnSecondLine: true,
    shape: 'rounded',
    cornerRadiusMm: 2.5,
    canvasColor: '#FFFFFF',
    textColor: '#000000',
    outlineColor: '#D1D5DB',
    outlineWidthMm: 0.15,
    showPreviewGuides: true,
    pdfCanvasMode: 'white-canvas',
    showEmptyCutLines: false,
    layout: { ...DEFAULT_LAYOUT_CONFIG },
    ...patch,
  };
}

function siapkanFitted(
  daftarTeks: string[],
  pengaturan: StickerSettings,
  grid = computeGridLayout(pengaturan.layout, pengaturan.shape),
): FittedSticker[] {
  ambilFontVektor();
  return daftarTeks.map((teks, i) =>
    fitStickerText(
      { id: `uji-${i}`, rawText: teks, editedText: teks, originalIndex: i },
      pengaturan.fontId,
      pengaturan.baseFontSizePt,
      grid.maxTextWidthMm,
      grid.maxTextHeightMm,
      pengaturan.partnerOnSecondLine,
    ),
  );
}

/** Ambil stream konten halaman yang bisa di-inflate (bukan stream biner font). */
function kontenHalamanPdf(bytes: Uint8Array): string[] {
  const mentah = Buffer.from(bytes).toString('latin1');
  const hasil: string[] = [];
  const re = /stream\r?\n([\s\S]*?)endstream/g;
  let cocok: RegExpExecArray | null;
  while ((cocok = re.exec(mentah)) !== null) {
    try {
      const isi = zlib.inflateSync(Buffer.from(cocok[1], 'latin1')).toString('latin1');
      if (isi.includes('1 0 0 1')) hasil.push(isi);
    } catch {
      /* stream bukan zlib / bukan konten halaman */
    }
  }
  return hasil;
}

const hitungRg = (konten: string) => (konten.match(/ rg\n/g) ?? []).length;

test('namaBerkasPdfVektor & lebarLembarVektorMm mengikuti lembar efektif + tanggal', () => {
  const potret = computeGridLayout({ ...DEFAULT_LAYOUT_CONFIG }, 'rounded');
  assert.equal(lebarLembarVektorMm(potret), 330);
  assert.equal(
    namaBerkasPdfVektor(potret, new Date(2026, 11, 17)),
    'Stiker_33x54cm_Curves_2026-12-17.pdf',
  );
  assert.equal(
    namaBerkasPdfVektor(potret, new Date(2026, 0, 5)),
    'Stiker_33x54cm_Curves_2026-01-05.pdf',
    'bulan & tanggal dua digit',
  );

  const lanskap = computeGridLayout(
    { ...DEFAULT_LAYOUT_CONFIG, orientation: 'landscape' },
    'rounded',
  );
  assert.equal(lebarLembarVektorMm(lanskap), 540);
  assert.equal(
    namaBerkasPdfVektor(lanskap, new Date(2026, 11, 17)),
    'Stiker_54x33cm_Curves_2026-12-17.pdf',
  );

  const a4 = computeGridLayout(
    { ...DEFAULT_LAYOUT_CONFIG, mediaPresetId: 'a4', mediaWidthMm: 210, mediaHeightMm: 297 },
    'rounded',
  );
  assert.equal(
    namaBerkasPdfVektor(a4, new Date(2026, 11, 17)),
    'Stiker_21x29.7cm_Curves_2026-12-17.pdf',
  );
});

test('buatPdfStikerVektor: 1 halaman 330x540 mm, hanya kurva (tanpa font tertanam), metadata benar', async () => {
  const pengaturan = pengaturanVektor();
  const grid = computeGridLayout(pengaturan.layout, pengaturan.shape);
  const daftar = siapkanFitted(['Nadia Contoh Satu'], pengaturan, grid);
  const hasil = await buatPdfStikerVektor({
    daftar,
    pengaturan,
    font: ambilFontVektor(),
    grid,
    judul: 'Stiker Uji Sintetis',
  });

  assert.equal(hasil.lembar, 1);
  assert.equal(hasil.stiker, 1);
  assert.ok(Buffer.from(hasil.bytes).subarray(0, 5).toString('latin1') === '%PDF-');

  const mentah = Buffer.from(hasil.bytes).toString('latin1');
  assert.ok(!mentah.includes('/Font'), 'PDF kurva tidak boleh memuat font hidup/tertanam');
  assert.ok(!mentah.includes('/FontFile'), 'tidak boleh ada FontFile2');

  const doc = await PDFDocument.load(hasil.bytes);
  assert.equal(doc.getPageCount(), 1);
  assert.equal(doc.getTitle(), 'Stiker Uji Sintetis');
  assert.match(doc.getCreator() ?? '', /in\.torma/);
  const { width, height } = doc.getPage(0).getSize();
  assert.ok(Math.abs(width - 330 * MM_KE_PT) < 1e-6, `lebar halaman ${width} pt`);
  assert.ok(Math.abs(height - 540 * MM_KE_PT) < 1e-6, `tinggi halaman ${height} pt`);

  const konten = kontenHalamanPdf(hasil.bytes);
  assert.equal(konten.length, 1, 'satu stream konten untuk satu halaman');
  assert.match(konten[0], /1 1 1 rg/, 'canvas putih default digambar');
  assert.match(konten[0], /0 0 0 rg/, 'teks hitam default digambar sebagai kurva');
  assert.doesNotMatch(konten[0], /\bRG\n/, 'tanpa mode outline tidak ada goresan garis tepi');
});

test('buatPdfStikerVektor: 81 stiker menjadi 2 halaman dengan progres halaman dilaporkan', async () => {
  const pengaturan = pengaturanVektor();
  const grid = computeGridLayout(pengaturan.layout, pengaturan.shape);
  assert.equal(grid.stickersPerPage, 80);
  const teks = Array.from({ length: 81 }, (_, i) => `Contoh Nama ${i + 1}`);
  const daftar = siapkanFitted(teks, pengaturan, grid);
  assert.equal(daftar.length, 81);

  const progres: Array<[number, number]> = [];
  const hasil = await buatPdfStikerVektor({
    daftar,
    pengaturan,
    font: ambilFontVektor(),
    grid,
    onProgres: (selesai, total) => progres.push([selesai, total]),
  });

  assert.equal(hasil.lembar, 2);
  assert.equal(hasil.stiker, 81);
  assert.deepEqual(progres, [
    [1, 2],
    [2, 2],
  ]);

  const doc = await PDFDocument.load(hasil.bytes);
  assert.equal(doc.getPageCount(), 2);

  const konten = kontenHalamanPdf(hasil.bytes);
  assert.equal(konten.length, 2, 'dua stream konten halaman');
  assert.ok(
    konten[0].length > konten[1].length * 2,
    `halaman 1 (80 stiker) harus jauh lebih besar dari halaman 2 (1 stiker): ${konten[0].length} vs ${konten[1].length}`,
  );
  assert.equal(hitungRg(konten[1]), 2, 'halaman terakhir: 1 canvas + 1 teks');
});

test('buatPdfStikerVektor: tiga mode canvas menghasilkan gambar yang berbeda', async () => {
  const daftar = siapkanFitted(['Nadia Contoh Satu'], pengaturanVektor());
  const font = ambilFontVektor();

  const buat = async (patch: Partial<StickerSettings>) => {
    const pengaturan = pengaturanVektor(patch);
    const grid = computeGridLayout(pengaturan.layout, pengaturan.shape);
    const hasil = await buatPdfStikerVektor({ daftar, pengaturan, font, grid });
    return kontenHalamanPdf(hasil.bytes)[0];
  };

  const putih = await buat({ pdfCanvasMode: 'white-canvas' });
  const outline = await buat({ pdfCanvasMode: 'canvas-with-outline' });
  const teks = await buat({ pdfCanvasMode: 'text-only' });

  assert.match(putih, /1 1 1 rg/);
  assert.doesNotMatch(putih, / RG\n/);
  assert.equal(hitungRg(putih), 2, 'canvas putih + teks hitam');

  const rOutline = 209 / 255;
  const gOutline = 213 / 255;
  const bOutline = 219 / 255;
  assert.match(outline, /1 1 1 rg/);
  assert.ok(
    outline.includes(`${rOutline} ${gOutline} ${bOutline} RG`),
    'warna garis tepi #D1D5DB dipakai untuk stroke',
  );
  assert.ok(
    outline.includes(`${0.15 * MM_KE_PT} w`),
    'tebal outline 0,15 mm dikonversi ke poin',
  );
  assert.equal(hitungRg(outline), 2);

  assert.doesNotMatch(teks, /1 1 1 rg/, 'mode teks saja tidak menggambar canvas');
  assert.doesNotMatch(teks, / RG\n/, 'mode teks saja tidak menggambar garis tepi');
  assert.match(teks, /0 0 0 rg/);
  assert.equal(hitungRg(teks), 1);

  /* Warna kustom benar-benar mengalir ke operator PDF. */
  const gelap = await buat({
    pdfCanvasMode: 'canvas-with-outline',
    canvasColor: '#111827',
    textColor: '#E5C158',
    outlineColor: '#374151',
    outlineWidthMm: 0.5,
  });
  const rgb = (n: number) => String(n / 255);
  assert.ok(gelap.includes(`${rgb(17)} ${rgb(24)} ${rgb(39)} rg`), 'canvas #111827');
  assert.ok(gelap.includes(`${rgb(229)} ${rgb(193)} ${rgb(88)} rg`), 'teks #E5C158');
  assert.ok(gelap.includes(`${rgb(55)} ${rgb(65)} ${rgb(81)} RG`), 'outline #374151');
  assert.ok(gelap.includes(`${0.5 * MM_KE_PT} w`), 'tebal outline 0,5 mm');
});

test('buatPdfStikerVektor: showEmptyCutLines menggambar canvas 80 slot; mode teks saja mengabaikannya', async () => {
  const daftar = siapkanFitted(['Nadia Contoh Satu'], pengaturanVektor());
  const font = ambilFontVektor();
  const buat = async (patch: Partial<StickerSettings>) => {
    const pengaturan = pengaturanVektor(patch);
    const grid = computeGridLayout(pengaturan.layout, pengaturan.shape);
    const hasil = await buatPdfStikerVektor({ daftar, pengaturan, font, grid });
    return kontenHalamanPdf(hasil.bytes)[0];
  };

  const tanpaSlot = await buat({ showEmptyCutLines: false });
  const denganSlot = await buat({ showEmptyCutLines: true });
  assert.equal(hitungRg(tanpaSlot), 2, '1 canvas + 1 teks');
  assert.equal(hitungRg(denganSlot), 81, '80 canvas slot + 1 teks');
  assert.ok(denganSlot.length > tanpaSlot.length * 5);

  const teksTanpa = await buat({ pdfCanvasMode: 'text-only', showEmptyCutLines: false });
  const teksDengan = await buat({ pdfCanvasMode: 'text-only', showEmptyCutLines: true });
  assert.equal(teksDengan, teksTanpa, 'mode teks saja tidak terpengaruh slot kosong');
});

test('buatPdfStikerVektor: dua baris teks digambar sebagai dua kurva terpisah', async () => {
  const pengaturan = pengaturanVektor({ pdfCanvasMode: 'text-only' });
  const grid = computeGridLayout(pengaturan.layout, pengaturan.shape);
  const satu = siapkanFitted(['Nadia Contoh Satu'], pengaturan, grid);
  const dua = siapkanFitted(['Salsa Contoh Tiga & Istri'], pengaturan, grid);
  assert.equal(dua[0].fitStrategy, 'two-line-partner');
  assert.equal(dua[0].lines.length, 2);

  const font = ambilFontVektor();
  const a = await buatPdfStikerVektor({ daftar: satu, pengaturan, font, grid });
  const b = await buatPdfStikerVektor({ daftar: dua, pengaturan, font, grid });
  const kontenSatu = kontenHalamanPdf(a.bytes)[0];
  const kontenDua = kontenHalamanPdf(b.bytes)[0];
  assert.equal(hitungRg(kontenSatu), 1);
  assert.equal(hitungRg(kontenDua), 2, 'satu operator warna teks per baris');
  assert.ok(kontenDua.length > kontenSatu.length, 'dua baris menggambar lebih banyak kurva');
});

test('buatPdfStikerVektor: kelima bentuk menghasilkan jalur canvas yang berbeda tanpa NaN', async () => {
  const daftar = siapkanFitted(['Nadia Contoh Satu'], pengaturanVektor());
  const font = ambilFontVektor();
  const potongan = new Map<string, string>();
  for (const shape of ['rounded', 'rectangle', 'pill', 'circle', 'chamfer'] as const) {
    const pengaturan = pengaturanVektor({ shape });
    const grid = computeGridLayout(pengaturan.layout, shape);
    const hasil = await buatPdfStikerVektor({ daftar, pengaturan, font, grid });
    const konten = kontenHalamanPdf(hasil.bytes)[0];
    assert.ok(konten && /1 1 1 rg/.test(konten), `${shape}: canvas hilang`);
    assert.ok(!/NaN|Infinity|undefined/.test(konten), `${shape}: angka tidak sah`);
    assert.match(konten, /0 0 0 rg/, `${shape}: teks hilang`);
    /* Buang baris teks (setelah operator warna hitam) agar yang dibandingkan hanya jalur canvas. */
    potongan.set(shape, konten.slice(0, konten.indexOf('0 0 0 rg')));
  }
  assert.equal(potongan.size, 5);
  assert.equal(new Set(potongan.values()).size, 5, 'setiap bentuk punya jalur canvas unik');
  assert.match(potongan.get('rectangle')!, /^q\n[\s\S]*m\n[^A-Za-z]*l\n[^A-Za-z]*l\n[^A-Za-z]*l\nh\nf/s);
});

test('buatPdfStikerVektor: media custom + orientasi memengaruhi ukuran halaman, grid default dari pengaturan', async () => {
  const layout = {
    ...DEFAULT_LAYOUT_CONFIG,
    mediaPresetId: 'custom',
    mediaWidthMm: 210,
    mediaHeightMm: 297,
  };
  const pengaturan = pengaturanVektor({ layout });
  const grid = computeGridLayout(layout, 'rounded');
  assert.equal(grid.sheetWidthMm, 210);
  assert.equal(grid.sheetHeightMm, 297);
  assert.equal(grid.stickersPerPage, 24);

  const teks = Array.from({ length: 25 }, (_, i) => `Contoh ${i + 1}`);
  const daftar = siapkanFitted(teks, pengaturan, grid);
  /* Tanpa `grid` eksplisit: fungsi harus menghitung dari pengaturan.layout. */
  const hasil = await buatPdfStikerVektor({
    daftar,
    pengaturan,
    font: ambilFontVektor(),
  });
  assert.equal(hasil.lembar, 2);
  assert.equal(hasil.stiker, 25);

  const doc = await PDFDocument.load(hasil.bytes);
  assert.equal(doc.getPageCount(), 2);
  const { width, height } = doc.getPage(0).getSize();
  assert.ok(Math.abs(width - 210 * MM_KE_PT) < 1e-6, `lebar ${width} pt harus 210 mm`);
  assert.ok(Math.abs(height - 297 * MM_KE_PT) < 1e-6, `tinggi ${height} pt harus 297 mm`);

  /* Lanskap menukar lebar & tinggi halaman. */
  const lanskap = await buatPdfStikerVektor({
    daftar,
    pengaturan: pengaturanVektor({ layout: { ...layout, orientation: 'landscape' } }),
    font: ambilFontVektor(),
  });
  const docLanskap = await PDFDocument.load(lanskap.bytes);
  const ukuran = docLanskap.getPage(0).getSize();
  assert.ok(Math.abs(ukuran.width - 297 * MM_KE_PT) < 1e-6);
  assert.ok(Math.abs(ukuran.height - 210 * MM_KE_PT) < 1e-6);
});

test('buatPdfStikerVektor menolak daftar kosong', async () => {
  const pengaturan = pengaturanVektor();
  const grid = computeGridLayout(pengaturan.layout, pengaturan.shape);
  await assert.rejects(
    () =>
      buatPdfStikerVektor({
        daftar: [],
        pengaturan,
        font: ambilFontVektor(),
        grid,
      }),
    /Belum ada stiker untuk diekspor/,
  );
});

/* Tipe OpsiPdfVektor & OpsiEkspor tetap diekspor dan kompatibel. */
const _cekTipe: OpsiPdfVektor | null = null;
const _cekOpsiLama: OpsiEkspor | null = null;
void _cekTipe;
void _cekOpsiLama;