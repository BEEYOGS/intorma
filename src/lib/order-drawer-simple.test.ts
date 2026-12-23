/**
 * Penjaga panel "Kelola" pesanan yang disederhanakan.
 *
 * Panel ini dulu satu tumpukan panjang: brief, verifikasi Drive, proof,
 * checklist, SPK, QC, serah terima, percakapan, baru form edit - sehingga
 * pengguna harus menggulir jauh dan bertemu banyak istilah teknis sekaligus.
 * Sekarang: ringkasan + aksi utama menempel di atas, form hanya berisi hal
 * yang sering diubah, detail teknis ada di balik satu lipatan, dan alat
 * operasional masuk bagian yang bisa dilipat dengan judul sehari-hari.
 *
 * Dibaca dari sumber (konvensi repo), perilaku render dicatat di dokumen
 * progres.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = process.cwd();
const baca = (rel: string) =>
  readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');

const page = baca('src/pages/admin/AdminOrdersPage.tsx');

function potongan(teks: string, mulai: string, selesai: string): string {
  const a = teks.indexOf(mulai);
  assert.ok(a >= 0, `penanda awal tidak ditemukan: ${mulai}`);
  const b = teks.indexOf(selesai, a);
  assert.ok(b > a, `penanda akhir tidak ditemukan setelah ${mulai}: ${selesai}`);
  return teks.slice(a, b);
}

const drawer = potongan(page, '{/* Slide-over Order Editor Drawer */}', '<ConfirmationDialog');

test('ringkasan pesanan dan tombol simpan menempel di atas panel', () => {
  assert.match(drawer, /sticky top-0/);
  assert.match(drawer, /id="drawer-order-title"/);
  assert.match(drawer, /<StatusBadge status=\{activeOrder\.status\} compact \/>/);
  assert.match(drawer, /activeOrder\.price != null \? rupiah\(activeOrder\.price\) : 'Harga belum diisi'/);
  assert.match(drawer, /activeOrder\.paid \? 'Sudah dibayar' : 'Belum dibayar'/);
  assert.match(drawer, /Masuk \{tanggal\(activeOrder\.created_at\)\}/);
  /* Simpan bisa ditekan tanpa menggulir ke bawah: tombol header menunjuk form. */
  assert.match(drawer, /type="submit" form="order-edit-form"/);
  assert.match(drawer, /<span>Chat WA<\/span>/);
  assert.match(drawer, /<span>Nota<\/span>/);
});

test('form utama hanya memuat hal yang sering diubah; detail teknis dilipat tertutup', () => {
  assert.match(drawer, /<form id="order-edit-form" onSubmit=\{handleSaveOrder\}/);

  const mulai = drawer.indexOf('<details');
  const akhir = drawer.indexOf('</details>', mulai);
  assert.ok(mulai > 0 && akhir > mulai, 'lipatan detail lainnya harus ada');
  const detail = drawer.slice(mulai, akhir);
  const terlihat = drawer.slice(0, mulai);

  assert.doesNotMatch(drawer, /<details[^>]*\sopen\b/, 'lipatan detail harus tertutup secara default');
  assert.match(detail, /Detail lainnya \(opsional\)/);

  /* Sering dipakai: langsung terlihat. */
  for (const id of ['edit-status', 'edit-price', 'edit-deadline']) {
    assert.ok(terlihat.includes(`id="${id}"`), `field '${id}' harus terlihat tanpa membuka lipatan`);
  }
  assert.ok(terlihat.includes('Pembayaran sudah lunas?'));

  /* Jarang dipakai / teknis: di dalam lipatan. */
  for (const id of [
    'edit-order-type',
    'edit-file-status',
    'edit-priority',
    'edit-spec-summary',
    'edit-note',
  ]) {
    assert.ok(detail.includes(`id="${id}"`), `field '${id}' harus berada di lipatan detail`);
    assert.ok(!terlihat.includes(`id="${id}"`), `field '${id}' tidak boleh tampil sejak awal`);
  }
});

test('label memakai bahasa sehari-hari, bukan istilah teknis lama', () => {
  for (const label of [
    'Status pesanan',
    'Harga pesanan (Rp)',
    'Tenggat pengerjaan',
    'Pembayaran sudah lunas?',
    'Detail lainnya (opsional)',
    'Prioritas pengerjaan',
    'Spesifikasi produksi (internal)',
    'Catatan untuk pelanggan',
  ]) {
    assert.ok(drawer.includes(label), `label '${label}' hilang`);
  }
  for (const lama of [
    'Status Produksi',
    'Harga Final (Rp)',
    'Tenggat Produksi',
    'Status Pembayaran Lunas',
    'Ringkasan Spesifikasi / SPK (internal)',
    'Catatan Studio (terlihat di halaman lacak)',
  ]) {
    assert.ok(!drawer.includes(lama), `label teknis lama '${lama}' masih tampil`);
  }
});

test('alat operasional dilipat dengan judul sederhana, petunjuk singkat, dan urutan tetap', () => {
  const bagian: Array<[string, string]> = [
    ['Percakapan pelanggan', 'Balas pertanyaan, revisi, atau kirim file.'],
    ['Desain & persetujuan', 'File Drive, proof desain, dan SPK.'],
    ['Produksi', 'Checklist tahap pengerjaan yang ikut tampil ke pelanggan.'],
    ['Cek kualitas (QC)', 'Hasil cek akhir, rework, dan waste.'],
    ['Serah terima', 'Catat item yang sudah diambil pelanggan.'],
    ['Riwayat & tindakan lain', 'Log terakhir, salin spesifikasi, buat serupa, atau hapus.'],
  ];
  let sebelumnya = -1;
  for (const [judul, petunjuk] of bagian) {
    const idx = drawer.indexOf(`title="${judul}"`);
    assert.ok(idx >= 0, `bagian '${judul}' hilang`);
    assert.ok(idx > sebelumnya, `bagian '${judul}' tidak berada pada urutan yang diharapkan`);
    sebelumnya = idx;
    assert.ok(
      drawer.slice(idx, idx + 320).includes(`hint="${petunjuk}"`),
      `petunjuk untuk '${judul}' hilang atau berubah`,
    );
  }

  /* Aksi sekunder/berbahaya berkumpul di Riwayat, bukan tersebar. */
  const riwayat = drawer.slice(drawer.indexOf('title="Riwayat & tindakan lain"'));
  for (const aksi of ['Salin Spesifikasi', 'Buat Serupa', 'Tandai Diberitahu', '<span>Hapus</span>']) {
    assert.ok(riwayat.includes(aksi), `aksi '${aksi}' harus berada di bagian riwayat`);
  }
});

test('bagian tertutup menyembunyikan tampilan, bukan melepas isinya', () => {
  const komponen = baca('src/components/ui/CollapsibleSection.tsx');
  assert.match(komponen, /defaultOpen = false/);
  assert.match(komponen, /useState\(defaultOpen\)/);
  assert.match(komponen, /aria-expanded=\{open\}/);
  assert.match(komponen, /aria-controls=\{panelId\}/);
  assert.match(komponen, /hidden=\{!open\}/);
  assert.match(
    komponen,
    /hidden=\{!open\}[\s\S]{0,160}\{children\}/,
    'isi harus tetap dirender saat tertutup (hanya disembunyikan)',
  );
  assert.match(komponen, /open \? 'rotate-180' : ''/);
});
