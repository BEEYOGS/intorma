/**
 * Penjaga halaman Admin Konversi Data (`/admin/konversi-data`).
 *
 * Dua lapis:
 *   1. Metadata & navigasi: rute benar-benar dirender App.tsx, tertaut dari
 *      menu Produksi, dan punya judul noindex (pernah tertinggal: menu ada
 *      tetapi rutenya tidak terdaftar sehingga jatuh ke 404).
 *   2. Kontrak halaman: unggah/tarik berkas diproses lokal lewat modul
 *      `berkas.ts` teruji, tombol unduhan nonaktif sebelum ada tabel, dan
 *      tidak ada pengiriman data ke server.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NOT_FOUND_META, getRouteMeta } from '../route-meta';

const akar = process.cwd();
const baca = (rel: string) => readFileSync(join(akar, rel), 'utf8').replace(/\r\n/g, '\n');

const app = baca('src/App.tsx');
const nav = baca('src/components/layout/admin-nav.ts');
const halaman = baca('src/pages/admin/AdminDataConvertPage.tsx');

test('rute /admin/konversi-data dirender, tertaut di menu Produksi, dan memakai metadata noindex sendiri', () => {
  assert.match(
    app,
    /const AdminDataConvertPage = lazy\(\(\) =>\s*import\('\.\/pages\/admin\/AdminDataConvertPage'\)\.then\(\(m\) => \(\{ default: m\.AdminDataConvertPage \}\)\),\s*\);/,
  );
  assert.match(app, /if \(path === '\/admin\/konversi-data'\) return .*<AdminDataConvertPage \/>/);

  const entriNav = nav.match(
    /\{\s*key: 'data',\s*href: '\/admin\/konversi-data',\s*label: 'Konversi Data',\s*group: 'Produksi',[\s\S]*?\n  \},/,
  );
  assert.ok(entriNav, 'menu Konversi Data harus ada di grup Produksi');

  const meta = getRouteMeta('/admin/konversi-data');
  assert.notEqual(meta.title, NOT_FOUND_META.title);
  assert.match(meta.title, /Konversi Data/);
  assert.equal(meta.noindex, true);
  assert.match(meta.description, /Excel/i);
});

test('halaman Konversi Data: pakai modul berkas teruji, bukan fetch ke server', () => {
  assert.match(halaman, /<AdminShell active="data" title="Konversi Data">/);
  assert.match(
    halaman,
    /import \{ bacaBerkasData, keCsv, namaDasar \} from '\.\.\/\.\.\/lib\/konversi\/berkas';/,
  );
  assert.match(halaman, /const tabel = await bacaBerkasData\(berkas\);/);
  assert.match(halaman, /const tabel = status\.kind === 'ready' \? status\.tabel : null;/);
  assert.doesNotMatch(halaman, /\bfetch\s*\(/, 'halaman tidak boleh mengirim data ke server');
  assert.doesNotMatch(halaman, /XMLHttpRequest|axios/);
  assert.ok(halaman.includes('Semua diproses di browser.'));
});

test('input berkas: semua format teks/spreadsheet diterima, PDF/gambar ditolak lewat modul', () => {
  assert.match(
    halaman,
    /type="file" accept="\.xlsx,\.xls,\.csv,\.json,\.html,\.htm,\.md,\.txt,\.tsv"/,
  );
  assert.match(halaman, /if \(f\) void muat\(f\);/);
  assert.match(halaman, /onDragOver=\{\(e\) => e\.preventDefault\(\)\}/);
  assert.match(halaman, /onDrop=\{onDrop\}/);
  assert.match(halaman, /aria-label="Unggah berkas data\. Bisa tarik dan lepas\."/);
  assert.ok(halaman.includes('PDF/gambar butuh OCR (belum didukung).'));
});

test('umpan balik & pratinjau: status loading, galat role=alert, toast, tabel 30 baris pertama', () => {
  assert.match(halaman, /setStatus\(\{ kind: 'loading' \}\);/);
  assert.match(halaman, /role="alert"/);
  assert.match(halaman, /setStatus\(\{ kind: 'error', message \}\);/);
  assert.match(halaman, /showToast\(`Terbaca: \$\{tabel\.baris\.length\} baris data \(\$\{tabel\.jenis\.toUpperCase\(\)\}\)\.`, 'success'\);/);
  assert.match(halaman, /const pratinjauBaris = tabel \? tabel\.baris\.slice\(0, 30\) : \[\];/);
  assert.match(halaman, /const pratinjauKolom = tabel \? \(tabel\.header\.length \? tabel\.header :/);
  assert.match(halaman, /Belum ada data\. Unggah berkas untuk melihat tabel\./);
  assert.match(halaman, /MAKS_BARIS\.toLocaleString\('id-ID'\)/);
  assert.match(halaman, /<th key=\{i\}/);
});

test('unduhan Excel/CSV: nonaktif sebelum ada tabel, Excel lewat SheetJS, CSV lewat keCsv', () => {
  const tombolNonaktif = halaman.match(/disabled=\{status\.kind !== 'ready'\}/g) ?? [];
  assert.equal(tombolNonaktif.length, 2, 'kedua tombol unduh harus nonaktif sebelum tabel siap');

  assert.match(halaman, /const XLSX = await import\('xlsx'\);/);
  assert.match(halaman, /const aoa = status\.tabel\.header\.length\s*\?\s*\[status\.tabel\.header, \.\.\.status\.tabel\.baris\]\s*:\s*status\.tabel\.baris;/);
  assert.match(halaman, /XLSX\.utils\.aoa_to_sheet\(aoa\)/);
  assert.match(halaman, /XLSX\.utils\.book_append_sheet\(wb, ws, 'Data'\)/);
  assert.match(halaman, /XLSX\.write\(wb, \{ bookType: 'xlsx', type: 'array' \}\)/);
  assert.match(halaman, /unduhBlob\(`\$\{namaDasar\(status\.nama\)\}\.xlsx`/);
  assert.match(halaman, /new Blob\(\[keCsv\(status\.tabel\)\], \{ type: 'text\/csv;charset=utf-8' \}\)/);
  assert.match(halaman, /unduhBlob\(`\$\{namaDasar\(status\.nama\)\}\.csv`/);
  assert.match(halaman, /showToast\('Excel \(\.xlsx\) diunduh\.', 'success'\);/);
  assert.match(halaman, /showToast\('CSV diunduh\.', 'success'\);/);
});
