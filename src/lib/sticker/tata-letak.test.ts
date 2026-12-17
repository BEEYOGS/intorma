/**
 * Tes tata letak generasi baru Alat Stiker (port `constants/layout.ts` repo
 * stiker-nama-generator ke in.torma).
 *
 * Semua angka dihitung dari rumus grid, bukan disalin dari ingatan. Data nama
 * sintetis saja; modul ini tidak memuat nama pelanggan.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANVAS_SWATCHES,
  COLOR_THEME_PRESETS,
  CUT_LINE_COLOR,
  CUT_LINE_WIDTH_MM,
  DEFAULT_BASE_FONT_PT,
  DEFAULT_CORNER_RADIUS_MM,
  DEFAULT_FONT_STIKER_ID,
  DEFAULT_LAYOUT_CONFIG,
  FONT_SIZE_PRESETS,
  FONT_STIKER,
  MAX_BASE_FONT_PT,
  MAX_TEXT_HEIGHT_MM,
  MAX_TEXT_WIDTH_MM,
  MEDIA_PRESETS,
  MIN_ABSOLUTE_PT,
  MIN_SINGLE_LINE_PT,
  PT_TO_MM,
  STICKER_PRESETS,
  TEXT_SWATCHES,
  bentukEkspor,
  buildStickerShapeSvgPath,
  computeGridLayout,
  fontStiker,
  getLineYPositionsMm,
  getStickerPositionForLayout,
  keTataLetak,
} from './tata-letak';
import type { LayoutConfig, StickerShape } from './tipe';

const LAYOUT_DASAR: LayoutConfig = { ...DEFAULT_LAYOUT_CONFIG };

test('konstanta tipografi & cetak standar repo stiker', () => {
  assert.equal(DEFAULT_BASE_FONT_PT, 14);
  assert.equal(MIN_SINGLE_LINE_PT, 9.5);
  assert.equal(MIN_ABSOLUTE_PT, 6.5);
  assert.equal(MAX_BASE_FONT_PT, 36);
  assert.deepEqual([...FONT_SIZE_PRESETS], [11.5, 12.5, 14, 16]);
  assert.equal(CUT_LINE_COLOR, '#D1D5DB');
  assert.equal(CUT_LINE_WIDTH_MM, 0.15);
  assert.equal(DEFAULT_CORNER_RADIUS_MM, 2.5);
  assert.ok(Math.abs(PT_TO_MM - 25.4 / 72) < 1e-12);
  assert.equal(MAX_TEXT_WIDTH_MM, 52);
  assert.equal(MAX_TEXT_HEIGHT_MM, 24);
});

test('hanya empat font Geist yang diport; Lato/IBM Plex Serif tidak ikut', () => {
  assert.equal(FONT_STIKER.length, 4);
  assert.deepEqual(
    FONT_STIKER.map((f) => f.id),
    ['geist-regular', 'geist-medium', 'geist-semibold', 'geist-bold'],
  );
  for (const f of FONT_STIKER) {
    assert.match(f.berkas, /^Geist-(Regular|Medium|SemiBold|Bold)\.ttf$/);
    assert.ok(!/lato|plex/i.test(f.berkas + f.label), `font terlarang ikut diport: ${f.label}`);
  }
  for (const bobot of [400, 500, 600, 700]) {
    assert.ok(FONT_STIKER.some((f) => f.cssWeight === bobot), `bobot ${bobot} hilang`);
  }
  assert.equal(DEFAULT_FONT_STIKER_ID, 'geist-semibold');
  assert.equal(fontStiker('geist-semibold').berkas, 'Geist-SemiBold.ttf');
  /* Id tak dikenal jatuh ke Geist SemiBold, bukan melempar saat merender pratinjau. */
  assert.equal(fontStiker('tidak-ada').id, 'geist-semibold');
});

test('preset media, stiker, dan tema lengkap', () => {
  const media = new Map(MEDIA_PRESETS.map((p) => [p.id, p]));
  assert.ok(media.has('33x54'));
  assert.deepEqual(
    [media.get('33x54')?.widthMm, media.get('33x54')?.heightMm],
    [330, 540],
  );
  assert.deepEqual([media.get('a3plus')?.widthMm, media.get('a3plus')?.heightMm], [320, 480]);
  assert.deepEqual([media.get('a3')?.widthMm, media.get('a3')?.heightMm], [297, 420]);
  assert.deepEqual([media.get('a4')?.widthMm, media.get('a4')?.heightMm], [210, 297]);
  assert.deepEqual([media.get('f4')?.widthMm, media.get('f4')?.heightMm], [215, 330]);
  assert.deepEqual([media.get('letter')?.widthMm, media.get('letter')?.heightMm], [215.9, 279.4]);
  assert.ok(media.has('custom'));

  const stiker = new Map(STICKER_PRESETS.map((p) => [p.id, p]));
  assert.ok(stiker.has('6x3'));
  assert.equal(stiker.get('6x3')?.defaultShape, 'rounded');
  assert.equal(stiker.get('4x4')?.defaultShape, 'circle');
  assert.deepEqual([stiker.get('4x4')?.widthMm, stiker.get('4x4')?.heightMm], [40, 40]);
  for (const id of ['5x2.5', '7x3.5', '5x5', '8x4', 'custom']) {
    assert.ok(stiker.has(id), `preset stiker ${id} hilang`);
  }

  assert.equal(COLOR_THEME_PRESETS.length, 6);
  assert.deepEqual(
    COLOR_THEME_PRESETS.map((t) => t.id),
    ['classic-white', 'ivory-gold', 'black-gold', 'blush-rose', 'sage-leaf', 'dusty-blue'],
  );
  for (const tema of COLOR_THEME_PRESETS) {
    assert.match(tema.canvasColor, /^#[0-9A-F]{6}$/i);
    assert.match(tema.textColor, /^#[0-9A-F]{6}$/i);
    assert.match(tema.outlineColor, /^#[0-9A-F]{6}$/i);
  }
  assert.equal(CANVAS_SWATCHES.length, 8);
  assert.equal(TEXT_SWATCHES.length, 8);
});

test('computeGridLayout bawaan: 33x54 cm, stiker 6x3 cm, 5 x 16 = 80 per lembar', () => {
  const g = computeGridLayout(LAYOUT_DASAR, 'rounded');
  /*
   * 5 kolom: floor((330 - 2*10 + 1) / 61) = floor(5.098) = 5.
   * 16 baris: floor((540 - 2*10 + 1) / 31) = floor(16.806) = 16.
   * Margin = (lembar - grid)/2: X (330-304)/2 = 13, Y (540-495)/2 = 22,5.
   */
  assert.deepEqual(
    {
      sheetWidthMm: g.sheetWidthMm,
      sheetHeightMm: g.sheetHeightMm,
      stickerWidthMm: g.stickerWidthMm,
      stickerHeightMm: g.stickerHeightMm,
      gapMm: g.gapMm,
      cols: g.cols,
      rows: g.rows,
      stickersPerPage: g.stickersPerPage,
      gridWidthMm: g.gridWidthMm,
      gridHeightMm: g.gridHeightMm,
      marginXMm: g.marginXMm,
      marginYMm: g.marginYMm,
      maxTextWidthMm: g.maxTextWidthMm,
      maxTextHeightMm: g.maxTextHeightMm,
    },
    {
      sheetWidthMm: 330,
      sheetHeightMm: 540,
      stickerWidthMm: 60,
      stickerHeightMm: 30,
      gapMm: 1,
      cols: 5,
      rows: 16,
      stickersPerPage: 80,
      gridWidthMm: 304,
      gridHeightMm: 495,
      marginXMm: 13,
      marginYMm: 22.5,
      maxTextWidthMm: 52,
      maxTextHeightMm: 24,
    },
  );
});

test('orientasi lanskap menukar lebar & tinggi lembar efektif', () => {
  const g = computeGridLayout(
    { ...LAYOUT_DASAR, orientation: 'landscape' },
    'rounded',
  );
  assert.equal(g.sheetWidthMm, 540);
  assert.equal(g.sheetHeightMm, 330);
  const kolom = Math.floor((540 - 20 + 1) / 61);
  const baris = Math.floor((330 - 20 + 1) / 31);
  assert.equal(kolom, 8);
  assert.equal(baris, 10);
  assert.equal(g.cols, 8);
  assert.equal(g.rows, 10);
  assert.equal(g.stickersPerPage, 80);
  /* Grid tetap di tengah: (540 - (8*60+7))/2 = 26.5; (330 - (10*30+9))/2 = 10.5 */
  assert.equal(g.marginXMm, 26.5);
  assert.equal(g.marginYMm, 10.5);
});

test('autoGrid vs custom: custom dibatasi maksimum yang muat dan minimal 1', () => {
  const auto = computeGridLayout(LAYOUT_DASAR, 'rounded');
  const kecil = computeGridLayout(
    { ...LAYOUT_DASAR, autoGrid: false, customCols: 2, customRows: 3 },
    'rounded',
  );
  assert.equal(kecil.cols, 2);
  assert.equal(kecil.rows, 3);
  assert.equal(kecil.stickersPerPage, 6);
  assert.equal(kecil.gridWidthMm, 2 * 60 + 1);
  assert.equal(kecil.gridHeightMm, 3 * 30 + 2);
  assert.equal(kecil.marginXMm, (330 - 121) / 2);
  assert.equal(kecil.marginYMm, (540 - 92) / 2);

  const kebesaran = computeGridLayout(
    { ...LAYOUT_DASAR, autoGrid: false, customCols: 99, customRows: 99 },
    'rounded',
  );
  assert.equal(kebesaran.cols, auto.cols, 'custom tidak boleh melebihi kapasitas muat');
  assert.equal(kebesaran.rows, auto.rows);

  const nol = computeGridLayout(
    { ...LAYOUT_DASAR, autoGrid: false, customCols: 0, customRows: 0 },
    'rounded',
  );
  assert.equal(nol.cols, 1);
  assert.equal(nol.rows, 1);
});

test('lembar/stiker sangat kecil dijepit agar tetap sah (min 50 mm lembar, min 10 mm stiker)', () => {
  const g = computeGridLayout(
    {
      ...LAYOUT_DASAR,
      mediaWidthMm: 20,
      mediaHeightMm: 30,
      stickerWidthMm: 4,
      stickerHeightMm: 4,
    },
    'rounded',
  );
  assert.equal(g.sheetWidthMm, 50);
  assert.equal(g.sheetHeightMm, 50);
  assert.equal(g.stickerWidthMm, 10);
  assert.equal(g.stickerHeightMm, 10);

  const terlaluBesar = computeGridLayout(
    {
      ...LAYOUT_DASAR,
      mediaWidthMm: 330,
      mediaHeightMm: 540,
      stickerWidthMm: 9999,
      stickerHeightMm: 9999,
      minMarginMm: 0,
    },
    'rounded',
  );
  assert.equal(terlaluBesar.stickerWidthMm, 326, 'stiker minimal 4 mm lebih kecil dari lembar');
  assert.equal(terlaluBesar.stickerHeightMm, 536);
  assert.equal(terlaluBesar.cols, 1);
  assert.equal(terlaluBesar.rows, 1);
});

test('padding bentuk lingkaran & kapsul menambah ruang aman teks', () => {
  const persegi = computeGridLayout(
    { ...LAYOUT_DASAR, packing: undefined } as LayoutConfig,
    'rounded',
  );
  assert.equal(persegi.maxTextWidthMm, 60 - 2 * 4);
  assert.equal(persegi.maxTextHeightMm, 30 - 2 * 3);

  const lingkaran = computeGridLayout(LAYOUT_DASAR, 'circle');
  /* max(padX=4, w*0.14=8.4) = 8.4 -> 60 - 16.8 = 43.2 */
  assert.ok(Math.abs(lingkaran.maxTextWidthMm - 43.2) < 1e-9);
  assert.equal(lingkaran.maxTextHeightMm, 24);

  const kapsul = computeGridLayout(LAYOUT_DASAR, 'pill');
  /* max(4, min(h*0.22=6.6, w*0.14=8.4)) = 6.6 -> 60 - 13.2 = 46.8 */
  assert.ok(Math.abs(kapsul.maxTextWidthMm - 46.8) < 1e-9);

  /* Padding lebar dari pengguna tidak diturunkan oleh aturan bentuk. */
  const lingkaranPadLebar = computeGridLayout(
    { ...LAYOUT_DASAR, paddingXMm: 12 },
    'circle',
  );
  assert.equal(lingkaranPadLebar.maxTextWidthMm, 60 - 24);

  const kotak = computeGridLayout(LAYOUT_DASAR, 'rectangle');
  assert.equal(kotak.maxTextWidthMm, 52);
});

test('getStickerPositionForLayout memetakan slot ke kolom, baris, dan koordinat mm', () => {
  const g = computeGridLayout(LAYOUT_DASAR, 'rounded');
  assert.deepEqual(getStickerPositionForLayout(0, g), {
    col: 0,
    row: 0,
    xMm: 13,
    yMm: 22.5,
  });
  /* Slot 5 = kolom 0 baris 1 */
  assert.deepEqual(getStickerPositionForLayout(5, g), {
    col: 0,
    row: 1,
    xMm: 13,
    yMm: 22.5 + 31,
  });
  /* Slot 7 = kolom 2 baris 1 */
  const s7 = getStickerPositionForLayout(7, g);
  assert.equal(s7.col, 2);
  assert.equal(s7.row, 1);
  assert.equal(s7.xMm, 13 + 2 * 61);
  assert.ok(s7.xMm + g.stickerWidthMm <= g.sheetWidthMm - g.marginXMm + g.gridWidthMm);

  /* Slot terakhir lembar (79): kolom 4 baris 15 */
  const s79 = getStickerPositionForLayout(79, g);
  assert.equal(s79.col, 4);
  assert.equal(s79.row, 15);
  assert.equal(s79.xMm, 13 + 4 * 61);
  assert.equal(s79.yMm, 22.5 + 15 * 31);
  assert.ok(s79.xMm + g.stickerWidthMm <= g.sheetWidthMm);
  assert.ok(s79.yMm + g.stickerHeightMm <= g.sheetHeightMm);
});

test('buildStickerShapeSvgPath: lima bentuk dengan jalur sah', () => {
  const persegi = buildStickerShapeSvgPath(0, 0, 60, 30, 'rectangle', 2.5);
  assert.equal(persegi, 'M 0 0 H 60 V 30 H 0 Z', 'kotak mengabaikan radius');

  const lengkung = buildStickerShapeSvgPath(0, 0, 60, 30, 'rounded', 2.5);
  assert.ok(lengkung.includes('M 2.5 0 H 57.5'));
  assert.ok(lengkung.includes('A 2.5 2.5 0 0 1 60 2.5'));
  assert.ok(lengkung.endsWith('Z'));

  const lingkaran = buildStickerShapeSvgPath(0, 0, 60, 30, 'circle', 2.5);
  assert.ok(lingkaran.startsWith('M 30 0 A 30 15 0 1 0 30 30 A 30 15 0 1 0 30 0 Z'));

  const kapsul = buildStickerShapeSvgPath(0, 0, 60, 30, 'pill', 0);
  /* Kapsul memakai setengah sisi terpendek = 15, bukan radius sudut. */
  assert.ok(kapsul.includes('A 15 15 0 0 1'));
  assert.ok(!kapsul.includes('A 0 '));

  const chamfer = buildStickerShapeSvgPath(0, 0, 60, 30, 'chamfer', 2.5);
  assert.equal(
    chamfer,
    'M 2.5 0 H 57.5 L 60 2.5 V 27.5 L 57.5 30 H 2.5 L 0 27.5 V 2.5 Z',
  );
});

test('radius sudut & chamfer selalu dijepit agar bentuk tidak rusak', () => {
  /* Lengkung: radius tidak boleh melebihi setengah sisi terpendek (15). */
  assert.ok(buildStickerShapeSvgPath(0, 0, 60, 30, 'rounded', 999).includes('A 15 15'));
  /* Radius negatif / nol pada lengkung berubah menjadi kotak (r=0). */
  assert.equal(
    buildStickerShapeSvgPath(5, 7, 60, 30, 'rounded', 0),
    'M 5 7 H 65 V 37 H 5 Z',
  );
  /* Chamfer tanpa radius memakai potongan bawaan 3 mm, maksimal sepertiga sisi. */
  assert.ok(buildStickerShapeSvgPath(0, 0, 60, 30, 'chamfer', 0).startsWith('M 3 0 H 57'));
  const chamferBesar = buildStickerShapeSvgPath(0, 0, 60, 30, 'chamfer', 999);
  assert.ok(chamferBesar.startsWith('M 10 0 H 50'), 'chamfer maksimal min(w,h)/3 = 10 mm');
  /* Chamfer sangat kecil tetap minimal 1 mm agar tidak degenerate. */
  assert.ok(
    buildStickerShapeSvgPath(0, 0, 60, 30, 'chamfer', 0.01).startsWith('M 1 0 H 59'),
  );
});

test('bentuk tetap berada di dalam kotak untuk semua kombinasi bentuk & radius', () => {
  const bentuk: StickerShape[] = ['rounded', 'rectangle', 'pill', 'circle', 'chamfer'];
  for (const b of bentuk) {
    for (const r of [0, 0.5, 2.5, 15, 100]) {
      const d = buildStickerShapeSvgPath(10, 20, 60, 30, b, r);
      assert.ok(d.startsWith('M '), `${b}/${r}: path harus mulai M`);
      assert.ok(d.endsWith('Z'), `${b}/${r}: path harus ditutup Z`);
      assert.ok(!/NaN|Infinity|undefined/.test(d), `${b}/${r}: path memuat angka tidak sah`);
    }
  }
});

test('getLineYPositionsMm: satu baris di tengah, dua baris simetris mengikuti ukuran font', () => {
  assert.deepEqual(getLineYPositionsMm(5, [14], 30), [20]);
  assert.deepEqual(getLineYPositionsMm(5, [], 30), [20]);

  const dua = getLineYPositionsMm(5, [14, 12], 30);
  const langkah = ((14 + 12) / 2) * PT_TO_MM * 1.28;
  assert.equal(dua.length, 2);
  assert.ok(Math.abs(dua[0] - (20 - langkah / 2)) < 1e-9);
  assert.ok(Math.abs(dua[1] - (20 + langkah / 2)) < 1e-9);
  assert.ok(Math.abs((dua[0] + dua[1]) / 2 - 20) < 1e-9, 'pusat dua baris = tengah stiker');
  assert.ok(dua[1] - dua[0] > 3 && dua[1] - dua[0] < 8, 'jarak baris wajar untuk 12-14 pt');

  /* Baris lebih dari dua tetap memakai dua posisi (desain 2 baris). */
  assert.equal(getLineYPositionsMm(0, [12, 11, 10], 30).length, 2);
});

test('bentukEkspor & keTataLetak menjembatani modul baru ke ekspor lama', () => {
  assert.equal(bentukEkspor('rounded'), 'lengkung');
  assert.equal(bentukEkspor('rectangle'), 'persegi');
  assert.equal(bentukEkspor('pill'), 'kapsul');
  assert.equal(bentukEkspor('circle'), 'lingkaran');
  assert.equal(bentukEkspor('chamfer'), 'chamfer');

  const g = computeGridLayout(LAYOUT_DASAR, 'rounded');
  const t = keTataLetak(g);
  assert.deepEqual(t, {
    kolom: 5,
    baris: 16,
    perLembar: 80,
    marginX: 13,
    marginY: 22.5,
    gridLebar: 304,
    gridTinggi: 495,
    sisaX: 26,
    sisaY: 45,
    muat: true,
  });
});
