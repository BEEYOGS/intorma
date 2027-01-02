import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { DEFAULT_DESCRIPTION, NOT_FOUND_META, SITE_NAME, getRouteMeta } from './route-meta';

// Dipakai tes cakupan di bawah untuk membaca daftar rute langsung dari App.tsx.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('rute publik utama punya judul, deskripsi, dan boleh diindeks', () => {
  const home = getRouteMeta('/');
  assert.match(home.title, /in\.torma/);
  assert.equal(home.description, DEFAULT_DESCRIPTION);
  assert.equal(home.noindex, undefined);

  const ulasan = getRouteMeta('/ulasan');
  assert.match(ulasan.title, /Ulasan Klien/);
  assert.ok(ulasan.description.length > 40);
  assert.equal(ulasan.noindex, undefined);
});

test('path dinormalisasi dari query, hash, dan garis miring akhir', () => {
  assert.equal(getRouteMeta('/katalog/').title, getRouteMeta('/katalog').title);
  assert.equal(getRouteMeta('/faq?ref=footer').title, getRouteMeta('/faq').title);
  assert.equal(getRouteMeta('/kalkulator#form').title, getRouteMeta('/kalkulator').title);
  assert.equal(getRouteMeta('download').title, getRouteMeta('/download').title);
});

test('rute lacak dan nota dinamis memakai kode serta noindex', () => {
  const lacak = getRouteMeta('/lacak/int-011226001');
  assert.match(lacak.title, /INT-011226001/);
  assert.equal(lacak.noindex, true);

  const nota = getRouteMeta('/nota/INT-011226001');
  assert.match(nota.title, /Nota/);
  assert.equal(nota.noindex, true);

  const encoded = getRouteMeta('/lacak/INT%2D011226001');
  assert.match(encoded.title, /INT-011226001/);

  // `/lacak/` adalah formulir lacak publik, bukan halaman pesanan dinamis.
  const kosong = getRouteMeta('/lacak/');
  assert.equal(kosong.title, getRouteMeta('/lacak').title);
  assert.equal(kosong.noindex, undefined);
});

test('portal, favorit, dan seluruh konsol admin tidak diindeks', () => {
  for (const path of ['/portal', '/masuk', '/favorit', '/admin', '/admin/login', '/admin/pembayaran', '/admin/ulasan', '/admin/inventaris', '/admin/pengadaan']) {
    assert.equal(getRouteMeta(path).noindex, true, path);
  }
  assert.match(getRouteMeta('/admin/pembayaran').title, /Pembayaran/);
  assert.match(getRouteMeta('/admin/inventaris').title, /Inventaris/);
  assert.match(getRouteMeta('/admin/pengadaan').title, /Pengadaan/);
  assert.match(getRouteMeta('/admin/tidak-ada').title, /Admin/);
});

test('rute tak dikenal memakai metadata 404 dan noindex', () => {
  const meta = getRouteMeta('/tidak-ada');
  assert.equal(meta.title, NOT_FOUND_META.title);
  assert.equal(meta.noindex, true);
});

test('/pesan adalah halaman pesan pelanggan, bukan halaman tidak ditemukan', () => {
  // Ditemukan di browser: /pesan MERENDER ChatPage dengan benar, tetapi judul
  // tabnya "Halaman Tidak Ditemukan — in.torma". Penyebabnya entri '/pesan'
  // salah tempat di ADMIN_ROUTES, padahal lookup admin hanya berjalan untuk
  // '/admin*'. Tidak ada tes yang memeriksa rute ini sebelumnya.
  const meta = getRouteMeta('/pesan');
  assert.notEqual(meta.title, NOT_FOUND_META.title, '/pesan tidak boleh memakai judul 404');
  assert.match(meta.title, /Pesan/);
  assert.equal(meta.noindex, true, 'percakapan pelanggan tidak boleh diindeks');

  // RouteSwitch me-render ChatPage untuk DUA path; keduanya harus sama-sama
  // punya metadata sendiri, bukan jatuh ke 404.
  for (const path of ['/chat', '/chat/abc', '/pesan']) {
    assert.notEqual(getRouteMeta(path).title, NOT_FOUND_META.title, path);
  }

  // Konsol admin tetap memakai judulnya sendiri dan tidak tertukar.
  assert.match(getRouteMeta('/admin/pesan').title, /Pesan Pelanggan/);
});

test('setiap rute yang benar-benar dirender App.tsx punya metadata sendiri', () => {
  // Ini penjaga kelas bug, bukan satu bug: rute bisa ditambahkan ke App.tsx
  // tanpa pernah didaftarkan di route-meta, dan tab browser-nya jatuh ke
  // metadata generik atau 404. Daftar rute dibaca LANGSUNG dari App.tsx
  // supaya tidak bisa lupa diperbarui.
  const appSource = fs.readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8');
  const prodSource = appSource.replace(/if\s*\(\s*import\.meta\.env\.DEV\s*\)\s*\{[^}]*\}/g, '');
  const rendered = [...prodSource.matchAll(/path === '([^']+)'/g)]
    .map((match) => match[1])
    .filter((value) => value.startsWith('/'));

  assert.ok(rendered.length > 20, 'App.tsx harus memuat banyak rute');

  for (const route of new Set(rendered)) {
    const meta = getRouteMeta(route);
    assert.notEqual(meta.title, NOT_FOUND_META.title, `${route} tidak boleh memakai judul 404`);
    // Rute admin wajib menyebut dirinya, bukan sekadar "Admin — in.torma".
    if (route.startsWith('/admin/')) {
      assert.notEqual(
        meta.title,
        `Admin — ${SITE_NAME}`,
        `${route} harus punya judul sendiri, bukan fallback admin`,
      );
      assert.equal(meta.noindex, true, `${route} harus noindex`);
    }
  }

  // Enam rute admin yang dirender tetapi dulu hanya memakai fallback.
  for (const route of [
    '/admin/pesanan',
    '/admin/pemilik',
    '/admin/studio',
    '/admin/lapangan',
    '/admin/kalender',
    '/admin/vendor',
  ]) {
    assert.ok(rendered.includes(route), `${route} harus masih dirender App.tsx`);
    const meta = getRouteMeta(route);
    assert.notEqual(meta.title, `Admin — ${SITE_NAME}`, `${route} butuh judul sendiri`);
    assert.ok(meta.description.length > 20, `${route} butuh deskripsi yang berarti`);
  }
});

test('index.html memuat metadata OG, Twitter image, dan canonical URL', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const needle of [
    'property="og:site_name"',
    'property="og:locale"',
    'property="og:url"',
    'property="og:image" content="https://in-torma.vercel.app/pwa-512x512.png"',
    'name="twitter:image" content="https://in-torma.vercel.app/pwa-512x512.png"',
    'rel="canonical" href="https://in-torma.vercel.app/"',
  ]) {
    assert.ok(html.includes(needle), `index.html wajib memuat ${needle}`);
  }
});
