/**
 * Penjaga UI/UX Alat Stiker (port repo stiker-nama-generator).
 *
 * Dua lapis pembuktian:
 *   1. Perilaku murni modul `awal.ts` (pengaturan awal, contoh sintetis,
 *      konversi satuan) — dijalankan sungguhan, bukan dibaca sebagai teks.
 *   2. Kontrak tampilan & alur halaman: tab mobile/desktop, panel Data/Ukuran/
 *      Desain, pratinjau, dialog, tombol ekspor, dan larangan mengambil data
 *      pelanggan dari server. Dibaca dari berkas sumber sebagai kebenaran.
 *
 * Semua nama di sini SINTETIS.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DEFAULT_LAYOUT_CONFIG,
  FONT_STIKER,
  computeGridLayout,
} from './tata-letak';
import {
  MEDIA_LAMA_TAMBAHAN,
  NAMA_CONTOH_SINTETIS,
  PRESET_LAMA,
  buatItemContohSintetis,
  buatPengaturanAwal,
  dariSatuan,
  keSatuan,
  patchDimensi,
} from '../../pages/admin/stiker/awal';
import { fitStickerText } from './fit-teks';
import type { StickerItem, StickerSettings } from './tipe';

const akar = process.cwd();
const baca = (rel: string) => readFileSync(join(akar, rel), 'utf8').replace(/\r\n/g, '\n');

const halaman = baca('src/pages/admin/AdminStickerToolPage.tsx');
const awal = baca('src/pages/admin/stiker/awal.ts');
const panelData = baca('src/pages/admin/stiker/PanelData.tsx');
const panelUkuran = baca('src/pages/admin/stiker/PanelUkuran.tsx');
const panelDesain = baca('src/pages/admin/stiker/PanelDesain.tsx');
const pratinjau = baca('src/pages/admin/stiker/Pratinjau.tsx');
const modalBulk = baca('src/pages/admin/stiker/ModalBulk.tsx');
const modalEdit = baca('src/pages/admin/stiker/ModalEdit.tsx');
const kontrol = baca('src/pages/admin/stiker/kontrol.tsx');
const komponen = baca('src/pages/admin/stiker/komponen.tsx');
const miniStiker = baca('src/pages/admin/stiker/MiniStiker.tsx');
const panelTemplate = baca('src/pages/admin/stiker/PanelTemplate.tsx');
const navAdmin = baca('src/components/layout/admin-nav.ts');

// ---------------------------------------------------------------------------
// Perilaku murni: pengaturan awal, contoh sintetis, konversi satuan
// ---------------------------------------------------------------------------

test('pengaturan awal: Geist SemiBold 14 pt, lengkung, latar putih, 33x54 cm 6x3 cm', () => {
  const s = buatPengaturanAwal();
  const harapan: StickerSettings = {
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
  };
  assert.deepEqual(s, harapan);

  /* Setiap panggilan mengembalikan salinan segar: mengubah satu tidak meracuni yang lain. */
  const lain = buatPengaturanAwal();
  s.layout.gapMm = 99;
  s.shape = 'circle';
  assert.equal(lain.layout.gapMm, DEFAULT_LAYOUT_CONFIG.gapMm);
  assert.equal(lain.shape, 'rounded');
  assert.equal(DEFAULT_LAYOUT_CONFIG.gapMm, 1, 'konstanta bawaan tidak boleh ikut berubah');
  assert.notEqual(buatPengaturanAwal().layout, lain.layout);
});

test('grid awal dari pengaturan awal benar-benar 5 x 16 = 80 stiker/lembar', () => {
  const s = buatPengaturanAwal();
  const grid = computeGridLayout(s.layout, s.shape);
  assert.equal(grid.sheetWidthMm, 330);
  assert.equal(grid.sheetHeightMm, 540);
  assert.equal(grid.cols, 5);
  assert.equal(grid.rows, 16);
  assert.equal(grid.stickersPerPage, 80);
  assert.equal(grid.maxTextWidthMm, 52);
  assert.equal(grid.maxTextHeightMm, 24);
});

test('contoh sintetis: 12 nama, id stabil, mencakup pasangan/gelar, semuanya berlabel "Contoh"', () => {
  assert.equal(NAMA_CONTOH_SINTETIS.length, 12);
  assert.equal(buatItemContohSintetis().length, 12);

  const items = buatItemContohSintetis();
  items.forEach((it, i) => {
    assert.equal(it.id, `contoh-sintetis-${i}`);
    assert.equal(it.originalIndex, i);
    assert.equal(it.rawText, NAMA_CONTOH_SINTETIS[i]);
    assert.equal(it.editedText, NAMA_CONTOH_SINTETIS[i]);
    assert.ok(it.editedText.includes('Contoh'), `nama contoh harus sintetis: ${it.editedText}`);
  });

  const semua = NAMA_CONTOH_SINTETIS.join(' | ');
  assert.ok(semua.includes('& Istri'), 'contoh keterangan pasangan istri');
  assert.ok(semua.includes('& Suami'), 'contoh keterangan pasangan suami');
  assert.ok(semua.includes('sekeluarga'), 'contoh keterangan sekeluarga');
  assert.ok(semua.includes('/ Istri'), 'contoh pemisah garis miring');
  assert.ok(semua.includes('S.Kom.'), 'contoh gelar singkat');
  assert.doesNotMatch(semua, /\b(Bp|Bpk|Ibu|Pdt|Ev|Ust)\.\s+[A-Z]/, 'tidak memakai nama bergelar pelanggan');

  /* Dua panggilan tidak berbagi objek. */
  const lain = buatItemContohSintetis();
  assert.notEqual(lain, items);
  assert.notEqual(lain[0], items[0]);
  items[0].editedText = 'diubah';
  assert.equal(lain[0].editedText, NAMA_CONTOH_SINTETIS[0]);
});

test('seluruh contoh sintetis dapat diproses fitStickerText tanpa galat', () => {
  const s = buatPengaturanAwal();
  const grid = computeGridLayout(s.layout, s.shape);
  for (const item of buatItemContohSintetis()) {
    const r = fitStickerText(
      item,
      s.fontId,
      s.baseFontSizePt,
      grid.maxTextWidthMm,
      grid.maxTextHeightMm,
      s.partnerOnSecondLine,
    );
    assert.ok(r.lines.length >= 1 && r.lines.length <= 2, `${item.editedText}: ${r.lines.length} baris`);
    assert.ok(r.lines.every((l) => l.text.trim().length > 0 && l.fontSizePt >= 6.5));
    assert.ok(r.lines.every((l) => Number.isFinite(l.widthMm) && l.widthMm > 0));
    assert.equal(r.item.editedText, item.editedText, 'teks item tidak diubah oleh fit');
  }
});

test('konversi satuan cm/mm bolak-balik konsisten dan patchDimensi tidak memutasi objek', () => {
  assert.equal(keSatuan(60, 'cm'), 6);
  assert.equal(keSatuan(30, 'cm'), 3);
  assert.equal(keSatuan(1, 'cm'), 0.1);
  assert.equal(keSatuan(297, 'cm'), 29.7);
  assert.equal(keSatuan(60, 'mm'), 60);
  assert.equal(keSatuan(123.46, 'mm'), 123.5, 'mm dibulatkan 1 desimal untuk tampilan');

  assert.equal(dariSatuan(6, 'cm'), 60);
  assert.equal(dariSatuan(6, 'mm'), 6);
  assert.ok(Math.abs(dariSatuan(29.7, 'cm') - 297) < 1e-9);
  assert.ok(Math.abs(dariSatuan(2.5, 'cm') - 25) < 1e-9);

  for (const mm of [10, 30, 60, 215.9, 297, 330, 540]) {
    assert.ok(Math.abs(dariSatuan(keSatuan(mm, 'cm'), 'cm') - mm) < 0.051, `${mm} mm`);
  }
  for (const mm of [10, 30, 60, 215.9, 297.5, 330, 540]) {
    assert.ok(Math.abs(dariSatuan(keSatuan(mm, 'mm'), 'mm') - mm) < 0.051, `${mm} mm`);
  }

  const asli = { ...DEFAULT_LAYOUT_CONFIG };
  const hasil = patchDimensi(asli, { stickerWidthMm: 50, gapMm: 2 });
  assert.equal(hasil.stickerWidthMm, 50);
  assert.equal(hasil.gapMm, 2);
  assert.equal(hasil.stickerHeightMm, asli.stickerHeightMm, 'properti lain dipertahankan');
  assert.notEqual(hasil, asli, 'mengembalikan objek baru');
  assert.equal(asli.stickerWidthMm, 60, 'objek asal tidak berubah');
});

test('preset lama in.torma tetap tersedia di samping preset baru', () => {
  assert.equal(PRESET_LAMA.length, 5);
  const undangan = PRESET_LAMA.find((p) => p.id === 'undangan');
  assert.ok(undangan);
  assert.equal(undangan.lebarMm, 60);
  assert.equal(undangan.tinggiMm, 30);
  assert.equal(undangan.jarakMm, 1);
  assert.equal(undangan.paddingX, 4);
  assert.equal(undangan.paddingY, 3);
  assert.ok(PRESET_LAMA.some((p) => p.id === 'kartu' && p.lebarMm === 90 && p.tinggiMm === 54));
  assert.equal(MEDIA_LAMA_TAMBAHAN.length, 1);
  assert.equal(MEDIA_LAMA_TAMBAHAN[0].widthMm, 329);
  assert.equal(MEDIA_LAMA_TAMBAHAN[0].heightMm, 483);
});

// ---------------------------------------------------------------------------
// Kontrak UI: halaman, tab, panel, pratinjau, dialog, ekspor
// ---------------------------------------------------------------------------

test('halaman memakai AdminShell active="stiker" dan tidak mengambil data pelanggan dari server', () => {
  /*
   * Menu sidebar punya entri sendiri untuk Alat Stiker (`key: 'stiker'`).
   * Dulu halaman memakai active="tools", sehingga sidebar menyorot Studio
   * Desain saat pengguna berada di Alat Stiker.
   */
  assert.match(halaman, /<AdminShell active="stiker" title="Alat Stiker">/);
  assert.doesNotMatch(halaman, /<AdminShell active="tools"/);
  assert.match(navAdmin, /key: 'stiker',\s*href: '\/admin\/stiker',/);
  assert.ok(
    halaman.includes('Semua nama diproses di browser ini dan'),
    'pernyataan privasi lokal harus tampil',
  );
  assert.ok(halaman.includes('tidak dikirim ke server'));

  /* Tidak ada fetch/XHR di halaman; font dimuat dari berkas statis /fonts sendiri. */
  assert.doesNotMatch(halaman, /\bfetch\s*\(/, 'halaman tidak boleh fetch apa pun');
  assert.doesNotMatch(halaman, /XMLHttpRequest|axios/);
  assert.match(awal, /fetch\(`\/fonts\/\$\{info\.berkas\}`\)/);
  assert.ok(!awal.includes('data_nama'));
  assert.ok(!halaman.includes('data_nama'), 'contoh tidak boleh dari berkas data pelanggan');

  /* Memuat contoh memakai generator sintetis dan memberi tahu pengguna. */
  assert.match(halaman, /const handleLoadSample = useCallback\(\(\) => \{\s*const contoh = buatItemContohSintetis\(\);/);
  assert.match(halaman, /nama contoh sintetis dimuat — bukan data pelanggan\./);
  assert.match(halaman, /setLayarMobile\('pratinjau'\)/);
});

test('navigasi: 4 layar mobile (Pratinjau/Data/Ukuran/Desain) + 3 tab desktop ber-ARIA', () => {
  const blokMobile = halaman.match(/const TAB_MOBILE[^=]*=\s*\[([\s\S]*?)\n\];/);
  assert.ok(blokMobile, 'TAB_MOBILE hilang');
  const mobile = [...blokMobile[1].matchAll(/id:\s*'([^']+)',\s*label:\s*'([^']+)'/g)].map((m) => [
    m[1],
    m[2],
  ]);
  assert.deepEqual(mobile, [
    ['pratinjau', 'Pratinjau'],
    ['data', 'Data'],
    ['ukuran', 'Ukuran'],
    ['desain', 'Desain'],
  ]);

  const blokDesktop = halaman.match(/const TAB_DESKTOP[^=]*=\s*\[([\s\S]*?)\n\];/);
  assert.ok(blokDesktop, 'TAB_DESKTOP hilang');
  const desktop = [...blokDesktop[1].matchAll(/id:\s*'([^']+)',\s*label:\s*'([^']+)'/g)].map((m) => [
    m[1],
    m[2],
  ]);
  assert.deepEqual(desktop, [
    ['data', 'Data'],
    ['ukuran', 'Ukuran'],
    ['desain', 'Desain'],
  ]);

  /* Nav layar ponsel: tersembunyi di desktop, 4 kolom, tombol 48px + aria-pressed. */
  assert.match(halaman, /aria-label="Layar alat stiker"/);
  assert.match(halaman, /grid-cols-4[^"]*lg:hidden/);
  assert.match(halaman, /aria-pressed=\{aktif\}/);
  assert.match(halaman, /inline-flex min-h-12 cursor-pointer flex-col items-center justify-center/);
  assert.match(halaman, /aria-pressed=\{aktif\}[\s\S]{0,900}\{tab\.label\}/);

  /* Tab desktop: role tablist + role tab + aria-selected + 44px. */
  assert.match(halaman, /role="tablist"/);
  assert.match(halaman, /aria-label="Panel pengaturan stiker"/);
  assert.match(halaman, /role="tab"/);
  assert.match(halaman, /aria-selected=\{aktif\}/);
  assert.match(halaman, /inline-flex min-h-11 cursor-pointer items-center justify-center gap-1\.5 rounded-md px-2 text-xs font-medium/);
  assert.match(halaman, /hidden grid-cols-3[^"]*lg:grid/);

  /* Pindah tab menyelaraskan panel kiri & layar pratinjau. */
  assert.match(halaman, /const pilihTabMobile = \(tab: LayarMobile\) => \{\s*setLayarMobile\(tab\);\s*if \(tab !== 'pratinjau'\) setTabSidebar\(tab\);\s*\};/);
  assert.match(halaman, /setTabSidebar\(tab\.id\);\s*setLayarMobile\('pratinjau'\);/);
  assert.match(halaman, /const pratinjauTampil = layarMobile === 'pratinjau';/);
  assert.match(halaman, /const tabAktif: TabSidebar =\s*layarMobile === 'pratinjau' \? tabSidebar : layarMobile;/);

  /* Ketiga panel punya cabang render sendiri. */
  assert.ok(halaman.includes("{tabAktif === 'data' && ("));
  assert.ok(halaman.includes("{tabAktif === 'ukuran' && ("));
  assert.ok(halaman.includes("{tabAktif === 'desain' && ("));
});

test('panel Data: unggah berkas apa pun, pilih kolom, saring duplikat, daftar manual, contoh sintetis', () => {
  assert.match(panelData, /type="file"/);
  // Format teks terstruktur ikut diterima; PDF/gambar ditolak dengan pesan OCR.
  assert.match(panelData, /accept="\.xlsx,\.xls,\.csv,\.json,\.html,\.htm,\.md,\.txt,\.tsv"/);
  assert.match(panelData, /onDragOver=/);
  assert.match(panelData, /onDrop=/);
  assert.match(panelData, /Muat Contoh Sintetis/);
  assert.match(panelData, /Ketik \/ Tempel Daftar/);
  assert.match(panelData, /checked=\{buangDuplikat\}/);
  assert.match(panelData, /role="alert"/);
  assert.match(panelData, /parsedSheet\.columns\.length > 1/);
  assert.match(panelData, /onColumnChange\(Number\(e\.target\.value\)\)/);
  assert.match(panelData, /id="st-kolom-data"/);
  assert.match(panelData, /min-h-11/);
  assert.match(panelData, /Perlu cek: \{stats\.warnings\}/);
  assert.match(panelData, /Tanpa peringatan/);
  assert.match(panelData, /1 Baris/);
  assert.match(panelData, /2 Baris/);

  /*
   * Alur unggah diperluas: xlsx/xls lewat SheetJS, csv lewat bacaCsv, dan
   * format teks lain (JSON/HTML/Markdown/TSV/TXT) lewat konverter teruji.
   * PDF & gambar ditolak dengan pesan OCR, bukan "format tidak didukung".
   */
  assert.match(halaman, /const tidakDidukung = pesanTidakDidukung\(berkas\.name\);/);
  assert.match(halaman, /if \(tidakDidukung\) throw new Error\(tidakDidukung\);/);
  assert.match(halaman, /if \(ext === 'xlsx' \|\| ext === 'xls'\) \{/);
  assert.match(halaman, /\} else if \(ext === 'csv'\) \{\s*parsed = parseTabelBuffer\(bacaCsv\(await berkas\.text\(\)\), berkas\.name, 'CSV'\);/);
  assert.match(halaman, /const konversi = teksKeTabel\(await berkas\.text\(\)\);/);
  assert.match(halaman, /if \(!konversi\.ok\) throw new Error\(konversi\.error\);/);
  assert.ok(
    !halaman.includes('Format tidak didukung. Gunakan berkas .xlsx, .xls, atau .csv.'),
    'pembatasan format lama harus sudah hilang',
  );
  assert.match(halaman, /if \(buangDuplikat\) \{\s*const saring = saringNamaKembar\(hasil\);\s*hasil = saring\.unik;\s*dibuang = saring\.duplikat\.length;\s*\}/);
  assert.match(halaman, /Tidak ada nama yang terbaca di kolom terpilih\./);
  assert.match(halaman, /nama terbaca dari kolom/);
  assert.match(halaman, /duplikat dibuang/);
  assert.match(halaman, /let hasil = extractItemsForColumn\(parsedSheet, kolom\);/);
  assert.match(halaman, /setParsedSheet\(\{ \.\.\.parsedSheet, selectedColumnIndex: kolom, items: hasil \}\);/);
  assert.match(halaman, /parsedSheet\.columns\.find\(/);
});

test('panel Ukuran: preset media & stiker, satuan cm/mm, orientasi, 5 bentuk, grid & slot kosong', () => {
  assert.match(panelUkuran, /MEDIA_PRESETS\.map\(/);
  assert.match(panelUkuran, /STICKER_PRESETS\.map\(/);
  assert.match(panelUkuran, /MEDIA_LAMA_TAMBAHAN\.map\(/);
  assert.match(panelUkuran, /PRESET_LAMA\.map\(/);
  assert.match(panelUkuran, /value=\{`lama:\$\{p\.id\}`\}/);
  assert.match(panelUkuran, /if \(preset\.defaultShape\) onSettingsChange\(\{ shape: preset\.defaultShape \}\);/);
  assert.match(panelUkuran, /nilai: 'cm', label: 'cm'/);
  assert.match(panelUkuran, /nilai: 'mm', label: 'mm'/);
  assert.match(panelUkuran, /nilai: 'portrait', label: 'Potret'/);
  assert.match(panelUkuran, /nilai: 'landscape', label: 'Lanskap'/);
  assert.match(panelUkuran, /label=\{`Lebar kertas \(\$\{unit\}\)`\}/);
  assert.match(panelUkuran, /Hitung grid otomatis/);
  assert.match(panelUkuran, /checked=\{layout\.autoGrid\}/);
  assert.match(panelUkuran, /customCols/);
  assert.match(panelUkuran, /checked=\{settings\.showEmptyCutLines\}/);
  assert.match(panelUkuran, /disabled=\{settings\.pdfCanvasMode === 'text-only'\}/);
  assert.match(panelUkuran, /OPSI_BENTUK\.map\(/);
  assert.match(panelUkuran, /aria-pressed=\{aktif\}/);
  assert.match(panelUkuran, /grid\.cols\} × \{grid\.rows\} = \{grid\.stickersPerPage\}/);

  /* Kelima bentuk tersedia lengkap dengan label. */
  for (const bentuk of ['rounded', 'rectangle', 'pill', 'circle', 'chamfer']) {
    assert.ok(komponen.includes(`  ${bentuk}:`), `bentuk ${bentuk} hilang dari OPSI_BENTUK/LABEL_BENTUK`);
  }
  assert.equal((komponen.match(/case '(rectangle|pill|circle|chamfer|rounded)':/g) ?? []).length, 5);

  /* Halaman menghitung grid dari layout + bentuk, dan mempertahankan properti layout lain saat menambal. */
  assert.match(halaman, /computeGridLayout\(settings\.layout, settings\.shape\)/);
  assert.match(halaman, /setSettings\(\(prev\) => \(\{ \.\.\.prev, layout: \{ \.\.\.prev\.layout, \.\.\.patch \} \}\)\)/);
});

test('panel Desain: 6 tema, 4 font Geist, ukuran font, opsi pasangan, 3 mode canvas, peringatan, reset', () => {
  assert.match(panelDesain, /COLOR_THEME_PRESETS\.map\(/);
  assert.match(panelDesain, /CANVAS_SWATCHES/);
  assert.match(panelDesain, /TEXT_SWATCHES/);
  assert.match(panelDesain, /FONT_STIKER\.map\(/);
  assert.match(panelDesain, /FONT_SIZE_PRESETS\.map\(/);
  assert.equal(FONT_STIKER.length, 4);
  assert.match(panelDesain, /min=\{MIN_SINGLE_LINE_PT\}/);
  assert.match(panelDesain, /max=\{MAX_BASE_FONT_PT\}/);
  assert.match(panelDesain, /step=\{0\.25\}/);
  assert.match(panelDesain, /checked=\{settings\.partnerOnSecondLine\}/);
  assert.match(panelDesain, /Pasangan selalu di baris ke-2/);
  assert.match(panelDesain, /Kembalikan pengaturan standar/);

  /* Tiga mode canvas ekspor + penjelasannya. */
  for (const mode of ['white-canvas', 'canvas-with-outline', 'text-only']) {
    assert.ok(panelDesain.includes(`nilai: '${mode}'`), `opsi mode ${mode} hilang`);
  }
  assert.match(panelDesain, /value=\{settings\.pdfCanvasMode\}/);
  assert.match(panelDesain, /OPSI_CANVAS\.map\(/);

  /* Daftar peringatan dapat diklik untuk melompat ke stiker. */
  assert.match(panelDesain, /peringatan\.slice\(0, 8\)\.map\(/);
  assert.match(panelDesain, /onClick=\{\(\) => onJumpToSticker\(p\.id\)\}/);
  assert.match(panelDesain, /p\.reason/);

  /* Reset mengembalikan seluruh pengaturan ke standar dan memberi tahu nilainya. */
  assert.match(halaman, /const handleResetDefaults = useCallback\(\(\) => \{\s*setSettings\(buatPengaturanAwal\(\)\);/);
  assert.match(halaman, /Pengaturan dikembalikan ke standar: 33 × 54 cm, stiker 6 × 3 cm, Geist SemiBold 14 pt\./);
  assert.match(halaman, /onResetDefaults=\{handleResetDefaults\}/);
});

test('font Geist dan fit teks: font didaftarkan, grid & parameter aman diteruskan ke fitStickerText', () => {
  assert.match(halaman, /daftarkanFontStiker\(settings\.fontId, siap\.font as unknown as FontMetrik\)/);
  assert.match(halaman, /const siap = await ambilFont\(settings\.fontId\);/);
  assert.match(halaman, /muatFontStiker\(id as FontStikerId\)/);
  assert.match(halaman, /setRevisiFont\(\(r\) => r \+ 1\)/);
  assert.match(
    halaman,
    /fitStickerText\(\s*item,\s*settings\.fontId,\s*settings\.baseFontSizePt,\s*grid\.maxTextWidthMm,\s*grid\.maxTextHeightMm,\s*settings\.partnerOnSecondLine,\s*\)/,
  );
  assert.match(halaman, /useMemo\(\(\) => \{[\s\S]{0,80}void revisiFont;[\s\S]{0,60}items\.map\(\(item\) =>/);
  assert.match(halaman, /totalPages = Math\.max\(1, Math\.ceil\(fitted\.length \/ grid\.stickersPerPage\)\)/);
  assert.match(halaman, /settings\.partnerOnSecondLine,\s*grid\.maxTextWidthMm,\s*grid\.maxTextHeightMm,\s*revisiFont,/);
  assert.match(halaman, /Font Geist gagal dimuat; lebar teks memakai perkiraan sampai font tersedia\./);
});

test('pratinjau: keadaan kosong menawarkan contoh sintetis; mode lembar/kartu; tombol ekspor PDF & SVG', () => {
  assert.match(pratinjau, /if \(stickers\.length === 0\) \{/);
  assert.match(pratinjau, /Unggah XLSX\/XLS\/CSV, tempel daftar nama, atau muat contoh sintetis/);
  assert.ok(pratinjau.indexOf('Muat Contoh Sintetis') > pratinjau.indexOf('stickers.length === 0'));
  assert.match(pratinjau, /onClick=\{onLoadSample\} className="min-h-12 text-xs"/);
  assert.match(pratinjau, /aria-pressed=\{tampilan === 'sheet'\}/);
  assert.match(pratinjau, /aria-pressed=\{tampilan === 'cards'\}/);
  assert.match(pratinjau, /aria-label="Cari nama di daftar stiker"/);
  assert.match(pratinjau, /onClick=\{onExportPdf\}/);
  assert.match(pratinjau, /onClick=\{onExportSvg\}/);
  assert.match(pratinjau, /PDF · \{totalPages\} lembar/);
  assert.match(pratinjau, /SVG · \{jumlahSvg\} berkas/);
  assert.match(pratinjau, /Panduan aman/);
  assert.match(pratinjau, /aria-pressed=\{showSafeGuides\}/);

  /* Slot kosong: hanya digambar bila ada canvas & opsi aktif. */
  assert.match(
    pratinjau,
    /const jumlahSlot =\s*adaCanvas && settings\.showEmptyCutLines \? perLembar : halamanStiker\.length;/,
  );
  assert.match(pratinjau, /Array\.from\(\{ length: jumlahSlot \}, \(_, slot\) => \{/);

  /* Halaman mengirim data yang benar ke Pratinjau dan memakai MiniStiker untuk kartu. */
  assert.match(halaman, /<Pratinjau\s+stickers=\{fitted\}\s+grid=\{grid\}/);
  assert.match(halaman, /settings=\{settings\}\s+showSafeGuides=\{showSafeGuides\}/);
  assert.match(halaman, /onOpenEdit=\{setEditingId\}/);
  assert.match(halaman, /onExportPdf=\{\(\) => void handleExportPdf\(\)\}\s+onExportSvg=\{\(\) => void handleExportSvg\(\)\}/);
  assert.match(pratinjau, /<MiniStiker/);
  assert.match(miniStiker, /buildStickerShapeSvgPath\(/);
  assert.match(miniStiker, /getLineYPositionsMm\(/);
  assert.match(miniStiker, /role="img"/);
  assert.match(miniStiker, /fontWeight=\{bobot\}/);
});

test('ekspor PDF vektor & SVG outline: modul kurva, nama berkas, ZIP multi-lembar, laporan huruf hilang', () => {
  assert.match(halaman, /import \{ buatPdfStikerVektor, namaBerkasPdfVektor \} from '\.\.\/\.\.\/lib\/sticker\/ekspor-pdf';/);
  assert.match(halaman, /import \{ buatSvgStikerVektor, jumlahBerkasSvg \} from '\.\.\/\.\.\/lib\/sticker\/ekspor-svg';/);
  assert.match(halaman, /import \{ unduhBlob, zipTeks \} from '\.\.\/\.\.\/lib\/sticker\/zip';/);

  assert.match(halaman, /if \(fitted\.length === 0\) \{\s*showToast\('Belum ada nama untuk dicetak\.', 'error'\);\s*return;\s*\}/);
  assert.match(halaman, /Ekspor PDF · \{totalPages\} lembar/);
  assert.match(halaman, /Ekspor SVG · \{totalBerkasSvg\} berkas/);
  assert.match(halaman, /const totalBerkasSvg = Math\.max\(1, jumlahBerkasSvg\(fitted\.length, grid\.stickersPerPage\)\);/);
  assert.match(halaman, /const bisaEkspor = fitted\.length > 0 && !mengekspor;/);

  /* PDF: daftar terpasang + pengaturan + font + grid, nama berkas dari tanggal, progres halaman. */
  assert.match(halaman, /const hasil = await buatPdfStikerVektor\(\{\s*daftar: fitted,\s*pengaturan: settings,\s*font: siap\.font,\s*grid,/);
  assert.match(halaman, /onProgres: \(selesai, total\) =>\s*setProgresEkspor\(\{ currentPage: selesai, totalPages: total \}\),/);
  assert.match(halaman, /namaBerkasPdfVektor\(grid\)/);
  assert.match(halaman, /type: 'application\/pdf'/);
  assert.match(halaman, /PDF siap: \$\{hasil\.lembar\} lembar, \$\{hasil\.stiker\} stiker\. Huruf sudah menjadi kurva/);

  /* SVG: satu berkas per lembar, ZIP bila > 1, lembar kosong tidak dibuat. */
  assert.match(halaman, /const totalBerkas = jumlahBerkasSvg\(fitted\.length, grid\.stickersPerPage\);/);
  assert.match(halaman, /for \(let h = 0; h < totalBerkas; h\+\+\) \{/);
  assert.match(halaman, /const hasil = buatSvgStikerVektor\(\{\s*daftar: fitted,\s*pengaturan: settings,\s*grid,\s*font: siap\.font,\s*halaman: h,\s*\}\);/);
  assert.match(halaman, /hasil\.hurufHilang\.forEach\(\(c\) => hilang\.add\(c\)\);/);
  assert.match(halaman, /berkas\[`Stiker_lembar_\$\{h \+ 1\}_dari_\$\{totalBerkas\}\.svg`\] = hasil\.svg;/);
  assert.match(halaman, /if \(totalBerkas === 1\) \{\s*unduhBlob\(\s*new Blob\(\[Object\.values\(berkas\)\[0\]\], \{ type: 'image\/svg\+xml' \}\),\s*`Stiker_\$\{wCm\}x\$\{hCm\}cm_outline\.svg`,/);
  assert.match(halaman, /zipTeks\(berkas\),\s*`Stiker_\$\{wCm\}x\$\{hCm\}cm_outline_\$\{totalBerkas\}_lembar\.zip`,/);
  assert.match(halaman, /font tidak memiliki \$\{hilang\.size\} karakter/);
  assert.match(halaman, /SVG siap: \$\{totalBerkas\} berkas, \$\{fitted\.length\} stiker\. Huruf sudah menjadi bentuk \(path\)\./);

  /* Tombol ekspor nonaktif saat tidak bisa ekspor, tetapi tetap hidup selama proses berjalan. */
  assert.match(halaman, /disabled=\{!bisaEkspor && !\(mengekspor && modeEkspor === 'pdf'\)\}/);
  assert.match(halaman, /disabled=\{!bisaEkspor && !\(mengekspor && modeEkspor === 'svg'\)\}/);
  assert.match(halaman, /role="status" aria-live="polite"/);
});

test('daftar manual, edit, dan hapus: id unik, saring duplikat, nomori ulang, fokus & Escape di dialog', () => {
  assert.match(halaman, /const handleApplyBulk = useCallback\(\s*\(lines: string\[\], mode: 'replace' \| 'append'\) => \{/);
  assert.match(halaman, /const bersih = lines\.map\(\(s\) => cleanStickerText\(s\)\)\.filter\(\(s\) => s\.length > 0\);/);
  assert.match(halaman, /id: `manual-\$\{cap\}-\$\{i\}`/);
  assert.match(halaman, /let next = mode === 'append' \? \[\.\.\.items, \.\.\.baru\] : baru;/);
  assert.match(halaman, /if \(mode === 'replace'\) setParsedSheet\(null\);/);
  assert.match(halaman, /const handleUpdateText = useCallback\([\s\S]{0,200}if \(!bersih\) return;[\s\S]{0,160}editedText: bersih/);
  assert.match(halaman, /const handleDelete = useCallback\([\s\S]{0,300}\.filter\(\(it\) => it\.id !== id\)\s*\.map\(\(it, idx\) => \(\{ \.\.\.it, originalIndex: idx \}\)\)/);
  assert.match(halaman, /showToast\('Stiker dihapus\.', 'info'\)/);

  /* ModalBulk: dua tab, preset ulangan, batas 1..2000, mode ganti/tambah, fokus awal & Escape. */
  assert.match(modalBulk, /const PRESET_ULANG = \[24, 40, 80, 160\] as const;/);
  assert.match(modalBulk, /role="tablist"/);
  assert.match(modalBulk, /role="tab"/);
  assert.match(modalBulk, /aria-selected=\{tab === 'list'\}/);
  assert.match(modalBulk, /aria-selected=\{tab === 'repeat'\}/);
  assert.match(modalBulk, /Math\.max\(1, Math\.min\(2000, Math\.round\(jumlahUlang\)\)\)/);
  assert.match(modalBulk, /value="replace"/);
  assert.match(modalBulk, /value="append"/);
  assert.match(modalBulk, /panelRef\.current\?\.focus\(\)/);
  assert.match(modalBulk, /if \(e\.key === 'Escape'\) onTutup\(\);/);
  assert.match(modalBulk, /role="dialog"/);
  assert.match(modalBulk, /aria-modal="true"/);
  assert.match(modalBulk, /aria-labelledby="st-bulk-judul"/);
  assert.match(modalBulk, /tabIndex=\{-1\}/);
  assert.match(modalBulk, /if \(e\.target === e\.currentTarget\) onTutup\(\);/);
  assert.match(modalBulk, /role="alert"/);

  /* ModalEdit: pratinjau langsung, reset ke teks asli, hapus, simpan nonaktif saat kosong. */
  assert.match(modalEdit, /const live = useMemo\(\s*\(\) =>\s*fitStickerText\(\s*\{ \.\.\.fitted\.item, editedText: draft \},/);
  assert.match(modalEdit, /const diubah = draft\.trim\(\) !== fitted\.item\.rawText;/);
  assert.match(modalEdit, /if \(!draft\.trim\(\)\) return;/);
  assert.match(modalEdit, /onClick=\{\(\) => setDraft\(fitted\.item\.rawText\)\}/);
  assert.match(modalEdit, /Reset ke teks asli/);
  assert.match(modalEdit, /Hapus stiker/);
  assert.match(modalEdit, /disabled=\{!draft\.trim\(\)\}/);
  assert.match(modalEdit, /if \(e\.key === 'Escape'\) onTutup\(\);/);
  assert.match(modalEdit, /role="dialog"/);
  assert.match(modalEdit, /aria-modal="true"/);
  assert.match(modalEdit, /areaRef\.current\?\.focus\(\)/);
  assert.match(modalEdit, /Teks kosong — tidak ada yang dicetak\./);
});

test('prompt simpan template muncul setelah upload data berhasil, tidak saat kosong/galat', () => {
  assert.match(halaman, /if \(tabAktif === 'data' && hasil\.length > 0\) \{\s*showToast\(`\$\{hasil\.length\} nama terbaca\. Simpan desain sebagai template\?`, 'info'\);\s*\}/);
  assert.match(halaman, /showToast\(\s*`\$\{hasil\.length\} nama terbaca dari kolom "\$\{kolom\?\.header \?\? ''\}" \(\$\{parsed\.sheetName\}\)\$\{\s*dibuang > 0 \? ` · \$\{dibuang\} duplikat dibuang` : ''\s*\}\.`,\s*'success',\s*\)/);
  /* Callback yang memakai tabAktif wajib mencantumkannya di dependensi. */
  assert.match(halaman, /\[buangDuplikat, sedangBaca, showToast, tabAktif\]/);
});

test('template desain: panel Desain memuat/menyimpan JSON di localStorage, terapkan, hapus, tanpa daftar nama', () => {
  /* PanelTemplate dipasang di tab Desain dan meneruskan pengaturan ke halaman. */
  assert.match(
    halaman,
    /\{tabAktif === 'desain' && \(\s*<PanelTemplate\s+settings=\{settings\}\s+onSettingsChange=\{ubahPengaturan\}\s+onTerapkanPengaturan=\{\(baru\) => setSettings\(baru\)\}\s+onPesan=\{showToast\}\s*\/>\s*\)\}/,
  );

  /* Simpan: nama kosong memakai bawaan, daftar disimpan ke localStorage + state. */
  assert.match(panelTemplate, /const namaTemplate = namaAktif \|\| 'Template tanpa nama';/);
  assert.match(panelTemplate, /const template = buatTemplate\(settings, namaTemplate\);/);
  assert.match(panelTemplate, /simpanDaftar\(tambahTersimpan\(tersimpan, template\)\);/);
  assert.match(panelTemplate, /localStorage\.setItem\(TEMPLATE_STORAGE_KEY, JSON\.stringify\(daftar\)\);/);
  assert.match(panelTemplate, /bacaDaftarTersimpan\(\s*typeof localStorage === 'undefined' \? null : localStorage\.getItem\(TEMPLATE_STORAGE_KEY\),\s*settings,\s*\)/);
  assert.match(panelTemplate, /onPesan\(`Template "\$\{template\.name\}" tersimpan\.`, 'success'\);/);
  assert.match(panelTemplate, /Penyimpanan browser penuh; template hanya tersedia di sesi ini\./);

  /* Unduh JSON memakai nama berkas aman; muat berkas memvalidasi lewat muatTemplate. */
  assert.match(panelTemplate, /JSON\.stringify\(template, null, 2\)/);
  assert.match(panelTemplate, /namaBerkasTemplate\(template\.name\)/);
  assert.match(panelTemplate, /const hasil = muatTemplate\(await berkas\.text\(\), settings\);/);
  assert.match(panelTemplate, /if \(!hasil\.ok\) \{\s*onPesan\(hasil\.error, 'error'\);\s*return;\s*\}/);
  assert.match(panelTemplate, /onTerapkanPengaturan\(hasil\.template\.settings\);/);
  assert.match(panelTemplate, /Template "\$\{hasil\.template\.name\}" dimuat dengan penyesuaian:/);
  assert.match(panelTemplate, /accept="\.json,application\/json"/);

  /* Tombol aksi minimal 40px (size md) + perluasan comfort-target 2px tiap sisi = 44px.
     size sm hanya 36px + 4px = 40px (temuan audit browser 320px). */
  assert.match(panelTemplate, /<Button type="button" size="md" onClick=\{simpan\}>/);
  assert.match(panelTemplate, /<Button type="button" size="md" variant="secondary" onClick=\{unduh\}>/);
  assert.match(
    panelTemplate,
    /<Button\s+type="button"\s+size="md"\s+variant="secondary"\s+onClick=\{\(\) => inputRef\.current\?\.click\(\)\}\s*>/,
  );
  assert.doesNotMatch(panelTemplate, /size="sm"/, 'PanelTemplate tidak boleh memakai tombol size sm (<44px)');

  /* Terapkan yang tersimpan + hapus berdasarkan nama; data nama tidak pernah disimpan. */
  assert.match(panelTemplate, /onTerapkanPengaturan\(template\.settings\);/);
  assert.match(panelTemplate, /simpanDaftar\(hapusTersimpan\(tersimpan, template\.name\)\);/);
  assert.ok(panelTemplate.includes('Data nama tidak ikut tersimpan.'));
  assert.ok(
    !/\bStickerItem\b|daftarNama|\bitems=\{/.test(panelTemplate),
    'PanelTemplate tidak boleh menerima daftar nama pelanggan',
  );
});

test('kontrol kustom menjaga target sentuh >= 44px, fokus terlihat, dan masukan angka toleran', () => {
  /* Input angka menerima koma desimal & mengosongkan tanpa memaksa nilai saat mengetik. */
  assert.match(kontrol, /const angka = Number\(mentah\.replace\(',', '\.'\)\);/);
  assert.match(kontrol, /if \(mentah\.trim\(\) === '' \|\| !Number\.isFinite\(angka\)\) return;/);
  assert.match(kontrol, /let bersih = Math\.min\(max, Math\.max\(min, angka\)\);/);
  assert.match(kontrol, /onBlur=\{\(\) => setTeks\(rapikanAngka\(nilai\)\)\}/);
  assert.match(kontrol, /className=\{`min-h-11 \$\{className\}`\}/);

  /* Pemilih warna: input warna 44px, tombol swatch 44px, hex divalidasi. */
  assert.match(kontrol, /const HEX_SAH = \/\^#\[0-9a-f\]\{6\}\$\/i;/);
  assert.match(kontrol, /className="h-11 w-11 shrink-0 cursor-pointer/);
  assert.match(kontrol, /if \(HEX_SAH\.test\(mentah\)\) onUbah\(mentah\.toUpperCase\(\)\);/);
  assert.match(kontrol, /relative inline-flex size-11 cursor-pointer/);
  assert.match(kontrol, /aria-pressed=\{aktif\}/);

  /* CentangBaris & PilihanSegmen 44px + peran ARIA. */
  assert.match(kontrol, /flex min-h-11 items-start gap-2\.5 py-1 text-xs/);
  assert.match(kontrol, /role="group"/);
  assert.match(kontrol, /aria-pressed=\{aktif\}/);
  assert.match(kontrol, /inline-flex min-h-11 cursor-pointer items-center justify-center/);

  /* Semua berkas UI stiker memasang indikator fokus eksplisit pada kontrol interaktif. */
  for (const [nama, isi] of [
    ['AdminStickerToolPage.tsx', halaman],
    ['PanelData.tsx', panelData],
    ['PanelUkuran.tsx', panelUkuran],
    ['PanelDesain.tsx', panelDesain],
    ['Pratinjau.tsx', pratinjau],
    ['ModalBulk.tsx', modalBulk],
    ['ModalEdit.tsx', modalEdit],
    ['kontrol.tsx', kontrol],
    ['PanelTemplate.tsx', panelTemplate],
  ] as const) {
    const mematikan = isi.split('\n').filter((b) => b.includes('outline-none'));
    for (const baris of mematikan) {
      assert.match(baris, /focus-visible:outline/, `${nama}: outline-none tanpa pengganti`);
    }
  }
  assert.ok((pratinjau.match(/min-h-11/g) ?? []).length >= 8, 'kontrol pratinjau harus 44px');
  assert.ok((panelData.match(/min-h-11/g) ?? []).length >= 5, 'kontrol panel data harus 44px');
  assert.ok((modalBulk.match(/min-h-11/g) ?? []).length >= 7, 'kontrol modal bulk harus 44px');
});

/* Tipe dipakai untuk memastikan impor perilaku tetap tersambung. */
const _cekItem: StickerItem | null = null;
void _cekItem;
