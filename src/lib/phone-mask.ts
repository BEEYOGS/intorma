/**
 * Penyamaran nomor telepon untuk log teknis.
 *
 * Nomor telepon pelanggan tidak boleh bocor ke log. Modul ini menyediakan
 * fungsi penyamaran yang menyisakan beberapa digit terakhir saja, plus
 * deteksi nomor telepon di dalam teks bebas untuk disamarkan.
 *
 * Kandidat angka hanya disamarkan bila benar-benar nomor seluler Indonesia
 * (`62 8xx` setelah normalisasi) dan berdiri sendiri - tidak menempel pada
 * huruf atau tanda hubung. Tanpa syarat itu, kode pesanan seperti
 * `INT-0812260012` (12 digit, diawali `08`) ikut tersamar dan menghilangkan
 * jejak yang justru dibutuhkan audit.
 */

/** Kandidat deret angka; batas kiri/kanan menolak potongan dari kode seperti INT-... */
const KANDIDAT = /(?<![\w-])\+?\d[\d\s\-()]{6,}\d(?![\w-])/g;

/** Normalisasi ke bentuk 62... agar 08..., 62..., dan +62 ... dibandingkan sama. */
function normalisasiNomor(nilai: string): string {
  const digits = String(nilai ?? '').replace(/\D/g, '');
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
}

/** Nomor seluler Indonesia: 628[1-9]..., panjang wajar 10-15 digit. */
function nomorSeluler(nilai: string): boolean {
  const digits = normalisasiNomor(nilai);
  return digits.length >= 10 && digits.length <= 15 && /^628[1-9]/.test(digits);
}

export function maskPhone(value: string): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length <= 4) return '****';
  const tail = digits.slice(-4);
  return `***${tail}`;
}

export function maskPhonesInText(text: string): string {
  if (!text) return text;
  return String(text).replace(KANDIDAT, (cocok) => (nomorSeluler(cocok) ? maskPhone(cocok) : cocok));
}

export function containsPhone(text: string): boolean {
  const source = String(text ?? '');
  if (!source) return false;
  /*
   * Jangan memakai `KANDIDAT.test()`: regex /g menyimpan lastIndex, sehingga
   * pemanggilan berulang bergantian true/false. Iterasi eksplisit selalu
   * dimulai dari awal.
   */
  for (const cocok of source.matchAll(KANDIDAT)) {
    if (nomorSeluler(cocok[0])) return true;
  }
  return false;
}
