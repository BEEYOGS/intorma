/**
 * Tes impor nama dari XLSX/CSV.
 *
 * Semua data di sini SINTETIS. Data undangan asli pemilik (452 nama) tidak
 * boleh masuk repo; `nama-data.test.ts` menjelaskan alasan dan caranya
 * memakai bentuk data nyata tanpa menyalin isinya.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  rapikanSel,
  sepertiHeader,
  pilihKolom,
  bacaTabel,
  bacaCsv,
  uraiBarisCsv,
} from './impor-nama';

test('rapikanSel menormalkan spasi aneh dari Excel dan WhatsApp', () => {
  assert.equal(rapikanSel('  Bp.  Budi   Santoso '), 'Bp. Budi Santoso');
  /* Non-breaking space (U+00A0) sering masuk dari copy-paste Word. */
  assert.equal(rapikanSel('Bp.\u00A0Budi'), 'Bp. Budi');
  assert.equal(rapikanSel('Bp.\tBudi\r\nSantoso'), 'Bp. Budi Santoso');
  assert.equal(rapikanSel(null), '');
  assert.equal(rapikanSel(undefined), '');
  assert.equal(rapikanSel(123), '123');
  /* Thin space (U+202F) juga muncul pada hasil salin dari aplikasi tertentu. */
  assert.equal(rapikanSel('Ibu.\u202FTini'), 'Ibu. Tini');
});

test('sepertiHeader mengenali judul kolom lazim, bukan nama orang', () => {
  assert.ok(sepertiHeader('Nama'));
  assert.ok(sepertiHeader('NAMA'));
  assert.ok(sepertiHeader('nama '));
  assert.ok(sepertiHeader('Name'));
  assert.ok(sepertiHeader('Nama Tamu'));
  assert.ok(sepertiHeader('Kepada'));
  assert.ok(sepertiHeader('Nama:'));
  assert.ok(!sepertiHeader('Bp. Budi Santoso'));
  assert.ok(!sepertiHeader('Ibu Tini'));
  /* "Nama" sebagai nama orang tidak lazim, tapi jangan menganggap "Namaku" header. */
  assert.ok(!sepertiHeader('Namaku'));
});

test('kolom nama dipilih dari header bila ada', () => {
  const tabel = [
    ['No', 'Nama', 'Alamat'],
    ['1', 'Bp. Budi', 'Jl. Mawar'],
    ['2', 'Ibu Tini', 'Jl. Melati'],
  ];
  const r = bacaTabel(tabel);
  assert.equal(r.kolom.indeks, 1, 'kolom "Nama" (indeks 1)');
  assert.equal(r.adaHeader, true);
  assert.equal(r.kolom.judul, 'Nama');
  assert.deepEqual(r.nama.map((n) => n.asli), ['Bp. Budi', 'Ibu Tini']);
});

test('tanpa header, kolom teks terpilih dan kolom angka diabaikan', () => {
  /*
   * Bentuk khas berkas undangan tanpa header: nomor urut di kolom pertama,
   * nama di kolom kedua. Kolom nomor HARUS tidak terpilih.
   */
  const tabel = [
    ['1', 'Bp. Budi Santoso'],
    ['2', 'Ibu Tini'],
    ['3', 'Bp. Anton'],
  ];
  const r = bacaTabel(tabel);
  assert.equal(r.kolom.indeks, 1, 'kolom nama (indeks 1), bukan kolom nomor');
  assert.equal(r.adaHeader, false);
  assert.equal(r.nama.length, 3);
  assert.equal(r.nama[0].asli, 'Bp. Budi Santoso');
});

test('header TIDAK ikut tercetak sebagai stiker', () => {
  /* Cacat klasik: "Nama" tercetak sebagai nama tamu. */
  const tabel = [
    ['Nama'],
    ['Bp. Budi'],
    ['Ibu Tini'],
  ];
  const r = bacaTabel(tabel);
  assert.equal(r.nama.length, 2, 'header tidak boleh menjadi stiker');
  assert.ok(!r.nama.some((n) => n.asli.toLowerCase() === 'nama'));
});

test('baris kosong dilewati, bukan jadi stiker kosong', () => {
  const tabel = [
    ['Nama'],
    ['Bp. Budi'],
    ['', ''],
    ['   '],
    ['Ibu Tini'],
  ];
  const r = bacaTabel(tabel);
  /*
   * Baris yang seluruh selnya kosong dibuang SEBELUM pemilihan kolom, jadi
   * tidak masuk `dilewati` (tidak ada yang perlu dilaporkan ke pengguna).
   * Yang penting: tidak ada stiker kosong di hasil.
   */
  assert.equal(r.nama.length, 2);
  assert.ok(r.nama.every((n) => n.asli.trim() !== ''), 'tidak boleh ada nama kosong');
  assert.deepEqual(r.nama.map((n) => n.asli), ['Bp. Budi', 'Ibu Tini']);
});

test('nomor HP dan tanggal tidak dianggap nama', () => {
  const tabel = [
    ['Nama', 'Kontak'],
    ['Bp. Budi', '081234567890'],
    ['+6281234567890'],
  ];
  const r = bacaTabel(tabel);
  assert.deepEqual(r.nama.map((n) => n.asli), ['Bp. Budi']);
  const alasan = r.dilewati.map((d) => d.alasan);
  assert.ok(alasan.some((a) => a.includes('nomor')), `alasan: ${alasan.join(', ')}`);
});

test('duplikat hanya dibuang bila diminta', () => {
  const tabel = [['Nama'], ['Bp. Budi'], ['bp. budi'], ['Ibu Tini']];
  assert.equal(bacaTabel(tabel).nama.length, 3, 'tanpa opsi, duplikat dipertahankan');
  const unik = bacaTabel(tabel, { buangDuplikat: true });
  assert.equal(unik.nama.length, 2);
  assert.equal(unik.nama[0].asli, 'Bp. Budi', 'yang pertama dipertahankan');
  assert.ok(unik.dilewati.some((d) => d.alasan === 'duplikat'));
});

test('nama 1 karakter dilewati karena hampir selalu sisa penomoran', () => {
  const r = bacaTabel([['Nama'], ['A'], ['Bp. Budi']]);
  assert.equal(r.nama.length, 1);
  assert.equal(r.nama[0].asli, 'Bp. Budi');
});

test('CSV memakai pemisah titik koma (Excel Indonesia) atau koma', () => {
  const koma = bacaCsv('Nama,Alamat\nBp. Budi,Jl. Mawar\nIbu Tini,Jl. Melati');
  assert.deepEqual(koma[0], ['Nama', 'Alamat']);
  assert.deepEqual(koma[1], ['Bp. Budi', 'Jl. Mawar']);

  const titikKoma = bacaCsv('Nama;Alamat\n"Bp. Budi, S.T.";Jl. Mawar');
  assert.deepEqual(titikKoma[1], ['Bp. Budi, S.T.', 'Jl. Mawar'], 'koma di dalam tanda kutip bukan pemisah');
});

test('CSV dengan tanda kutip ganda diurai benar (RFC 4180)', () => {
  assert.deepEqual(uraiBarisCsv('"Bp. ""Budi"" Santoso";Jakarta', ';'), ['Bp. "Budi" Santoso', 'Jakarta']);
  assert.deepEqual(uraiBarisCsv('a,b,c', ','), ['a', 'b', 'c']);
  assert.deepEqual(uraiBarisCsv('a,"b,c"', ','), ['a', 'b,c']);
});

test('CSV dengan BOM UTF-8 tidak merusak kolom pertama', () => {
  /* Excel menyimpan CSV dengan BOM; tanpa dibuang, judul jadi "\uFEFFNama". */
  const t = bacaCsv('\uFEFFNama\nBp. Budi');
  assert.equal(t[0][0], 'Nama');
  const r = bacaTabel(t);
  assert.equal(r.adaHeader, true, 'header harus tetap dikenali');
  assert.equal(r.nama.length, 1);
});

test('pilihKolom mengabaikan surel dan tanggal saat mencari kolom nama', () => {
  const tanpaHeader = [
    ['budi@contoh.id', 'Bp. Budi'],
    ['tini@contoh.id', 'Ibu Tini'],
    ['anton@contoh.id', 'Bp. Anton'],
  ];
  const r = pilihKolom(tanpaHeader);
  assert.equal(r.indeks, 1);
});
