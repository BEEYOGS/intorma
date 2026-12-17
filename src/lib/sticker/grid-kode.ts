/**
 * Tata letak lembar kode (QR & barcode): grid sel tetap di tengah kertas.
 *
 * Dipisah dari halaman supaya bisa diuji tanpa DOM — dan supaya aturan
 * "tidak boleh ada sel yang keluar kertas" punya satu tempat untuk dibuktikan.
 */
import type { TataLetak } from './geometry';

export interface GridKode {
  kolom: number;
  baris: number;
  perLembar: number;
  marginX: number;
  marginY: number;
  selLebar: number;
  selTinggi: number;
  gridLebar: number;
  gridTinggi: number;
  jarak: number;
  muat: boolean;
}

export interface OpsiGridKode {
  /** Ukuran kertas mm. */
  kertasLebar: number;
  kertasTinggi: number;
  /** Ukuran satu sel (kode + keterangan) mm. */
  selLebar: number;
  selTinggi: number;
  /** Jarak antar sel mm. */
  jarak?: number;
  /** Margin minimal mm. */
  marginMin?: number;
}

/**
 * Hitung grid sel.
 *
 * Rumus yang sama dengan `hitungTataLetak` di geometry.ts:
 *   n = floor((lembar + jarak) / (ukuran + jarak))
 * BUKAN floor(lembar / ukuran) — tanpa menambah `jarak` di pembilang, baris
 * terakhir yang tepat pas akan hilang satu.
 */
export function hitungGridKode(o: OpsiGridKode): GridKode {
  const jarak = Math.max(0, o.jarak ?? 4);
  const marginMin = Math.max(0, o.marginMin ?? 8);
  const selLebar = Math.max(1, o.selLebar);
  const selTinggi = Math.max(1, o.selTinggi);

  const kolom = Math.max(0, Math.floor((o.kertasLebar - 2 * marginMin + jarak) / (selLebar + jarak)));
  const baris = Math.max(0, Math.floor((o.kertasTinggi - 2 * marginMin + jarak) / (selTinggi + jarak)));

  const gridLebar = kolom > 0 ? kolom * selLebar + (kolom - 1) * jarak : 0;
  const gridTinggi = baris > 0 ? baris * selTinggi + (baris - 1) * jarak : 0;

  return {
    kolom,
    baris,
    perLembar: kolom * baris,
    marginX: Math.max(0, (o.kertasLebar - gridLebar) / 2),
    marginY: Math.max(0, (o.kertasTinggi - gridTinggi) / 2),
    selLebar,
    selTinggi,
    gridLebar,
    gridTinggi,
    jarak,
    muat: kolom > 0 && baris > 0,
  };
}

/**
 * Jembatan ke `TataLetak` yang dipakai `buatLembarQr` / `buatLembarBarcode`.
 * Ukuran lembar hasil = gridLebar + 2*marginX = kertas, jadi tidak ada sel
 * yang terpotong.
 */
export function keTataLetakKode(g: GridKode): TataLetak {
  return {
    kolom: g.kolom,
    baris: g.baris,
    perLembar: g.perLembar,
    marginX: g.marginX,
    marginY: g.marginY,
    gridLebar: g.gridLebar,
    gridTinggi: g.gridTinggi,
    sisaX: 0,
    sisaY: 0,
    muat: g.muat,
  };
}

/** Berapa lembar yang akan dihasilkan (dibulatkan ke atas). */
export function jumlahLembarKode(total: number, perLembar: number): number {
  if (perLembar <= 0) return 0;
  return Math.ceil(total / perLembar);
}

/** Posisi kiri-atas sel ke-i (0-based) di lembar. */
export function posisiSelKode(grid: GridKode, indeks: number): { x: number; y: number } {
  const kolom = indeks % grid.kolom;
  const baris = Math.floor(indeks / grid.kolom);
  return {
    x: grid.marginX + kolom * (grid.selLebar + grid.jarak),
    y: grid.marginY + baris * (grid.selTinggi + grid.jarak),
  };
}
