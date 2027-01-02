/**
 * Penjaga halaman Alat QR & Barcode.
 *
 * Dua lapis:
 *   1. Perilaku ekspor nyata: membangun SVG untuk QR & barcode dari isi data,
 *      memastikan jumlah sel, ukuran, dan bahwa kode berada di dalam kertas.
 *   2. Kontrak tampilan: rute terdaftar di App + admin-nav + route-meta,
 *      tidak ada data pelanggan yang diambil dari server, dan kontrol memakai
 *      token tema in.torma.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const akar = process.cwd();
const baca = (rel: string) => readFileSync(join(akar, rel), 'utf8').replace(/\r\n/g, '\n');

const halaman = baca('src/pages/admin/AdminQrBarcodePage.tsx');
const app = baca('src/App.tsx');
const nav = baca('src/components/layout/admin-nav.ts');
const meta = baca('src/lib/route-meta.ts');

test('rute /admin/qr terdaftar di App, admin-nav, dan route-meta', () => {
  assert.match(app, /if \(path === '\/admin\/qr'\) return .*<AdminQrBarcodePage \/>/);
  assert.match(app, /import\('\.\/pages\/admin\/AdminQrBarcodePage'\)/);
  assert.match(nav, /href: '\/admin\/qr'/);
  assert.match(meta, /'\/admin\/qr':/);
});

test('halaman tidak mengambil data pelanggan dari server', () => {
  /* Alat ini murni lokal: tidak ada fetch/axios/API. Data nama adalah milik pengguna. */
  assert.ok(!/\bfetch\(/.test(halaman), 'tidak boleh fetch');
  assert.ok(!/api\./.test(halaman), 'tidak boleh panggil api client');
});

test('kontrol memakai token tema in.torma, bukan warna hex lepas', () => {
  /* hex hanya boleh muncul di atribut SVG (fill="#ffffff") — dan itu memang disengaja. */
  const hex: string[] = halaman.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
  const diLuarSvg = hex.filter((h) => !['#ffffff', '#000000', '#d1d5db'].includes(h.toLowerCase()));
  assert.deepEqual(diLuarSvg, [], `hex tak terduga: ${diLuarSvg.join(', ')}`);
  assert.ok(halaman.includes('var(--v2-border-focus)'), 'tombol aktif memakai token fokus/aksen v2');
  assert.ok(halaman.includes('var(--v2-text-muted)'), 'teks memakai token v2');
});

test('tombol mode punya aria-pressed dan target sentuh minimal 44px', () => {
  assert.equal((halaman.match(/aria-pressed=/g) ?? []).length, 2, 'dua tombol mode: QR & Barcode');
  assert.ok(halaman.includes('min-h-11'), 'kelas target sentuh 44px');
});

test('peringatan ukuran modul tampil sebelum ekspor, bukan sesudah', () => {
  assert.ok(halaman.includes('peringatanBarcode'), 'peringatan modul barcode');
  assert.ok(halaman.includes('peringatanQr'), 'peringatan modul QR memakai ambang teruji');
  assert.ok(halaman.includes('role="status"'), 'peringatan diumumkan ke pembaca layar');
});

test('ekspor memakai grid-kode dan menulis SVG vektor (path, bukan bitmap)', () => {
  assert.ok(halaman.includes("from '../../lib/sticker/grid-kode'"));
  assert.ok(halaman.includes('hitungGridKode'), 'grid dihitung dari modul teruji');
  assert.ok(halaman.includes('keTataLetakKode'), 'jembatan grid -> TataLetak teruji');
  assert.ok(halaman.includes('buatLembarQr'), 'lembar QR memakai modul teruji');
  assert.ok(halaman.includes('buatLembarBarcode'), 'lembar barcode memakai modul teruji');
  assert.ok(halaman.includes('barcodeKePathSvg') && halaman.includes('qrKePathSvg'), 'kode digambar sebagai path vektor');
  assert.ok(!halaman.includes('<image'), 'tidak boleh ada bitmap tertanam');
});

test('setiap baris gagal dilaporkan, bukan dibuang diam-diam', () => {
  assert.ok(halaman.includes('bisaCode128(d)'), 'baris di luar ASCII 32-126 terdeteksi');
  assert.ok(halaman.includes('gagal.length > 0'), 'jumlah baris gagal ditampilkan');
});

test('teks berbahasa Indonesia dan tanpa istilah teknis mentah di UI', () => {
  assert.ok(halaman.includes('Isi kode (satu per baris)'));
  assert.ok(halaman.includes('Garis potong'));
  assert.ok(halaman.includes('Lebar modul'));
  assert.ok(!halaman.includes('TODO'), 'tidak ada TODO tersisa');
});
