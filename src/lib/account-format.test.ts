/**
 * Penjaga: nomor rekening tujuan transfer tidak boleh tampil salah.
 *
 * Cacat yang terukur sebelum fungsi ini ada (`formatAccountGroups` lama):
 *
 *   '8830-0123-45'  ->  '8830 -012 3-45'
 *
 * Penyebabnya: hanya spasi yang dibersihkan, sedangkan kode perusahaan ditulis
 * pakai tanda hubung. Karena ini satu-satunya nomor di aplikasi yang
 * kesalahannya membuat uang masuk ke rekening orang lain, setiap cara
 * penulisan wajib menghasilkan digit yang SAMA.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { accountDigits, formatAccountGroups, normalizeAccountNumber } from './account-format';

/** Semua cara pelanggan/admin menulis SATU nomor rekening. */
const BENTUK = [
  '8830012345',
  '8830 0123 45',
  '8830-0123-45',
  '8830.0123.45',
  '  8830 0123 45  ',
  '8830\t012345',
  '8830012345\n',
  '8830 -- 0123 45',
];

test('semua cara penulisan menampilkan nomor yang sama', () => {
  const hasil = BENTUK.map((b) => formatAccountGroups(b));
  const unik = [...new Set(hasil)];

  assert.equal(
    unik.length,
    1,
    'satu nomor rekening harus tampil seragam:\n' +
      BENTUK.map((b, i) => `  ${JSON.stringify(b).padEnd(22)} -> ${JSON.stringify(hasil[i])}`).join('\n'),
  );
  assert.equal(unik[0], '8830 0123 45');
});

test('digit yang tampil SAMA dengan digit yang disalin', () => {
  /*
   * Ini inti masalahnya: pelanggan membaca angka di layar lalu mengetiknya.
   * Bila jumlah digit tiap kelompok bergeser, angka yang dibaca bisa berbeda
   * dari nomor rekening asli.
   */
  for (const bentuk of BENTUK) {
    const tampil = accountDigits(formatAccountGroups(bentuk));
    const asli = accountDigits(bentuk);
    assert.equal(tampil, asli, `digit tampilan harus sama dengan aslinya untuk ${JSON.stringify(bentuk)}`);
    assert.equal(normalizeAccountNumber(bentuk), asli);
  }
});

test('rekening BCA 10 digit dikelompokkan 4-4-2', () => {
  /*
   * Catatan jujur: awalnya ada cabang `length === 10` khusus untuk ini. Uji
   * mutasi M45 menghapus cabang itu dan tes TETAP lulus — karena
   * pengelompokan per-4 memang sudah menghasilkan 4-4-2 untuk 10 digit.
   * Diuji pada 66 nomor 10 digit: 0 perbedaan. Cabang itu kode mati dan
   * dihapus; tes ini menjaga HASILNYA, bukan keberadaan cabangnya.
   */
  assert.equal(formatAccountGroups('8171700213'), '8171 7002 13');
  assert.equal(formatAccountGroups('8171-7002-13'), '8171 7002 13');
  // Kelompok terakhir 2 digit, bukan menggantung.
  assert.equal(formatAccountGroups('8171700213').split(' ').map((g) => g.length).join('-'), '4-4-2');
});

test('panjang lain dikelompokkan per 4 tanpa pemisah menggantung', () => {
  assert.equal(formatAccountGroups('8830012345678'), '8830 0123 4567 8');
  assert.equal(formatAccountGroups('123456789012345'), '1234 5678 9012 345');
  assert.equal(formatAccountGroups('12345'), '1234 5');
  assert.ok(!formatAccountGroups('12345').endsWith(' '), 'tidak boleh ada spasi di ujung');
});

test('masukan kosong menjadi string kosong, bukan pemisah menggantung', () => {
  for (const kosong of ['', '   ', '---', '. .', '\n']) {
    assert.equal(formatAccountGroups(kosong), '', `untuk ${JSON.stringify(kosong)}`);
  }
  assert.equal(formatAccountGroups(null as unknown as string), '');
  assert.equal(formatAccountGroups(undefined as unknown as string), '');
});

test('nomor dengan huruf tidak diformat agar tidak salah', () => {
  /*
   * Virtual account / kode perusahaan bisa berisi huruf. Lebih baik ditampilkan
   * apa adanya daripada dikelompokkan dengan aturan yang tidak berlaku.
   */
  assert.equal(formatAccountGroups('BCA8830'), 'BCA8830');
  assert.equal(formatAccountGroups('VA-8830'), 'VA-8830');
});

test('format lama TIDAK lagi dipakai (anti-regresi)', () => {
  /*
   * Pola lama: `digits.replace(/(.{4})/g, '$1 ')` pada string yang masih
   * bertanda hubung. Hasil `8830 -012 3-45` di bawah tidak boleh muncul lagi.
   */
  assert.notEqual(formatAccountGroups('8830-0123-45'), '8830 -012 3-45');
});
