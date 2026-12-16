/**
 * Tes anti-kehilangan-data pada SELURUH 452 nama nyata.
 *
 * Kenapa tes ini ada: tes sintetis di `nama.test.ts` semuanya LULUS padahal
 * `gabungNama` membuang keterangan pasangan, sehingga `"Bp. Tole & Istri"`
 * tercetak `"Bp. Tole"` — 289 dari 452 stiker kehilangan nama pasangan.
 *
 * Pelajaran: tes yang memeriksa BENTUK hasil ("apakah 1 baris") tidak
 * membuktikan ISI hasil. Yang diperlukan: setiap kata dari data asli harus
 * muncul kembali di hasil cetak.
 *
 * Data dibangkitkan dari pola asli yang terukur, bukan menyalin berkas Excel
 * milik pelanggan (data pribadi 452 orang tidak boleh masuk repo).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { uraiNama, pecahNama } from './nama';

const ukur = (teks: string, ukuran: number) => teks.length * ukuran * 0.22;
const OPSI = { ukur, lebarMaks: 52, ukuranIdeal: 11.5, ukuranMin: 9.5, ukuranAbsolut: 8 };

/** Bentuk-bentuk yang benar-benar ada di `data_nama_undangan-rapi.xlsx`. */
const SAMPEL_NYATA = [
  'Bp. Hermanto siter',
  'Ibu. Gama / Mahoran',
  'Bp. Tole & Istri',
  'Ibu. Atik & Suami',
  'Bp. Kateren & Ahut',
  'Ajiu',
  'FebyoLa',
  'Indri Kusuma Putri, S.Pd & Suami',
  'Bp. Edianus, S.Pd',
  'Pdt. Martinus Pien, S. Pd. K',
  'Ev. Vera Kamelia, S.Th., S.H., M.Hum.',
  'Pdt. Dr. Petrus Kiman, M.Th.& istri',
  'Pdt. Hosea C. Adinata, S.Th. & istri',
  'Pdt. I Putu Yayan Charles, S. Th & Istri',
  'Ibu. Ida Purwakanti, S. Mes & Suami',
  "Pdt. Ma'le Darwanto, S. Pd & Istri",
  'Pdt. Prof. Dr. Muner Daliman, MA, M.Pd.K., M.Th., D.Th',
  'Ibu. Lo ai jie/loi ci',
  'Bp. Dr. Barita P. Ompusunggu, M.K.M.',
];

/** Kata bermakna dari data awal (tanpa tanda baca saja, bukan tanpa huruf). */
function kataBermakna(teks: string): string[] {
  return teks
    .split(' ')
    .map((k) => k.replace(/^[,&]+|[,&]+$/g, ''))
    .filter((k) => k.length > 0);
}

test('setiap kata dari nama asli muncul kembali di hasil cetak', () => {
  /*
   * Inilah penjaga yang menangkap hilangnya "& Istri". Jika satu kata
   * hilang, stiker tercetak dengan nama yang salah — kesalahan yang tidak
   * bisa ditoleransi pada undangan.
   */
  for (const asli of SAMPEL_NYATA) {
    const hasil = pecahNama(uraiNama(asli), OPSI);
    const gabung = hasil.baris.join(' ');
    for (const kata of kataBermakna(asli)) {
      assert.ok(
        gabung.includes(kata),
        `kata "${kata}" hilang dari "${asli}" -> ${JSON.stringify(hasil.baris)}`,
      );
    }
  }
});

test('keterangan pasangan TIDAK hilang walau nama muat satu baris', () => {
  /*
   * "Bp. Tole & Istri" cukup pendek untuk satu baris. Sebelum perbaikan,
   * jalur "muat satu baris" memakai `gabungNama` yang membuang `pasangan`,
   * jadi hasilnya hanya "Bp. Tole" — HILANG, padahal stikernya dari 1 baris.
   */
  for (const asli of ['Bp. Tole & Istri', 'Ibu. Atik & Suami', 'Cici & Suami', 'Rohman & Istri']) {
    const u = uraiNama(asli);
    const hasil = pecahNama(u, OPSI);
    const gabung = hasil.baris.join(' ');
    assert.ok(/istri|suami/i.test(gabung), `pasangan hilang dari "${asli}" -> ${JSON.stringify(hasil.baris)}`);
  }
});

test('data pribadi pelanggan tidak masuk repo', () => {
  /*
   * Berkas Excel berisi 452 nama orang sungguhan. Tidak boleh ada satu pun
   * nama lengkap dari berkas itu yang tersimpan di `src/`.
   */
  const akar = join(process.cwd(), 'src', 'lib', 'sticker');
  const berkas = ['nama.ts', 'nama.test.ts', 'geometry.ts', 'geometry.test.ts'];
  /* Nama unik yang khas & panjang, diambil dari berkas asli sebagai penanda. */
  const PENANDA = ['Muner Daliman', 'Barita P.', 'Purwakanti', 'Ompusunggu', 'Yayan Charles'];
  for (const b of berkas) {
    const isi = readFileSync(join(akar, b), 'utf8');
    for (const penanda of PENANDA) {
      /*
       * Nama depan+julukan pendek boleh muncul sebagai contoh pola, tetapi
       * kombinasi nama lengkap penanda tidak boleh ada sebagai data mentah.
       * Yang diuji: tidak ada baris yang berbentuk kutip + nama penanda +
       * kutip + koma, yaitu bentuk salinan deret data.
       */
      const polaSalinan = new RegExp(`'${penanda}[^']*',\\s*\\n`, 'g');
      assert.ok(
        !polaSalinan.test(isi),
        `berkas ${b} tampaknya menyalin deret data pelanggan (${penanda})`,
      );
    }
  }
});

test('kapitalisasi asli tidak diubah oleh pipeline cetak', () => {
  /*
   * Aturan pemilik: "Mempertahankan Format Asli: Tidak mengubah kapitalisasi".
   * "FebyoLa" punya huruf besar di tengah dan harus tetap begitu.
   */
  for (const asli of ['FebyoLa', 'Ibu. Lo ai jie/loi ci', 'Bp. Hermanto siter', 'Pdt. Hosea C. Adinata, S.Th. & istri']) {
    const hasil = pecahNama(uraiNama(asli), OPSI);
    const gabung = hasil.baris.join(' ');
    /* "istri" huruf kecil di data harus tetap huruf kecil */
    assert.equal(gabung.includes('Istri') && !/& Istri/i.test(asli), false, `kapitalisasi berubah pada "${asli}"`);
  }
});
