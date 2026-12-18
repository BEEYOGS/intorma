/**
 * Tes konversi "berkas apa pun" menjadi tabel.
 *
 * Yang diuji adalah keputusan format, bukan hanya hasil bahagia: berkas yang
 * mirip dua format sekaligus (HTML berisi koma, Markdown berisi pipa) harus
 * masuk ke pembaca yang benar, dan format yang tidak bisa dibaca tanpa OCR
 * harus DITOLAK dengan pesan, bukan menghasilkan tabel kosong.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAKS_BARIS,
  dariHtml,
  dariMarkdown,
  deteksiPemisah,
  lepasEntitasHtml,
  namaUnduhan,
  pesanTidakDidukung,
  sheetKeTabel,
  teksKeTabel,
  uraiBaris,
} from './ke-tabel';

test('CSV koma dengan header: header dipisah dari data', () => {
  const hasil = teksKeTabel('nama,ukuran,qty\nBudi,10x10,2\nSari,5x5,3\n');
  assert.equal(hasil.ok, true);
  if (!hasil.ok) return;
  assert.deepEqual(hasil.tabel.header, ['nama', 'ukuran', 'qty']);
  assert.equal(hasil.tabel.baris.length, 2);
  assert.deepEqual(hasil.tabel.baris[1], ['Sari', '5x5', '3']);
  // "5x5" adalah teks (bukan angka murni) sehingga header tetap terdeteksi.
  assert.equal(hasil.tabel.jenis, 'csv');
});

test('CSV titik koma (Excel Indonesia) terdeteksi, bukan dianggap satu kolom', () => {
  const hasil = teksKeTabel('Nama;Harga;Satuan\nKaos;75000;pcs\nMug;45000;pcs');
  assert.equal(hasil.ok, true);
  if (!hasil.ok) return;
  assert.deepEqual(hasil.tabel.header, ['Nama', 'Harga', 'Satuan']);
  assert.deepEqual(hasil.tabel.baris[0], ['Kaos', '75000', 'pcs']);
});

test('TSV dari tempelan Excel (tab) terurai', () => {
  const hasil = teksKeTabel('a\tb\tc\n1\t2\t3\n');
  assert.equal(hasil.ok, true);
  if (!hasil.ok) return;
  assert.equal(hasil.tabel.jenis, 'tsv');
  assert.deepEqual(hasil.tabel.baris[0], ['1', '2', '3']);
});

test('kutip ganda: sel berisi pemisah dan baris baru tetap satu sel', () => {
  assert.deepEqual(uraiBaris('"a,b","c""d",e', ','), ['a,b', 'c"d', 'e']);
  const hasil = teksKeTabel('nama,alamat\nBudi,"Jl. Mawar 1, Bandung"');
  assert.equal(hasil.ok, true);
  if (!hasil.ok) return;
  assert.deepEqual(hasil.tabel.baris[0], ['Budi', 'Jl. Mawar 1, Bandung']);
});

test('baris tanpa header: semua baris dianggap data', () => {
  const hasil = teksKeTabel('Budi,10\nSari,20\nBayu,30');
  assert.equal(hasil.ok, true);
  if (!hasil.ok) return;
  assert.deepEqual(hasil.tabel.header, [], 'tidak ada header');
  assert.equal(hasil.tabel.baris.length, 3);
});

test('JSON larik objek: seluruh kunci jadi kolom, termasuk yang hanya muncul sesekali', () => {
  const hasil = teksKeTabel(
    JSON.stringify([
      { nama: 'Budi', qty: 2 },
      { nama: 'Sari', diskon: '10%' },
    ]),
  );
  assert.equal(hasil.ok, true);
  if (!hasil.ok) return;
  assert.deepEqual(hasil.tabel.header, ['nama', 'qty', 'diskon']);
  assert.deepEqual(hasil.tabel.baris[1], ['Sari', '', '10%']);
});

test('JSON objek tunggal diubah jadi tabel kunci/nilai, dengan catatan', () => {
  const hasil = teksKeTabel(JSON.stringify({ nama: 'Studio', kota: 'Bandung' }));
  assert.equal(hasil.ok, true);
  if (!hasil.ok) return;
  assert.deepEqual(hasil.tabel.header, ['kunci', 'nilai']);
  assert.deepEqual(hasil.tabel.baris, [
    ['nama', 'Studio'],
    ['kota', 'Bandung'],
  ]);
  assert.ok(hasil.tabel.catatan.length > 0);
});

test('JSON larik bersarang (mis. respons API) dijadikan teks sel', () => {
  const hasil = teksKeTabel(JSON.stringify({ data: [{ id: 1, tag: ['a', 'b'] }] }));
  assert.equal(hasil.ok, true);
  if (!hasil.ok) return;
  assert.deepEqual(hasil.tabel.header, ['id', 'tag']);
  assert.deepEqual(hasil.tabel.baris[0], ['1', '["a","b"]']);
});

test('HTML: tabel pertama diambil, entitas dilepas, tag dibuang', () => {
  const html = `<html><body><h1>Laporan</h1>
    <table><tr><th>Nama</th><th>Nilai</th></tr>
    <tr><td>Budi &amp; Sari</td><td>10</td></tr>
    <tr><td><b>Bayu</b></td><td>20</td></tr></table>
    <table><tr><td>tabel kedua</td></tr></table></body></html>`;
  const hasil = teksKeTabel(html);
  assert.equal(hasil.ok, true);
  if (!hasil.ok) return;
  assert.equal(hasil.tabel.jenis, 'html');
  assert.deepEqual(hasil.tabel.header, ['Nama', 'Nilai']);
  assert.deepEqual(hasil.tabel.baris, [
    ['Budi & Sari', '10'],
    ['Bayu', '20'],
  ]);
  assert.equal(lepasEntitasHtml('&lt;x&gt; &#65; &#x42; &nbsp;'), '<x> A B  ');
});

test('HTML dengan koma di dalam sel tidak jatuh ke pembaca CSV', () => {
  const hasil = teksKeTabel('<table><tr><td>a</td><td>b</td></tr><tr><td>1,5</td><td>2</td></tr></table>');
  assert.equal(hasil.ok, true);
  if (!hasil.ok) return;
  assert.equal(hasil.tabel.jenis, 'html');
});

test('Markdown: tabel pipa dibaca, pemisah dibuang', () => {
  const md = 'Penjelasan\n\n| Nama | Qty |\n| --- | ---: |\n| Budi | 2 |\n| Sari | 3 |\n\nSelesai';
  const hasil = teksKeTabel(md);
  assert.equal(hasil.ok, true);
  if (!hasil.ok) return;
  assert.equal(hasil.tabel.jenis, 'markdown');
  assert.deepEqual(hasil.tabel.header, ['Nama', 'Qty']);
  assert.deepEqual(hasil.tabel.baris, [
    ['Budi', '2'],
    ['Sari', '3'],
  ]);
  assert.equal(dariMarkdown('tanpa tabel').ok, false);
});

test('format yang butuh OCR ditolak dengan pesan, bukan tabel kosong', () => {
  assert.match(pesanTidakDidukung('nota.pdf') ?? '', /OCR/);
  assert.match(pesanTidakDidukung('foto.JPG') ?? '', /OCR/);
  assert.equal(pesanTidakDidukung('data.csv'), null);
});

test('berkas kosong / hanya judul dilaporkan gagal', () => {
  assert.equal(teksKeTabel('   ').ok, false);
  const hanyaHeader = teksKeTabel('nama,ukuran\n');
  assert.equal(hanyaHeader.ok, false);
  if (!hanyaHeader.ok) assert.match(hanyaHeader.error, /judul/);
});

test('baris sangat banyak dipotong di batas dan dilaporkan', () => {
  const baris = ['a,b'];
  for (let i = 0; i < MAKS_BARIS + 20; i++) baris.push(`${i},x`);
  const hasil = teksKeTabel(baris.join('\n'));
  assert.equal(hasil.ok, true);
  if (!hasil.ok) return;
  assert.equal(hasil.tabel.baris.length, MAKS_BARIS);
  assert.ok(hasil.tabel.catatan.some((c) => c.includes('dilewati')));
});

test('baris pendek dipadding agar tabel persegi', () => {
  const hasil = teksKeTabel('a,b,c\n1\n2,3');
  assert.equal(hasil.ok, true);
  if (!hasil.ok) return;
  assert.deepEqual(hasil.tabel.baris[0], ['1', '', '']);
  assert.deepEqual(hasil.tabel.baris[1], ['2', '3', '']);
});

test('spreadsheet yang sudah diurai: header terpisah, kosong dibuang', () => {
  const hasil = sheetKeTabel([
    ['Nama', 'Qty'],
    ['Budi', 2],
    [],
    [null, 'Sari'],
  ]);
  assert.equal(hasil.ok, true);
  if (!hasil.ok) return;
  assert.deepEqual(hasil.tabel.header, ['Nama', 'Qty']);
  assert.deepEqual(hasil.tabel.baris, [
    ['Budi', '2'],
    ['', 'Sari'],
  ]);
  assert.equal(hasil.tabel.jenis, 'xlsx');
});

test('deteksiPemisah tidak tertipu satu sel berisi koma', () => {
  // Titik koma konsisten 3 kolom; satu sel memuat koma pada baris kedua.
  assert.equal(deteksiPemisah('a;b;c\n1;"x,y";3'), ';');
  assert.equal(deteksiPemisah('satu\tdua'), '\t');
  assert.equal(deteksiPemisah('tanpa pemisah'), ',', 'satu kolom jatuh ke koma');
});

test('nama unduhan aman dan memakai ekstensi yang diminta', () => {
  assert.equal(namaUnduhan('Data Pelanggan.xlsx', 'csv'), 'data-pelanggan.csv');
  assert.equal(namaUnduhan('laporan/2026.pdf', 'xlsx'), 'laporan2026.xlsx');
  assert.equal(namaUnduhan('', 'xlsx'), 'data.xlsx');
  assert.equal(namaUnduhan('  ', 'csv'), 'data.csv');
});
