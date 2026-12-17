/**
 * Generator barcode Code 128 (set B dan C) sebagai PATH VEKTOR.
 *
 * ============================================================================
 * KENAPA CODE 128, DAN KENAPA DITULIS SENDIRI
 * ============================================================================
 * Code 128 adalah barcode 1D paling umum untuk label produk, inventaris, dan
 * nomor resi: bisa memuat huruf + angka, lebih padat dari Code 39, dan dibaca
 * hampir semua pemindai.
 *
 * Tidak memakai pustaka karena tidak ada yang cocok tanpa menambah ±30 KB.
 * Tabel pola di bawah adalah standar ISO/IEC 15417 — 107 pola, masing-masing
 * 6 elemen bar/space (bar dimulai lebih dulu) dengan lebar 1–4 modul.
 *
 * ============================================================================
 * JEBAKAN YANG SERING MENABRAK IMPLEMENTASI SENDIRI
 * ============================================================================
 * 1. Setiap simbol WAJIB diawali 104 (Start B) atau 105 (Start C) dan diakhiri
 *    106 (Stop) + bar 2 modul. Tanpa itu pemindai tidak akan membaca apa pun.
 * 2. Checksum = (start + Σ nilai * posisi) mod 103, dengan posisi MULAI dari 1.
 * 3. Set C dipakai untuk RANGKAIAN DIGIT GENAP (jadi 4 digit = 2 simbol, bukan
 *    4). Salah memilih set hanya membuat barcode lebih panjang — tetap terbaca —
 *    tetapi untuk nomor resi panjang bedanya besar.
 * 4. Lebar bar minimal 1 modul; modul minimal 0,25 mm agar printer 300 dpi
 *    mampu mencetaknya tanpa membulatkan ke piksel.
 */

/** Pola 107 simbol Code 128 (values 0..106). Tiap string = 6 digit lebar modul. */
const POLA: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312',
  '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222',
  '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131',
  '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321',
  '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121',
  '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321',
  '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224',
  '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114',
  '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112',
  '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113',
  '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412',
  '211214', '211232', '2331112',
];

const START_B = 104;
const START_C = 105;
const STOP = 106;

/** Nilai Code 128 untuk karakter ASCII 32..126 pada set B. */
function nilaiSetB(ch: string): number {
  const kode = ch.charCodeAt(0);
  if (kode < 32 || kode > 126) return -1;
  return kode - 32;
}

/** Satu modul barcode dalam mm, beserta apakah itu bar (true) atau spasi. */
export interface ModulBarcode {
  bar: boolean;
  lebar: number;
}

export interface HasilBarcode {
  /** Daftar elemen berurutan; bar dan spasi bergantian mulai dari bar. */
  modul: ModulBarcode[];
  /** Jumlah modul total (untuk menghitung lebar fisik). */
  totalModul: number;
  /** Teks yang benar-benar dikodekan (bisa berbeda dari input bila ada set C). */
  teks: string;
  /** Set yang dipakai: 'B', 'C', atau 'BC' (campuran). */
  set: 'B' | 'C' | 'BC';
}

/**
 * Apakah teks bisa dikodekan Code 128 set B (ASCII 32..126).
 * Karakter di luar itu TIDAK didukung — lebih baik ditolak jelas daripada
 * menghasilkan barcode yang tidak terbaca.
 */
export function bisaCode128(teks: string): boolean {
  if (!teks) return false;
  for (const ch of teks) if (nilaiSetB(ch) < 0) return false;
  return true;
}

/**
 * Kodekan teks ke deret modul Code 128.
 *
 * Pemilihan set: bila teks SELURUHNYA digit dan panjangnya genap (dan >= 4),
 * pakai set C saja — dua digit per simbol, jauh lebih pendek. Selain itu pakai
 * set B. Untuk campuran angka panjang di tengah teks, set B sudah cukup untuk
 * label toko; menambah pengalihan set dinamis membuat logika sulit diuji dan
 * keuntungannya kecil pada panjang label biasa.
 */
export function kodekanCode128(teks: string): HasilBarcode {
  if (!bisaCode128(teks)) {
    throw new RangeError(
      `Teks tidak bisa dikodekan Code 128: hanya ASCII 32..126 yang didukung. Dapat: ${JSON.stringify(teks.slice(0, 40))}`,
    );
  }

  const semuaDigit = /^\d+$/.test(teks);
  const pakaiSetC = semuaDigit && teks.length >= 4 && teks.length % 2 === 0;

  const nilai: number[] = [];
  let set: 'B' | 'C' | 'BC';

  if (pakaiSetC) {
    nilai.push(START_C);
    for (let i = 0; i < teks.length; i += 2) {
      nilai.push(Number(teks.slice(i, i + 2)));
    }
    set = 'C';
  } else {
    nilai.push(START_B);
    for (const ch of teks) nilai.push(nilaiSetB(ch));
    set = 'B';
  }

  /* Checksum: (start + Σ nilai * posisi) mod 103, posisi mulai 1. */
  let jumlah = nilai[0];
  for (let i = 1; i < nilai.length; i++) jumlah += nilai[i] * i;
  nilai.push(jumlah % 103);
  nilai.push(STOP);

  const modul: ModulBarcode[] = [];
  for (const n of nilai) {
    const pola = POLA[n];
    for (let i = 0; i < pola.length; i++) {
      modul.push({ bar: i % 2 === 0, lebar: Number(pola[i]) });
    }
  }

  return {
    modul,
    totalModul: modul.reduce((s, m) => s + m.lebar, 0),
    teks,
    set,
  };
}

/** Lebar barcode dalam mm untuk modul tertentu (1 modul = lebarModulMm). */
export function lebarBarcodeMm(hasil: HasilBarcode, lebarModulMm: number): number {
  return hasil.totalModul * lebarModulMm;
}

/**
 * Barcode sebagai atribut `d` path SVG: SATU path, bukan ratusan `<rect>`.
 *
 * Koordinat relatif (`h`/`v`) supaya berkas kecil; semua bar mulai dari y=0
 * setinggi `tinggiMm`.
 */
export function barcodeKePathSvg(
  hasil: HasilBarcode,
  opsi: { x: number; y: number; lebarModulMm: number; tinggiMm: number },
): string {
  const { x, y, lebarModulMm, tinggiMm } = opsi;
  const bagian: string[] = [];
  let posisiModul = 0;

  /* Gabungkan bar yang berurutan menjadi satu kotak (hanya jika tak ada spasi). */
  for (let i = 0; i < hasil.modul.length; i++) {
    const m = hasil.modul[i];
    posisiModul += m.lebar;
    if (!m.bar) continue;
    const mx = +(x + (posisiModul - m.lebar) * lebarModulMm).toFixed(3);
    const mw = +(m.lebar * lebarModulMm).toFixed(3);
    bagian.push(`M${mx} ${y}h${mw}v${+tinggiMm.toFixed(3)}h${-mw}z`);
  }
  return bagian.join('');
}

/**
 * Modul minimal yang aman dicetak, mm.
 *
 * Diukur praktis: printer inkjet 300 dpi punya titik 0,085 mm, tetapi tinta
 * merembes, jadi bar 1 modul (< 0,2 mm) sering menyatu. 0,25 mm adalah patokan
 * lapangan untuk cetak label; 0,33 mm (setara 100% Code 128 "X-dimension
 * minimum" banyak pemindai) lebih aman.
 */
export const MODUL_BARCODE_MIN_MM = 0.25;
export const MODUL_BARCODE_AMAN_MM = 0.33;

export function peringatanBarcode(lebarModulMm: number): string | null {
  if (lebarModulMm < MODUL_BARCODE_MIN_MM) {
    return `Lebar modul ${lebarModulMm.toFixed(2)} mm. Di bawah ${MODUL_BARCODE_MIN_MM} mm, bar akan menyatu saat dicetak dan pemindai gagal membaca. Perbesar ukuran atau pendekkan teks.`;
  }
  if (lebarModulMm < MODUL_BARCODE_AMAN_MM) {
    return `Lebar modul ${lebarModulMm.toFixed(2)} mm masih bisa dipindai, tetapi di bawah ${MODUL_BARCODE_AMAN_MM} mm risiko gagal naik pada printer inkjet dan bahan bertekstur.`;
  }
  return null;
}
