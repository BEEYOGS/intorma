/**
 * Satu jalur untuk menampilkan nomor rekening studio.
 *
 * KENAPA ADA — cacat yang terukur, bukan dugaan. Sebelumnya fungsinya ada di
 * dalam `BcaBankCard.tsx` dan hanya membersihkan spasi:
 *
 *     const digits = raw.replace(/\s+/g, '');
 *     if (/^\d{10}$/.test(digits)) return `${...} ${...} ${...}`;
 *     return digits.replace(/(.{4})/g, '$1 ').trim();
 *
 * Kode perusahaan dibuat dari digit + tanda hubung, jadi nomor rekening juga
 * ditulis dengan tanda hubung:
 *
 *     '8830-0123-45'  ->  '8830 -012 3-45'
 *
 * Nomor rekening TUJUAN TRANSFER tampil salah. Ini satu-satunya nomor di
 * aplikasi yang kesalahannya berujung uang masuk ke rekening lain, jadi ia
 * dipisahkan ke sini supaya dapat diuji tanpa merender React.
 *
 * Fungsi ini hanya MENGUBAH TAMPILAN. Menyalin dan mengirim tetap memakai
 * `bankAccount` apa adanya, dan `normalizeAccountNumber()` disediakan bila
 * suatu saat perlu membandingkan nomor tanpa memperhatikan format.
 */

/** Buang semua karakter selain digit. */
export function accountDigits(raw: string): string {
  return String(raw ?? '').replace(/\D/g, '');
}

/**
 * Nomor rekening tanpa pemisah, untuk perbandingan/penyalinan.
 * Mengembalikan string kosong bila tidak ada digit sama sekali.
 */
export function normalizeAccountNumber(raw: string): string {
  return accountDigits(raw);
}

/**
 * Format tampilan nomor rekening.
 *
 * - Hanya digit yang dipakai: tanda hubung, spasi, titik, dan tab dibuang, jadi
 *   semua cara penulisan menghasilkan tampilan yang sama.
 * - Bila ada huruf (mis. nomor virtual account berawalan kode), teks aslinya
 *   dikembalikan apa adanya — lebih baik tidak diformat daripada salah.
 * - Bila kosong, kembalikan string kosong, bukan pemisah yang menggantung.
 * - Dikelompokkan per 4 digit. Rekening BCA 10 digit otomatis menjadi 4-4-2
 *   (`8171 7002 13`) tanpa cabang khusus: dulu ada cabang `length === 10`,
 *   tetapi diuji pada 66 nomor 10 digit dan hasilnya SELALU sama dengan
 *   pengelompokan per-4. Cabang itu kode mati dan dihapus — bukan
 *   dipertahankan hanya supaya uji mutasinya terlihat menggigit.
 */
export function formatAccountGroups(raw: string): string {
  const teks = String(raw ?? '').trim();
  if (!teks) return '';

  // Ada huruf/kata: jangan diformat, tampilkan apa adanya (sudah dirapikan).
  if (/[^\d\s\-.]/.test(teks)) return teks;

  const digits = accountDigits(teks);
  if (!digits) return '';

  return digits.replace(/(.{4})/g, '$1 ').trim();
}
