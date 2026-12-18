/**
 * Tes perilaku pembacaan berkas Konversi Data.
 * Semua nama & isi di sini SINTETIS.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { bacaBerkasData, keCsv, namaDasar, type BerkasSumber } from './berkas';
import type { Tabel } from './ke-tabel';

function berkasTeks(name: string, isi: string): BerkasSumber {
  return {
    name,
    async arrayBuffer() {
      return new TextEncoder().encode(isi).buffer as ArrayBuffer;
    },
    async text() {
      return isi;
    },
  };
}

function berkasBiner(name: string, isi: ArrayBuffer): BerkasSumber {
  return {
    name,
    async arrayBuffer() {
      return isi;
    },
    async text() {
      throw new Error('berkas biner tidak boleh dibaca sebagai teks');
    },
  };
}

test('namaDasar: buang ekstensi, ganti karakter tak aman, rapikan tepi, fallback data', () => {
  assert.equal(namaDasar('Daftar Nama (fix).xlsx'), 'Daftar-Nama-fix');
  assert.equal(namaDasar('laporan.csv'), 'laporan');
  assert.equal(namaDasar('data.akhir.json'), 'data.akhir');
  assert.equal(namaDasar('  nama/berkas  .xls'), 'nama-berkas');
  assert.equal(namaDasar('ñandú.txt'), 'and');
  assert.equal(namaDasar(''), 'data');
  assert.equal(namaDasar('///'), 'data');
});

test('keCsv: BOM UTF-8, CRLF, header ikut, kutip untuk koma/kutip/baris baru/titik koma', () => {
  const tabel: Tabel = {
    header: ['Nama', 'Catatan'],
    baris: [
      ['Ani "Contoh"', 'satu, dua'],
      ['Budi Contoh', 'baris\nbaru'],
      ['Citra Contoh', 'a;b'],
    ],
    jenis: 'json',
    catatan: [],
  };
  const csv = keCsv(tabel);
  assert.equal(csv.charCodeAt(0), 0xfeff, 'CSV harus diawali BOM UTF-8');
  const baris = csv.slice(1).split('\r\n');
  assert.deepEqual(baris, [
    'Nama,Catatan',
    '"Ani ""Contoh""","satu, dua"',
    'Budi Contoh,"baris\nbaru"',
    'Citra Contoh,"a;b"',
  ]);
});

test('keCsv: tabel tanpa header dimulai dari baris data', () => {
  const csv = keCsv({ header: [], baris: [['satu', 'dua']], jenis: 'teks', catatan: [] });
  assert.equal(csv, '\uFEFFsatu,dua');
});

test('bacaBerkasData: CSV teks dibaca menjadi tabel berheader', async () => {
  const tabel = await bacaBerkasData(
    berkasTeks('Daftar Nama.csv', 'Nama,Usia\nAni Contoh,20\nBudi Contoh,21\n'),
  );
  assert.equal(tabel.jenis, 'csv');
  assert.deepEqual(tabel.header, ['Nama', 'Usia']);
  assert.deepEqual(tabel.baris, [
    ['Ani Contoh', '20'],
    ['Budi Contoh', '21'],
  ]);
});

test('bacaBerkasData: JSON, HTML, Markdown, TSV, dan TXT memakai konverter teks', async () => {
  const json = await bacaBerkasData(
    berkasTeks('data.json', '[{"nama":"Ani Contoh"},{"nama":"Budi Contoh"}]'),
  );
  assert.equal(json.jenis, 'json');
  assert.equal(json.baris.length, 2);

  const html = await bacaBerkasData(
    berkasTeks('tabel.html', '<table><tr><th>Nama</th></tr><tr><td>Ani Contoh</td></tr></table>'),
  );
  assert.equal(html.jenis, 'html');
  assert.deepEqual(html.baris, [['Ani Contoh']]);

  const md = await bacaBerkasData(
    berkasTeks('tabel.md', '| Nama |\n| --- |\n| Ani Contoh |\n'),
  );
  assert.equal(md.jenis, 'markdown');
  assert.deepEqual(md.baris, [['Ani Contoh']]);

  const tsv = await bacaBerkasData(berkasTeks('data.tsv', 'Nama\tKota\nAni Contoh\tBandung\n'));
  assert.equal(tsv.jenis, 'tsv');
  assert.deepEqual(tsv.baris, [['Ani Contoh', 'Bandung']]);

  const txt = await bacaBerkasData(berkasTeks('daftar.txt', 'Nama;Kode\nAni Contoh;A1\n'));
  assert.equal(txt.jenis, 'csv');
  assert.deepEqual(txt.baris, [['Ani Contoh', 'A1']]);
});

test('bacaBerkasData: XLSX dibaca lewat SheetJS, ekstensi kapital, nilai sel sebagai teks', async () => {
  const XLSX = await import('xlsx');
  const ws = XLSX.utils.aoa_to_sheet([
    ['Nama', 'Telepon'],
    ['Ani Contoh', '081234567'],
    ['Budi Contoh', '089876543'],
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data');
  const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;

  const tabel = await bacaBerkasData(berkasBiner('Daftar Nama.XLSX', buffer));
  assert.equal(tabel.jenis, 'xlsx');
  assert.deepEqual(tabel.header, ['Nama', 'Telepon']);
  assert.deepEqual(tabel.baris, [
    ['Ani Contoh', '081234567'],
    ['Budi Contoh', '089876543'],
  ]);
});

test('bacaBerkasData: spreadsheet tanpa baris data ditolak dengan pesan jelas', async () => {
  const XLSX = await import('xlsx');
  const ws = XLSX.utils.aoa_to_sheet([['Nama', 'Telepon']]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data');
  const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  await assert.rejects(
    () => bacaBerkasData(berkasBiner('kosong.xlsx', buffer)),
    /Spreadsheet tidak memuat data/,
  );
});

test('bacaBerkasData: PDF dan gambar ditolak sejak awal dengan pesan OCR tanpa membaca isi', async () => {
  const terlarang: BerkasSumber = {
    name: 'dokumen.pdf',
    async arrayBuffer() {
      throw new Error('tidak boleh dibaca');
    },
    async text() {
      throw new Error('tidak boleh dibaca');
    },
  };
  await assert.rejects(() => bacaBerkasData(terlarang), /OCR/);

  for (const nama of ['foto.png', 'foto.JPG', 'scan.jpeg', 'logo.webp', 'arsip.heic']) {
    await assert.rejects(
      () =>
        bacaBerkasData({
          name: nama,
          async arrayBuffer() {
            throw new Error('tidak boleh dibaca');
          },
          async text() {
            throw new Error('tidak boleh dibaca');
          },
        }),
      /OCR/,
      nama,
    );
  }
});

test('bacaBerkasData: teks yang tidak bisa diurai menjadi tabel memberi galat', async () => {
  await assert.rejects(() => bacaBerkasData(berkasTeks('kosong.txt', '   \n  ')), /kosong/i);
});
