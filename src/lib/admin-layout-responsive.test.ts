/**
 * Penjaga layout admin responsif (temuan terukur, bukan dugaan).
 *
 * Diukur dengan Chromium/CDP pada 320/390/768/1280 px untuk 8 halaman admin:
 * - `/admin/pemilik` melebar 437px pada 320 dan 390 karena grid tanpa
 *   `grid-cols-1` memakai lebar min-content anaknya.
 * - `/admin/layanan` melebar 384px pada 320 karena header `h-14` tidak boleh
 *   membungkus, sehingga judul + dua tombol aksi tidak pernah muat.
 *
 * Setelah perbaikan: 32 kombinasi halaman x lebar tanpa overflow.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = process.cwd();
const baca = (rel: string) =>
  readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');

test('header admin boleh membungkus di layar sempit', () => {
  const shell = baca('src/components/layout/AdminShell.tsx');
  assert.match(shell, /flex min-h-14 flex-wrap/, 'header harus min-h-14 + flex-wrap, bukan h-14 tetap');
  assert.doesNotMatch(shell, /sticky top-0 z-30 flex h-14 /, 'h-14 tetap mengembalikan overflow 320px');
  assert.match(
    shell,
    /ml-auto flex min-w-0 flex-wrap/,
    'grup aksi kanan harus boleh membungkus dan mendorong ke kanan',
  );
});

test('grid beranda Owner memakai kolom yang boleh menyusut', () => {
  const page = baca('src/pages/admin/AdminOwnerPage.tsx');
  assert.match(page, /grid grid-cols-1 gap-4 xl:grid-cols-\[minmax\(0,1\.35fr\)_minmax\(0,1fr\)\]/);
  assert.match(page, /grid grid-cols-1 gap-4 lg:grid-cols-3/);
});

test('grid halaman sistem memakai kolom yang boleh menyusut', () => {
  const page = baca('src/pages/admin/AdminSystemPage.tsx');
  // Dua grid (skeleton & kartu): keduanya harus punya grid-cols-1.
  assert.equal(
    (page.match(/grid grid-cols-1 gap-4 md:grid-cols-2/g) ?? []).length,
    2,
    'kedua grid halaman sistem harus grid-cols-1 sebelum md:grid-cols-2',
  );
  assert.doesNotMatch(page, /grid gap-4 md:grid-cols-2/);
});
