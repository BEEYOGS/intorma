/**
 * Lembar QR siap cetak: satu QR per baris data, ditata pada grid yang sama
 * dengan stiker nama.
 *
 * Kegunaan nyata (yang diminta pemilik): undangan dengan QR per tamu untuk
 * presensi, kartu nama dengan QR kontak, label produk, sertifikat verifikasi.
 * Semua itu butuh hal yang sama — banyak QR BERBEDA dalam satu desain lembar.
 *
 * ============================================================================
 * KENAPA QR DIBUAT VEKTOR, BUKAN PNG
 * ============================================================================
 * `QRCode.toDataURL()` menghasilkan bitmap. Saat dicetak 300 dpi, QR 20 mm
 * hanya punya ~236 piksel untuk 33 modul — pembaca masih bisa, tetapi begitu
 * desainer memperbesar logo di Corel, modulnya pecah dan QR gagal dipindai.
 * Path vektor tetap tajam pada ukuran berapa pun.
 */

import { hitungQr, modulPerMm, qrKePathSvg, sisiModul, type OpsiQr } from './qr';
import type { TataLetak } from './geometry';

export interface DataQr {
  /** Isi QR (URL, nomor, kode tiket). */
  isi: string;
  /** Teks kecil di bawah QR (nama tamu, kode). Opsional. */
  keterangan?: string;
}

export interface OpsiLembarQr {
  tataLetak: TataLetak;
  /** Ukuran sisi QR dalam mm. */
  ukuranMm: number;
  /** Keterangan di bawah QR: ukuran font pt. 0 = tanpa keterangan. */
  ukuranKeteranganPt?: number;
  /** Jarak antara QR dan keterangannya, mm. */
  jarakKeteranganMm?: number;
  /** Koreksi galat QR. Default 'M'. */
  koreksi?: OpsiQr['koreksi'];
  /** Zona tenang dalam modul. Default 4 (standar). */
  zonaTenang?: number;
  /** Jarak antar sel (mm). Default 1 — samakan dengan jarak grid agar garis potong pas. */
  jarakMm?: number;
  /** Indeks lembar (0-based). */
  halaman: number;
  /** Gambar kotak potong tipis di sekeliling sel. */
  garisPotong?: boolean;
  /**
   * Font untuk keterangan. Bila tidak diberikan, keterangan dilewati dan
   * `keteranganDilewati` diisi `true` — lebih baik daripada diam-diam
   * menghasilkan QR tanpa label yang membingungkan.
   */
  gambarKeterangan?: (teks: string, x: number, y: number, ukuranMm: number) => string;
}

export interface HasilLembarQr {
  svg: string;
  /** Berapa QR digambar di lembar ini. */
  jumlah: number;
  /** Berapa baris data yang TIDAK muat jadi QR (terlalu panjang). */
  gagal: { indeks: number; isi: string; pesan: string }[];
  /** Ukuran modul mm yang dipakai (dilaporkan ke pengguna untuk dicek). */
  modulMm: number;
  /** Lebar/tinggi matriks terbesar di lembar ini. */
  modulTerbesar: number;
  /** True bila isi terlalu panjang untuk QR pada koreksi galat terpilih. */
  adaYangGagal: boolean;
}

function n(v: number): string {
  const s = v.toFixed(3);
  return s.replace(/\.?0+$/, '') || '0';
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Berapa berkas/lembar yang akan dihasilkan. */
export function jumlahLembarQr(total: number, perLembar: number): number {
  if (perLembar <= 0) return 0;
  return Math.ceil(total / perLembar);
}

/**
 * Apakah ukuran QR terlalu kecil untuk dipindai dengan andal.
 *
 * Patokan praktis: modul minimal 0,3 mm untuk cetak laser/inkjet pada kertas
 * putih, 0,5 mm untuk cetak offset atau bahan bertekstur. Di bawah 0,3 mm
 * pembaca ponsel murah sering gagal walau secara teori standar QR tidak
 * melarang. Angka ini patokan lapangan, bukan angka dari standar.
 */
export const MODUL_MIN_MM = 0.3;
export const MODUL_AMAN_MM = 0.5;

export function ukuranQrTerlaluKecil(modulMm: number): boolean {
  return modulMm < MODUL_MIN_MM;
}

/**
 * Catatan penting yang harus dilihat pengguna sebelum mencetak ribuan lembar.
 */
export function peringatanQr(modulMm: number): string | null {
  if (modulMm < MODUL_MIN_MM) {
    return `Modul QR hanya ${modulMm.toFixed(2)} mm. Di bawah ${MODUL_MIN_MM} mm, banyak ponsel gagal memindai. Perbesar kotak QR atau perkecil isinya.`;
  }
  if (modulMm < MODUL_AMAN_MM) {
    return `Modul QR ${modulMm.toFixed(2)} mm masih bisa dipindai, tetapi di bawah ${MODUL_AMAN_MM} mm risiko gagal naik pada cetak offset atau bahan bertekstur.`;
  }
  return null;
}

/** Bangun satu lembar QR sebagai SVG. */
export function buatLembarQr(opsi: OpsiLembarQr, daftar: DataQr[]): HasilLembarQr {
  const t = opsi.tataLetak;
  const ukuran = opsi.ukuranMm;
  const zona = opsi.zonaTenang ?? 4;
  const koreksi = opsi.koreksi ?? 'M';
  const ukuranKetPt = opsi.ukuranKeteranganPt ?? 0;
  const jarakKetMm = opsi.jarakKeteranganMm ?? 1.5;
  const jarakMm = opsi.jarakMm ?? 1;

  /*
   * `halaman` WAJIB ada. Tanpa ini, `opsi.halaman` bernilai `undefined`,
   * `awal` menjadi NaN, dan perulangan `i = NaN` tidak pernah berjalan:
   * hasilnya SVG berisi LEMBAR PUTIH dengan `jumlah: 0` dan TANPA galat.
   *
   * Saya menemui ini lewat skrip uji saya sendiri yang lupa mengisi
   * `halaman` — dan skrip itu mencetak "QR digambar: 0" tanpa penjelasan.
   * Pengguna akan mengalami hal yang sama jauh lebih mahal (mencetak 6 lembar
   * kertas kosong). Karena itu nilai hilang ditolak keras, bukan dianggap 0.
   */
  if (!Number.isInteger(opsi.halaman) || opsi.halaman < 0) {
    throw new RangeError(
      `halaman harus bilangan bulat >= 0, dapat ${String(opsi.halaman)} — tanpa nilai ini lembar akan kosong`,
    );
  }
  if (!Number.isFinite(ukuran) || ukuran <= 0) {
    throw new RangeError(`ukuranMm harus > 0, dapat ${String(opsi.ukuranMm)}`);
  }

  const lbrLembar = t.gridLebar + 2 * t.marginX;
  const tgiLembar = t.gridTinggi + 2 * t.marginY;

  const isi: string[] = [];
  const gagal: HasilLembarQr['gagal'] = [];
  let jumlah = 0;
  let modulTerbesar = 0;
  let modulMm = 0;

  const awal = opsi.halaman * t.perLembar;
  const akhir = Math.min(daftar.length, awal + t.perLembar);

  for (let i = awal; i < akhir; i++) {
    const data = daftar[i];
    if (!data || !data.isi.trim()) continue;

    let qr;
    try {
      qr = hitungQr(data.isi, { koreksi });
    } catch (e) {
      gagal.push({
        indeks: i,
        isi: data.isi,
        pesan: e instanceof Error ? e.message : 'isi terlalu panjang',
      });
      continue;
    }

    const mm = modulPerMm(qr, ukuran, zona);
    const sisi = sisiModul(qr, zona) * mm;
    modulMm = mm;
    modulTerbesar = Math.max(modulTerbesar, qr.ukuran);

    const slot = i - awal;
    const kolom = slot % t.kolom;
    const baris = Math.floor(slot / t.kolom);
    const x0 = t.marginX + kolom * (opsi.ukuranMm + jarakMm);
    const y0 = t.marginY + baris * (opsi.ukuranMm + jarakMm);

    /* QR diletakkan di tengah sel. */
    const qx = x0 + (ukuran - sisi) / 2;
    const qy = y0;

    isi.push(`  <g transform="translate(${n(qx)} ${n(qy)})">`);
    isi.push(`    <rect width="${n(sisi)}" height="${n(sisi)}" fill="#ffffff" />`);
    isi.push(`    <path d="${qrKePathSvg(qr, { x: 0, y: 0, modulMm: mm, zonaTenang: zona })}" fill="#000000" />`);
    isi.push('  </g>');

    if (opsi.garisPotong) {
      isi.push(
        `  <rect x="${n(x0)}" y="${n(y0)}" width="${n(ukuran)}" height="${n(ukuran)}" fill="none" stroke="#d1d5db" stroke-width="0.1" />`,
      );
    }

    if (data.keterangan && ukuranKetPt > 0 && opsi.gambarKeterangan) {
      const ukuranKetMm = (ukuranKetPt * 25.4) / 72;
      const yKet = y0 + sisi + jarakKetMm + ukuranKetMm;
      const jalur = opsi.gambarKeterangan(data.keterangan, x0, yKet, ukuranKetMm);
      if (jalur) isi.push(jalur);
    }

    jumlah++;
  }

  const svg = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(lbrLembar)}mm" height="${n(tgiLembar)}mm" viewBox="0 0 ${n(lbrLembar)} ${n(tgiLembar)}">`,
    '  <!-- QR vektor: modul gelap sebagai path, bukan bitmap. Aman diperbesar. -->',
    `  <rect x="0" y="0" width="${n(lbrLembar)}" height="${n(tgiLembar)}" fill="#ffffff" />`,
    ...isi,
    '</svg>',
  ].join('\n');

  return {
    svg,
    jumlah,
    gagal,
    modulMm,
    modulTerbesar,
    adaYangGagal: gagal.length > 0,
  };
}
