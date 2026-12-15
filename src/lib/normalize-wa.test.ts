/**
 * Penjaga: satu nomor WhatsApp = satu bentuk baku.
 *
 * Latar cacat yang terbukti (bukan dugaan): `normalizeWA` versi lama hanya
 * menangani awalan `0` dan `8`, lalu membuang semua non-digit. Nomor yang
 * ditulis dengan awalan negara — `+62 812-3456-7890` — menjadi `6281234567890`
 * pada tahap buang-non-digit, TIDAK cocok dengan cabang mana pun, lalu gagal
 * lolos regex karena masih mengandung `+`. Hasil akhirnya **string kosong**.
 *
 * Diukur langsung: versi lama memetakan lima tulisan untuk satu nomor yang
 * sama menjadi DUA nilai, salah satunya `""`.
 *
 * Akibat nyata di aplikasi (bukan teoretis):
 *   - `orders.ts` menyimpan `normalizeWA(body.wa)`; nomor kosong = pesanan tanpa
 *     nomor yang bisa dihubungi.
 *   - `store.ts` mencocokkan pelanggan dengan `customers.wa = $1` dan
 *     `o.wa === wa` — bentuk berbeda berarti riwayat pesanan tidak ditemukan.
 *   - `orders.ts` menolak pemilik pesanan bila `!normalizeWA(claimedWa)`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeWA } from './format';

/**
 * Nomor yang SAMA ditulis dengan cara BERBEDA. Setelah normalisasi semuanya
 * wajib menghasilkan satu nilai yang sama.
 *
 * Catatan penting dari putaran ini: `0899-9999-999` dan `0899-999-9999` BUKAN
 * nomor yang sama — panjang nasionalnya 9 vs 10 digit. Daftar ini hanya berisi
 * tulisan ulang dari digit yang identik, bukan nomor yang mirip.
 */
const KELOMPOK: Array<{ nama: string; varian: string[] }> = [
  {
    nama: 'Telkomsel 0812',
    varian: [
      '0812-3456-7890',
      '+62 812-3456-7890',
      '6281234567890',
      '+6281234567890',
      '006281234567890',
      '812-3456-7890',
      ' 62 812 3456 7890 ',
    ],
  },
  {
    nama: 'Tri 0899',
    varian: ['0899-9999-999', '+62 899-9999-999', '628999999999', '+628999999999', '00628999999999', '899-9999-999'],
  },
  {
    nama: 'XL 0817',
    varian: ['0817-123-4567', '+628171234567', '628171234567', '+62 817-123-4567'],
  },
];

for (const { nama, varian } of KELOMPOK) {
  test(`semua tulisan dari ${nama} menuju satu bentuk`, () => {
    const hasil = varian.map((v) => normalizeWA(v));
    const unik = [...new Set(hasil)];

    assert.equal(
      unik.length,
      1,
      `variasi penulisan satu nomor harus menyatu:\n` +
        varian.map((v, i) => `  ${JSON.stringify(v).padEnd(24)} -> ${JSON.stringify(hasil[i])}`).join('\n'),
    );
    assert.notEqual(unik[0], '', 'hasil normalisasi tidak boleh kosong untuk nomor yang sah');
    assert.match(unik[0], /^62\d{8,13}$/);
  });
}

test('awalan negara "+62" tidak menghasilkan string kosong', () => {
  /*
   * Inilah cacat aslinya. Versi lama menghasilkan '' untuk SEMUA bentuk ber-"+"
   * yang sudah memuat 62, sehingga nomor pelanggan hilang tanpa jejak.
   */
  assert.equal(normalizeWA('+62 812-3456-7890'), '6281234567890');
  assert.equal(normalizeWA('+6281234567890'), '6281234567890');
});

test('awalan 0062 (internasional gaya lama) juga diterima', () => {
  assert.equal(normalizeWA('006281234567890'), '6281234567890');
});

test('nomor yang tidak sah tetap ditolak, bukan diloloskan', () => {
  // Penjaga anti-regresi: perbaikan di atas tidak boleh melonggarkan validasi.
  for (const buruk of ['', '   ', '0', '+', 'abc', '123', 'kode INI bukan nomor', '628999999999900000']) {
    assert.equal(normalizeWA(buruk), '', `harus ditolak: ${JSON.stringify(buruk)}`);
  }
});

test('masukan bukan string tidak melempar', () => {
  // Body request bisa berisi angka, null, atau objek. Jangan sampai 500.
  assert.equal(normalizeWA(null as unknown as string), '');
  assert.equal(normalizeWA(undefined as unknown as string), '');
  assert.equal(normalizeWA({} as unknown as string), '');
  assert.equal(normalizeWA(6281234567890 as unknown as number), '6281234567890', 'angka pun diterima');
});

test('format yang sudah benar tidak berubah (kompatibilitas data lama)', () => {
  /*
   * Data yang sudah tersimpan di produksi berbentuk '62...'. Fungsi ini tidak
   * boleh mengubahnya, atau pelanggan lama akan berhenti dikenali.
   */
  assert.equal(normalizeWA('6281234567890'), '6281234567890');
  assert.equal(normalizeWA('6281200000011'), '6281200000011');
});
