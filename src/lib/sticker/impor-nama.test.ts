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
  parseTabelBuffer,
  parseWorkbookBuffer,
  extractItemsForColumn,
  saringNamaKembar,
} from './impor-nama';
import type { StickerItem } from './tipe';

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

// ---------------------------------------------------------------------------
// Impor multi-kolom (port `utils/excelParser.ts` repo stiker-nama-generator)
// ---------------------------------------------------------------------------

test('parseTabelBuffer: pilih kolom Nama, hitung contoh per kolom, dan rapikan sel', () => {
  const parsed = parseTabelBuffer(
    [
      ['No', 'Nama', 'Alamat'],
      ['1', 'Nadia Contoh Satu', 'Jl. Mawar'],
      ['2', '', ''],
      ['3', '  Rian   Contoh Dua ', 'Jl. Melati'],
      ['4', 'Salsa Contoh Tiga', 'Jl. Anggrek'],
    ],
    'undangan-sintetis.csv',
    'Lembar CSV',
  );
  assert.equal(parsed.fileName, 'undangan-sintetis.csv');
  assert.equal(parsed.sheetName, 'Lembar CSV');
  assert.deepEqual(parsed.columns, [
    { index: 0, header: 'No', sampleCount: 4 },
    { index: 1, header: 'Nama', sampleCount: 3 },
    { index: 2, header: 'Alamat', sampleCount: 3 },
  ]);
  assert.equal(parsed.selectedColumnIndex, 1, 'kolom "Nama" dipilih, bukan nomor urut');
  assert.equal(parsed.rawRows.length, 5);
  assert.deepEqual(
    parsed.items.map((i) => i.editedText),
    ['Nadia Contoh Satu', 'Rian Contoh Dua', 'Salsa Contoh Tiga'],
  );
  assert.deepEqual(
    parsed.items.map((i) => i.originalIndex),
    [0, 1, 2],
  );
  assert.deepEqual(
    parsed.items.map((i) => i.id),
    ['sticker-1-0', 'sticker-3-1', 'sticker-4-2'],
    'id memakai indeks baris asli (baris kosong indeks 2 dilewati) + urutan item',
  );
  assert.ok(parsed.items.every((i) => i.rawText === i.editedText));
});

test('parseTabelBuffer dari CSV: header tunggal tidak ikut menjadi stiker', () => {
  const parsed = parseTabelBuffer(
    bacaCsv('Nama;Alamat\nNadia Contoh Satu;Jl. Mawar\nRian Contoh Dua;Jl. Melati'),
    'daftar.csv',
    'CSV',
  );
  assert.equal(parsed.sheetName, 'CSV');
  assert.equal(parsed.selectedColumnIndex, 0);
  assert.deepEqual(
    parsed.items.map((i) => i.editedText),
    ['Nadia Contoh Satu', 'Rian Contoh Dua'],
  );
  assert.ok(parsed.items.every((i) => i.editedText !== 'Nama'));
});

test('parseTabelBuffer menolak tabel kosong atau tanpa kolom teks', () => {
  assert.throws(() => parseTabelBuffer([], 'kosong.csv'), /Sheet pertama kosong\./);
  assert.throws(
    () => parseTabelBuffer([[''], ['   ']], 'tanpa-kolom.csv'),
    /Tidak ada kolom teks yang ditemukan di sheet pertama\./,
  );
});

test('extractItemsForColumn mengambil ulang nama dari kolom lain tanpa header', () => {
  const parsed = parseTabelBuffer(
    [
      ['No', 'Nama', 'Alamat'],
      ['1', 'Nadia Contoh Satu', 'Jl. Mawar'],
      ['2', 'Rian Contoh Dua', 'Jl. Melati'],
      ['3', 'Salsa Contoh Tiga', 'Jl. Anggrek'],
    ],
    'multi.csv',
  );

  const alamat = extractItemsForColumn(parsed, 2);
  assert.deepEqual(
    alamat.map((i) => i.editedText),
    ['Jl. Mawar', 'Jl. Melati', 'Jl. Anggrek'],
  );
  assert.ok(alamat.every((i) => i.editedText !== 'Alamat'), 'header kolom tujuan tidak ikut');
  assert.deepEqual(
    alamat.map((i) => i.originalIndex),
    [0, 1, 2],
  );

  const nomor = extractItemsForColumn(parsed, 0);
  assert.deepEqual(
    nomor.map((i) => i.editedText),
    ['1', '2', '3'],
    'header "No" dikenali sebagai baris judul',
  );

  /* Tabel tanpa header yang dikenali: baris pertama adalah data. */
  const tanpaHeader = parseTabelBuffer(
    [
      ['1', 'Nadia Contoh Satu'],
      ['2', 'Rian Contoh Dua'],
    ],
    'polos.csv',
  );
  const kolomKedua = extractItemsForColumn(tanpaHeader, 1);
  assert.deepEqual(
    kolomKedua.map((i) => i.editedText),
    ['Nadia Contoh Satu', 'Rian Contoh Dua'],
  );
});

test('saringNamaKembar: pertahankan kemunculan pertama, abaikan huruf besar/spasi, nomori ulang', () => {
  const items: StickerItem[] = [
    { id: 'a', rawText: 'Nadia Contoh', editedText: 'Nadia Contoh', originalIndex: 0 },
    { id: 'b', rawText: 'Rian Contoh', editedText: 'Rian Contoh', originalIndex: 1 },
    { id: 'c', rawText: 'nadia contoh', editedText: '  NADIA   CONTOH ', originalIndex: 2 },
    { id: 'd', rawText: 'Nadia Contoh', editedText: 'Nadia Contoh', originalIndex: 3 },
    { id: 'e', rawText: '  ', editedText: '   ', originalIndex: 4 },
    { id: 'f', rawText: 'Salsa Contoh', editedText: 'Salsa Contoh', originalIndex: 5 },
  ];
  const { unik, duplikat } = saringNamaKembar(items);
  assert.deepEqual(
    unik.map((i) => i.id),
    ['a', 'b', 'e', 'f'],
  );
  assert.deepEqual(
    unik.map((i) => i.originalIndex),
    [0, 1, 2, 3],
    'originalIndex dinomori ulang agar urutan tampilan rapat',
  );
  assert.deepEqual(
    duplikat.map((i) => i.id),
    ['c', 'd'],
    'duplikat melaporkan item yang dibuang',
  );
  assert.equal(duplikat[0].originalIndex, 2, 'item duplikat tidak diubah');
  assert.equal(unik[0].editedText, 'Nadia Contoh', 'yang pertama dipertahankan apa adanya');
});

test('parseWorkbookBuffer membaca XLSX dari Uint8Array maupun ArrayBuffer', async () => {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['No', 'Nama', 'Alamat'],
    ['1', 'Nadia Contoh Satu', 'Jl. Mawar'],
    ['2', '  Nadia   Contoh Satu ', 'Jl. Melati'],
    ['3', 'Rian Contoh Dua', 'Jl. Anggrek'],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Tamu Undangan');
  const ditulis = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const bytes = new Uint8Array(ditulis);

  const dariBytes = await parseWorkbookBuffer(bytes, 'tamu-sintetis.xlsx');
  const bufferMurni = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  const dariBuffer = await parseWorkbookBuffer(bufferMurni, 'tamu-sintetis.xlsx');

  for (const parsed of [dariBytes, dariBuffer]) {
    assert.equal(parsed.fileName, 'tamu-sintetis.xlsx');
    assert.equal(parsed.sheetName, 'Tamu Undangan');
    assert.deepEqual(
      parsed.columns.map((c) => c.header),
      ['No', 'Nama', 'Alamat'],
    );
    assert.equal(parsed.selectedColumnIndex, 1);
    assert.deepEqual(
      parsed.items.map((i) => i.editedText),
      ['Nadia Contoh Satu', 'Nadia Contoh Satu', 'Rian Contoh Dua'],
      'spasi ganda dirapikan; duplikat belum dibuang di tahap ini',
    );
  }
  assert.deepEqual(
    dariBuffer.items,
    dariBytes.items,
    'ArrayBuffer dan Uint8Array menghasilkan item identik',
  );

  const { unik, duplikat } = saringNamaKembar(dariBytes.items);
  assert.equal(unik.length, 2);
  assert.equal(duplikat.length, 1);
  assert.deepEqual(
    unik.map((i) => i.editedText),
    ['Nadia Contoh Satu', 'Rian Contoh Dua'],
  );

  const kolomAlamat = extractItemsForColumn(dariBytes, 2);
  assert.deepEqual(
    kolomAlamat.map((i) => i.editedText),
    ['Jl. Mawar', 'Jl. Melati', 'Jl. Anggrek'],
  );
});

test('parseWorkbookBuffer menolak sheet pertama yang kosong', async () => {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[]]), 'Kosong');
  const ditulis = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  await assert.rejects(
    () => parseWorkbookBuffer(new Uint8Array(ditulis), 'kosong.xlsx'),
    /Sheet pertama kosong\./,
  );
});
