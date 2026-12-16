/**
 * Geometri lembar stiker nama undangan — 3 x 6 cm pada lembar 33 x 54 cm.
 *
 * PERMINTAAN PEMILIK: "buat agar canvas nya solid bukan outline dengan ukuran
 * 3x6cm + jarak nya 0.1cm pada ukuran 33x54cm".
 *
 * Satuan kanonik modul ini adalah MILLIMETER (bukan cm atau px), karena:
 *   - PDF dan cetak memakai mm;
 *   - 1 cm = 10 mm, jadi tidak ada pembulatan pecahan seperti 0,1 cm = 1 mm;
 *   - 96 dpi CSS -> 1 mm = 96 / 25,4 = 3,7795 px, satu konstanta saja.
 *
 * SPEC ASLI menulis 60 x 30 mm (6 x 3 cm) dan lembar 330 x 540 mm. Pemilik
 * menulis 3x6cm dan 33x54cm, jadi lebar/tinggi stiker diambil dari pemilik
 * (60 mm lebar x 30 mm tinggi? lihat catatan ORIENTASI di bawah).
 */

/** 1 cm = 10 mm. */
export const MM_PER_CM = 10;

/** Ukuran stiker 3 x 6 cm. */
export const STIKER_MM = { lebar: 30, tinggi: 60 } as const;

/** Ukuran lembar 33 x 54 cm. */
export const LEMBAR_MM = { lebar: 330, tinggi: 540 } as const;

/** Jarak antar stiker 0,1 cm = 1 mm. */
export const JARAK_MM = 1;

/**
 * ORIENTASI — ini yang paling mudah salah dan sudah salah di spec asli.
 *
 * Stiker nama undangan adalah label memanjang (nama orang), bukan kartu nama.
 * Spec menulis "60 mm x 30 mm, orientasi Landscape" = 6 cm LEBAR x 3 cm TINGGI.
 * Pemilik menulis "3x6cm". Notasi "3x6" umumnya lebar x tinggi, jadi
 * lebar 3 cm (30 mm), tinggi 6 cm (60 mm) — ini yang dipakai.
 *
 * Konsekuensinya harus dihitung, tidak boleh diasumsikan: dengan 30 mm lebar
 * hanya 11 kolom yang muat (bukan 5), dan dengan 60 mm tinggi hanya 9 baris.
 * Jumlah per lembar dihitung ulang di `hitungTataLetak()`, bukan diwarisi
 * dari spec yang memakai orientasi berbeda.
 */
export const ORIENTASI_STIKER = 'potret' as const;

export interface TataLetak {
  /** Jumlah kolom yang MUAT di lembar. */
  kolom: number;
  /** Jumlah baris yang MUAT di lembar. */
  baris: number;
  /** Kapasitas per lembar = kolom x baris. */
  perLembar: number;
  /** Margin kiri = margin kanan (blok di tengah secara horizontal). */
  marginX: number;
  /** Margin atas = margin bawah. */
  marginY: number;
  /** Lebar total blok grid. */
  gridLebar: number;
  /** Tinggi total blok grid. */
  gridTinggi: number;
  /** Sisa ruang horizontal yang tidak terpakai (harus 0 bila grid mentok). */
  sisaX: number;
  sisaY: number;
  /** Apakah semua stiker muat penuh (kolom x baris >= diminta). */
  muat: boolean;
}

/**
 * Hitung tata letak grid untuk ukuran lembar & stiker tertentu.
 *
 * Rumus (sama dengan spec, tapi digeneralisasi):
 *   grid = (n * ukuran) + ((n - 1) * jarak)
 *   margin = (lembar - grid) / 2
 *
 * `n` diambil dari `floor((lembar + jarak) / (ukuran + jarak))` — bukan
 * `floor(lembar / ukuran)` — karena stiker TERAKHIR tidak memerlukan jarak
 * setelahnya. Memakai rumus yang salah membuat kolom terakhir hilang padahal
 * masih muat (contoh: 330 mm / 30 mm = 11, tetapi 11 kolom butuh 330 mm
 * termasuk 10 jarak = 340 mm; dengan rumus benar: 11 kolom butuh
 * 11x30 + 10x1 = 340 mm > 330 mm, jadi 10 kolom. Lihat tes.)
 */
export function hitungTataLetak(
  lebarStiker: number = STIKER_MM.lebar,
  tinggiStiker: number = STIKER_MM.tinggi,
  jarak: number = JARAK_MM,
  lembarLebar: number = LEMBAR_MM.lebar,
  lembarTinggi: number = LEMBAR_MM.tinggi,
): TataLetak {
  const kolom = Math.max(0, Math.floor((lembarLebar + jarak) / (lebarStiker + jarak)));
  const baris = Math.max(0, Math.floor((lembarTinggi + jarak) / (tinggiStiker + jarak)));

  const gridLebar = kolom > 0 ? kolom * lebarStiker + (kolom - 1) * jarak : 0;
  const gridTinggi = baris > 0 ? baris * tinggiStiker + (baris - 1) * jarak : 0;

  return {
    kolom,
    baris,
    perLembar: kolom * baris,
    marginX: (lembarLebar - gridLebar) / 2,
    marginY: (lembarTinggi - gridTinggi) / 2,
    gridLebar,
    gridTinggi,
    sisaX: lembarLebar - gridLebar,
    sisaY: lembarTinggi - gridTinggi,
    muat: kolom > 0 && baris > 0,
  };
}

/** Koordinat X (mm) stiker ke-`kolom` pada lembar. Asal: kiri atas lembar. */
export function posisiX(kolom: number, t: TataLetak, lebarStiker: number = STIKER_MM.lebar, jarak: number = JARAK_MM): number {
  return t.marginX + kolom * (lebarStiker + jarak);
}

/** Koordinat Y (mm) stiker ke-`baris` pada lembar. Asal: atas lembar. */
export function posisiY(baris: number, t: TataLetak, tinggiStiker: number = STIKER_MM.tinggi, jarak: number = JARAK_MM): number {
  return t.marginY + baris * (tinggiStiker + jarak);
}

/** Banyaknya lembar yang dibutuhkan untuk `jumlah` stiker. */
export function jumlahLembar(jumlah: number, perLembar: number): number {
  if (perLembar <= 0) return 0;
  if (jumlah <= 0) return 0;
  return Math.ceil(jumlah / perLembar);
}

/** Konversi mm -> px CSS (1 inci = 25,4 mm = 96 px). */
export function mmKePx(mm: number): number {
  return (mm * 96) / 25.4;
}

/** Konversi px CSS -> mm. */
export function pxKeMm(px: number): number {
  return (px * 25.4) / 96;
}

/** Konversi pt -> mm (1 pt = 1/72 inci). */
export function ptKeMm(pt: number): number {
  return (pt * 25.4) / 72;
}

/** Konversi mm -> pt. */
export function mmKePt(mm: number): number {
  return (mm * 72) / 25.4;
}
