import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const halaman = fs.readFileSync('src/pages/admin/AdminImageToolPage.tsx', 'utf8');
const app = fs.readFileSync('src/App.tsx', 'utf8');
const nav = fs.readFileSync('src/components/layout/admin-nav.ts', 'utf8');
const meta = fs.readFileSync('src/lib/route-meta.ts', 'utf8');

test('halaman alat gambar: memakai modul operasi gambar murni', () => {
  assert.match(halaman, /from '\.\.\/\.\.\/lib\/gambar\/operasi'/);
  assert.match(halaman, /hapusLatar/);
  assert.match(halaman, /tingkatkan/);
  assert.match(halaman, /mockup/);
  assert.match(halaman, /ringkasGambar/);
});

test('halaman alat gambar: menyebut batas hapus-latar secara jujur', () => {
  assert.match(halaman, /potong-dari-tepi/);
  assert.match(halaman, /tanpa layanan AI berbayar/);
});

test('halaman alat gambar: kontrol utama dan unduh PNG ada', () => {
  assert.match(halaman, /Hapus latar/);
  assert.match(halaman, /Tingkatkan/);
  assert.match(halaman, /Mockup otomatis/);
  assert.match(halaman, /Unduh PNG/);
  assert.match(halaman, /Reset/);
  assert.match(halaman, /type="file"/);
  assert.match(halaman, /image\/png,image\/jpeg/);
});

test('halaman alat gambar: terdaftar di rute, nav, dan meta', () => {
  assert.match(app, /AdminImageToolPage/);
  assert.match(app, /\/admin\/gambar/);
  assert.match(nav, /key: 'gambar'/);
  assert.match(nav, /href: '\/admin\/gambar'/);
  assert.match(meta, /'\/admin\/gambar'/);
  assert.match(meta, /noindex: true/);
});

test('halaman alat gambar: checkerboard terang hanya tampil setelah ada pratinjau agar kontras state kosong terjaga', () => {
  assert.match(halaman, /style=\{\s*pratinjau\s*\?/);
  assert.match(halaman, /bg-\[var\(--v2-bg-deep\)\]/);
});
