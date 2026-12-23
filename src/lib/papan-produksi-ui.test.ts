/**
 * Penjaga wiring papan produksi.
 *
 * Modul murni `papan-produksi.ts` hanya berguna bila papan produksi di
 * AdminOrdersPage benar-benar memakainya untuk urutan, kolom, dan hitungan
 * terlambat.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = process.cwd();
const baca = (rel: string) =>
  readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');

function bagianPapan(): string {
  const page = baca('src/pages/admin/AdminOrdersPage.tsx');
  const mulai = page.indexOf('BOARD_STAGES.map((colStatus)');
  const selesai = page.indexOf('{showCreate &&', mulai);
  assert.ok(mulai > 0 && selesai > mulai, 'blok papan produksi harus ditemukan');
  return page.slice(mulai, selesai);
}

test('papan produksi memakai pengelompokan dan urutan dari papan-produksi.ts', () => {
  const page = baca('src/pages/admin/AdminOrdersPage.tsx');
  assert.match(page, /from '\.\.\/\.\.\/lib\/papan-produksi'/);
  assert.match(page, /const papanProduksi = useMemo\(\(\) => \{/);
  assert.match(page, /const items = filteredOrders\.map\(\(order\) => \(\{ order, item: itemPapanDariOrder\(order\) \}\)\)/);
  assert.match(page, /const grouped = kelompokkanPerTahap\(items\.map\(\(\{ item \}\) => item\)\)/);
  const papan = bagianPapan();
  assert.match(papan, /BOARD_STAGES\.map\(\(colStatus\)/);
  assert.match(papan, /const colOrders = papanProduksi\.columns\[colStatus\]/);
  assert.doesNotMatch(
    papan,
    /filteredOrders\.filter\(\(o\) => o\.status === colStatus\)/,
    'kolom papan tidak boleh kembali memfilter mentah tanpa urutan modul',
  );
});

test('papan produksi menampilkan hitungan terlambat dan badge prioritas/tenggat', () => {
  const page = baca('src/pages/admin/AdminOrdersPage.tsx');
  assert.match(page, /terlambat\[stage\] = hitungTerlambat\(stageItems, now\)/);
  const papan = bagianPapan();
  assert.match(papan, /const colTerlambat = papanProduksi\.terlambat\[colStatus\]/);
  assert.match(papan, /\{colTerlambat > 0 && \(/);
  assert.match(papan, /\{colTerlambat\} terlambat/);
  assert.match(papan, /const sla = deadlineBadgeInfo\(o\.deadline_at, o\.status, liveNow\)/);
  assert.match(papan, /o\.priority === 'urgent'/);
  assert.match(papan, /Urgent/);
  assert.match(papan, /\{sla\.label\}/);
});
