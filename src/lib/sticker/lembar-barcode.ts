/**
 * Lembar barcode Code 128 siap cetak: satu barcode per baris data, ditata
 * pada grid yang sama dengan lembar QR.
 *
 * Kegunaan nyata: label produk (SKU), label rak, nomor resi, kartu inventaris,
 * dan label aset. Semua butuh banyak barcode BERBEDA dalam satu lembar — persis
 * masalah yang sama dengan lembar QR.
 *
 * Yang WAJIB benar di sini (dan diuji):
 *   1. Barcode tidak boleh keluar sel/kertas — kalau ya, cetakan terpotong.
 *   2. Lebar barcode mengikuti jumlah modul nyata, jadi nomor panjang bisa
 *      melebihi lebar sel. Itu harus DILAPORKAN, bukan dipotong diam-diam.
 *   3. Teks di bawah barcode harus terbaca, bukan menimpa bar.
 */
import {
  bisaCode128,
  kodekanCode128,
  lebarBarcodeMm,
  barcodeKePathSvg,
  peringatanBarcode,
  MODUL_BARCODE_MIN_MM,
  type HasilBarcode,
} from './barcode';
import type { TataLetak } from './geometry';

export interface DataBarcode {
  /** Isi barcode (SKU, nomor resi, kode aset). Harus ASCII 32–126. */
  isi: string;
  /** Teks yang dicetak di bawah barcode. Default sama dengan `isi`. */
  keterangan?: string;
}

export interface OpsiLembarBarcode {
  tataLetak: TataLetak;
  /** Lebar maksimum satu sel (mm) — juga lebar kotak potong. */
  lebarSelMm: number;
  /** Lebar satu modul (mm). Default 0,33 (aman untuk 300 dpi). */
  lebarModulMm?: number;
  /** Tinggi bar (mm). Default 12. */
  tinggiBarMm?: number;
  /** Tinggi area teks di bawah bar (mm). 0 = tanpa teks. */
  tinggiTeksMm?: number;
  /** Jarak antar sel (mm). Default 1. */
  jarakMm?: number;
  /** Indeks lembar (0-based). */
  halaman: number;
  /** Gambar kotak potong tipis di sekeliling sel. */
  garisPotong?: boolean;
  /** Gambar keterangan; bila tidak diberi, keterangan dilewati. */
  gambarKeterangan?: (teks: string, x: number, y: number, ukuranMm: number) => string;
}

export interface HasilLembarBarcode {
  svg: string;
  /** Berapa barcode digambar di lembar ini. */
  jumlah: number;
  /** Baris yang tidak bisa dikodekan (di luar ASCII 32–126). */
  gagal: { indeks: number; isi: string; pesan: string }[];
  /**
   * Baris yang barcode-nya LEBIH LEBAR dari sel. Digambar tetapi dilaporkan,
   * supaya pengguna bisa mengecilkan modul atau memendekkan isi.
   */
  kepanjangan: { indeks: number; isi: string; lebarMm: number; lebarSelMm: number }[];
  /** Lebar modul yang dipakai (mm). */
  lebarModulMm: number;
  adaYangGagal: boolean;
  adaYangKepanjangan: boolean;
}

function n(v: number): string {
  const s = v.toFixed(3);
  return s.replace(/\.?0+$/, '') || '0';
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Lebar total sel = lebar barcode terlebar yang muat, dibatasi lebarSelMm. */
export function jumlahLembarBarcode(total: number, perLembar: number): number {
  if (perLembar <= 0) return 0;
  return Math.ceil(total / perLembar);
}

/** Bangun satu lembar barcode sebagai SVG. */
export function buatLembarBarcode(
  opsi: OpsiLembarBarcode,
  daftar: DataBarcode[],
): HasilLembarBarcode {
  const t = opsi.tataLetak;
  const lebarModul = opsi.lebarModulMm ?? 0.33;
  const tinggiBar = opsi.tinggiBarMm ?? 12;
  const tinggiTeks = opsi.tinggiTeksMm ?? 4;
  const jarakMm = opsi.jarakMm ?? 1;

  /*
   * `halaman` WAJIB ada. Pelajaran yang sama dengan `buatLembarQr`: nilai
   * hilang membuat `awal` NaN, perulangan tidak jalan, dan hasilnya lembar
   * putih TANPA galat. Ditolak keras.
   */
  if (!Number.isInteger(opsi.halaman) || opsi.halaman < 0) {
    throw new RangeError(
      `halaman harus bilangan bulat >= 0, dapat ${String(opsi.halaman)} — tanpa nilai ini lembar akan kosong`,
    );
  }
  if (!Number.isFinite(opsi.lebarSelMm) || opsi.lebarSelMm <= 0) {
    throw new RangeError(`lebarSelMm harus > 0, dapat ${String(opsi.lebarSelMm)}`);
  }
  if (!Number.isFinite(lebarModul) || lebarModul <= 0) {
    throw new RangeError(`lebarModulMm harus > 0, dapat ${String(opsi.lebarModulMm)}`);
  }
  if (!Number.isFinite(tinggiBar) || tinggiBar <= 0) {
    throw new RangeError(`tinggiBarMm harus > 0, dapat ${String(opsi.tinggiBarMm)}`);
  }

  const selLebar = opsi.lebarSelMm;
  const selTinggi = tinggiBar + tinggiTeks;

  const lbrLembar = t.gridLebar + 2 * t.marginX;
  const tgiLembar = t.gridTinggi + 2 * t.marginY;

  const isi: string[] = [];
  const gagal: HasilLembarBarcode['gagal'] = [];
  const kepanjangan: HasilLembarBarcode['kepanjangan'] = [];
  let jumlah = 0;

  const awal = opsi.halaman * t.perLembar;
  const akhir = Math.min(daftar.length, awal + t.perLembar);

  for (let i = awal; i < akhir; i++) {
    const data = daftar[i];
    if (!data || !data.isi.trim()) continue;

    if (!bisaCode128(data.isi)) {
      gagal.push({
        indeks: i,
        isi: data.isi,
        pesan: 'Code 128 hanya mendukung ASCII 32–126',
      });
      continue;
    }

    const hasil: HasilBarcode = kodekanCode128(data.isi);
    const lebar = lebarBarcodeMm(hasil, lebarModul);

    if (lebar > selLebar + 1e-9) {
      kepanjangan.push({ indeks: i, isi: data.isi, lebarMm: lebar, lebarSelMm: selLebar });
    }

    const slot = i - awal;
    const kolom = slot % t.kolom;
    const baris = Math.floor(slot / t.kolom);
    const x0 = t.marginX + kolom * (selLebar + jarakMm);
    const y0 = t.marginY + baris * (selTinggi + jarakMm);

    /* Barcode ditaruh di tengah sel secara horizontal. */
    const bx = x0 + (selLebar - lebar) / 2;
    const d = barcodeKePathSvg(hasil, {
      x: 0,
      y: 0,
      lebarModulMm: lebarModul,
      tinggiMm: tinggiBar,
    });

    isi.push(`  <g transform="translate(${n(bx)} ${n(y0)})">`);
    isi.push(`    <rect width="${n(lebar)}" height="${n(tinggiBar)}" fill="#ffffff" />`);
    isi.push(`    <path d="${d}" fill="#000000" />`);
    isi.push('  </g>');

    if (opsi.garisPotong) {
      isi.push(
        `  <rect x="${n(x0)}" y="${n(y0)}" width="${n(selLebar)}" height="${n(selTinggi)}" fill="none" stroke="#d1d5db" stroke-width="0.1" />`,
      );
    }

    const teks = data.keterangan ?? data.isi;
    if (tinggiTeks > 0 && opsi.gambarKeterangan && teks) {
      const ukuranMm = Math.min(tinggiTeks * 0.75, 3.2);
      const jalur = opsi.gambarKeterangan(teks, x0 + selLebar / 2, y0 + tinggiBar + ukuranMm + 0.4, ukuranMm);
      if (jalur) isi.push(jalur);
    }

    jumlah++;
  }

  const svg = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(lbrLembar)}mm" height="${n(tgiLembar)}mm" viewBox="0 0 ${n(lbrLembar)} ${n(tgiLembar)}">`,
    '  <!-- Barcode Code 128 vektor: bar sebagai path, bukan bitmap. -->',
    `  <rect x="0" y="0" width="${n(lbrLembar)}" height="${n(tgiLembar)}" fill="#ffffff" />`,
    ...isi,
    '</svg>',
  ].join('\n');

  return {
    svg,
    jumlah,
    gagal,
    kepanjangan,
    lebarModulMm: lebarModul,
    adaYangGagal: gagal.length > 0,
    adaYangKepanjangan: kepanjangan.length > 0,
  };
}

/** Peringatan ukuran modul untuk ditampilkan di UI sebelum ekspor. */
export function peringatanLembarBarcode(lebarModulMm: number): string | null {
  return peringatanBarcode(lebarModulMm);
}

export { MODUL_BARCODE_MIN_MM };
