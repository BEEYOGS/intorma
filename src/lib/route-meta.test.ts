import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_DESCRIPTION, NOT_FOUND_META, getRouteMeta } from './route-meta';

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
