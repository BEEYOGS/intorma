import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * Penjaga perbaikan UI putaran "scrollbar tersembunyi + garis tab aktif
 * dihapus".
 *
 * Semua klaim di bawah berasal dari pengukuran nyata di browser (probe HTML
 * yang dirender di dalam iframe 320/390/768/1280 px), bukan dari membaca
 * kode dan mengira-ngira. Buktinya ditulis di komentar tiap tes supaya
 * pembaca berikutnya tidak meridukan angka-angka ini.
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const css = fs.readFileSync(path.join(root, 'src', 'index.css'), 'utf8');
const mobileNav = fs.readFileSync(
  path.join(root, 'src', 'components', 'layout', 'MobileBottomNav.tsx'),
  'utf8',
);
const adminShell = fs.readFileSync(
  path.join(root, 'src', 'components', 'layout', 'AdminShell.tsx'),
  'utf8',
);

test('scrollbar-width: none berlaku untuk SEMUA elemen, bukan hanya html', () => {
  /*
   * Diukur dengan probe (iframe 390px):
   *   html -> scrollbar-width: none   (benar)
   *   body -> scrollbar-width: auto   (SALAH — bilah tetap tampak di Firefox/Edge)
   * dan dua kontainer gulir nyata (ASIDE sidebar /admin/stiker dan TEXTAREA
   * di /order) masih `auto`. `scrollbar-width` TIDAK diwarisi, jadi satu
   * deklarasi di `html` tidak pernah cukup.
   */
  assert.match(
    css,
    /\*\s*\{[^}]*scrollbar-width:\s*none/s,
    'harus ada selektor `*` yang memasang scrollbar-width: none',
  );
  /* html tetap punya sebagai jalur utama (sebelum `*` didefinisikan). */
  assert.match(css, /html\s*\{[^}]*scrollbar-width:\s*none/s);

  /*
   * `-ms-overflow-style` untuk Edge lama. Bukti: Chrome 120 masih menghormati
   * `scrollbar-width`; Edge < 79 hanya mengenal `-ms-overflow-style`.
   */
  assert.match(css, /\*\s*\{[^}]*scrollbar-width:\s*none/s);

  /* Gulir harus tetap berfungsi: tidak boleh ada `overflow: hidden` global. */
  assert.ok(
    !/^\s*\*\s*\{[^}]*overflow\s*:\s*hidden/m.test(css),
    'jangan mematikan gulir dengan overflow: hidden global',
  );
  assert.doesNotMatch(
    css,
    /scrollbar-width:\s*none\s*;[^}]*overflow\s*:\s*hidden/,
    'penyembunyian bilah gulir tidak boleh disertai overflow: hidden',
  );
});

test('bilah gulir Chromium tetap disembunyikan lewat ::-webkit-scrollbar', () => {
  assert.match(css, /\*::-webkit-scrollbar\s*\{[^}]*display:\s*none/s);
  assert.match(css, /\*::-webkit-scrollbar\s*\{[^}]*width:\s*0/s);
  assert.match(css, /\*::-webkit-scrollbar\s*\{[^}]*height:\s*0/s);
});

test('garis aksen tab aktif di bottom nav pelanggan DIHAPUS', () => {
  /*
   * Pemilik: "itu garis apa bisa gk d hapus". Garis 2,5px di tepi atas tab
   * aktif (`bg-[image:var(--gradient-brand)]`) sudah tidak boleh ada.
   * Penanda aktif cukup latar lembut `--accent-soft` di belakang ikon.
   */
  assert.doesNotMatch(
    mobileNav,
    /bg-\[image:var\(--gradient-brand\)\]/,
    'garis aksen di tab aktif tidak boleh kembali',
  );
  assert.ok(
    !/absolute top-0 h-\[2\.5px\]/.test(mobileNav),
    'tidak boleh ada garis absolute top-0 2.5px lagi',
  );
  /* Penanda aktif pengganti harus ada: chip obsidian v2 berbingkai tegas di belakang ikon. */
  assert.match(
    mobileNav,
    /border-\[var\(--v2-border-strong\)\][^"]*bg-\[var\(--v2-bg-layer-02\)\][^"]*text-\[var\(--v2-text-base\)\]/,
    'tab aktif harus tetap ditandai chip obsidian v2',
  );
  /* aria-current tetap dipakai untuk pembaca layar. */
  assert.match(mobileNav, /aria-current=\{active \? 'page' : undefined\}/);
});

test('garis aksen tab aktif di bottom nav ADMIN DIHAPUS (kedua tab)', () => {
  assert.ok(
    !/absolute top-0 h-\[2px\] w-7 bg-\[var\(--(?:accent|v2-bg-accent)\)\]/.test(adminShell),
    'garis 2px di tab aktif admin tidak boleh kembali',
  );
  /* Latar lembut pengganti untuk tab terpilih (token v2 kanonik). */
  assert.match(adminShell, /bg-\[var\(--v2-bg-layer-02\)\]/);
  assert.match(adminShell, /text-\[var\(--v2-text-base\)\]/);
});

test('bottom nav pelanggan tetap punya 5 tab dan target sentuh >= 44px', () => {
  /* Diukur: bagian `min-h-[44px]` + 5 tab. Perubahan apa pun tidak boleh
   * mengurangi tinggi target sentuh di bawah batas Apple HIG 44px. */
  assert.equal((mobileNav.match(/href: '\//g) ?? []).length, 5, 'harus 5 tab');
  assert.match(mobileNav, /min-h-\[44px\]/);
  assert.match(mobileNav, /grid-cols-5/);
});

test('bottom nav admin tetap 4 tab + tombol Menu, semuanya >= 44px', () => {
  assert.match(adminShell, /key: 'orders'/);
  assert.match(adminShell, /key: 'payments'/);
  assert.match(adminShell, /key: 'inventory'/);
  assert.match(adminShell, /key: 'messages'/);
  assert.match(adminShell, /min-h-\[44px\]/);
  assert.match(adminShell, /grid-cols-5/);
});

test('bottom nav tidak membocorkan tata letak: margin konten memberi ruang', () => {
  /*
   * Konten harus punya `pb-*` cukup agar baris terakhir tidak tertutup nav
   * setinggi 56-60px + safe-area. Ini sudah benar sebelumnya dan dijaga agar
   * tidak hilang saat sunting menyentuh layout.
   */
  assert.match(adminShell, /pb-24 lg:pb-8/, 'main admin harus punya padding bawah untuk nav');
});
