/**
 * Generator QR untuk alat produksi (kartu nama, sertifikat, undangan, label).
 *
 * ============================================================================
 * KENAPA MENULIS SENDIRI ALIH-ALIH MEMAKAI `qrcode` DI SETIAP TEMPAT
 * ============================================================================
 * Pustaka `qrcode` menghasilkan PNG/data-URL — bitmap. Untuk cetak itu buruk:
 * QR menjadi pecahan piksel, dan pencetak tidak bisa memperbesar tanpa blur.
 *
 * Modul ini memakai `qrcode` HANYA untuk menghitung matriks modulnya
 * (`QRCode.create`), lalu menggambarnya sebagai VEKTOR. Hasilnya:
 *   - SVG: `<rect>` per modul, tidak ada bitmap sama sekali.
 *   - PDF: `drawRectangle` per modul (lihat `ekspor-pdf` bila dipakai nanti).
 *   - Keduanya bisa diperbesar tanpa batas tanpa pecah.
 *
 * Modul gelap digambar sebagai kotak dengan ukuran bulat ke BAWAH (bukan
 * pecahan): printer 300 dpi tidak bisa mencetak setengah piksel, dan
 * pembulatan ke bawah menjamin modul tidak pernah menyatu/menutup modul
 * terang di sebelahnya (quiet zone tetap utuh).
 */

import QRCode from 'qrcode';

/** Matriks QR: `true` = modul gelap. */
export interface MatriksQr {
  /** Ukuran modul (matriks selalu persegi). */
  ukuran: number;
  /** `modul[y][x]`. */
  modul: boolean[][];
  /** Versi QR (1..40), untuk diagnosa. */
  versi: number;
  /** Tingkat koreksi galat yang benar-benar dipakai. */
  koreksi: 'L' | 'M' | 'Q' | 'H';
}

export interface OpsiQr {
  /** Tingkat koreksi galat. Default 'M' (≈15% rusak masih terbaca). */
  koreksi?: 'L' | 'M' | 'Q' | 'H';
  /** Lebar zona tenang dalam modul. Standar QR minimal 4. Default 4. */
  zonaTenang?: number;
}

/**
 * Hitung matriks modul QR dari sebuah teks.
 *
 * Melempar galat bila teks terlalu panjang untuk satu QR — pemanggil wajib
 * menangkapnya, karena data massal (452 nama) bisa melewati batas bila
 * pengguna memilih koreksi galat H dan QR kecil.
 */
export function hitungQr(teks: string, opsi: OpsiQr = {}): MatriksQr {
  const koreksi = opsi.koreksi ?? 'M';
  /* `QRCode.create` adalah API internal yang stabil (dipakai sendiri oleh
     `toString`/`toDataURL` di pustaka yang sama). */
  const qr = QRCode.create(teks, { errorCorrectionLevel: koreksi });
  const size = qr.modules.size;
  const data: Uint8Array = qr.modules.data;
  const modul: boolean[][] = [];
  for (let y = 0; y < size; y++) {
    const baris: boolean[] = [];
    for (let x = 0; x < size; x++) baris.push(Boolean(data[y * size + x]));
    modul.push(baris);
  }
  return { ukuran: size, modul, versi: qr.version, koreksi };
}

/** Sisi n×n matriks termasuk zona tenang, dalam satuan modul. */
export function sisiModul(qr: MatriksQr, zonaTenang = 4): number {
  return qr.ukuran + 2 * zonaTenang;
}

/**
 * Berapa mm per modul agar QR pas pada kotak tertentu.
 *
 * Dibulatkan ke BAWAH ke 1/10 mm supaya printer bisa mereproduksinya. Bila
 * hasilnya di bawah 0,3 mm (≈ batas pembaca QR bertinta murah), QR akan
 * terlihatcempreng — pemanggil harus memperkecil zona tenang atau teksnya,
 * bukan memaksa.
 */
export function modulPerMm(qr: MatriksQr, kotakMm: number, zonaTenang = 4): number {
  const n = sisiModul(qr, zonaTenang);
  const mm = kotakMm / n;
  return Math.floor(mm * 10) / 10;
}

/**
 * SVG QR sebagai elemen `<path>` tunggal.
 *
 * Satu `<path>` alih-alih ratusan `<rect>`: berkas jauh lebih kecil dan
 * CorelDRAW memperlakukannya sebagai satu objek yang mudah diposisikan,
 * bukan ratusan kotak yang harus dipilih satu per satu.
 *
 * Modul yang berdampingan digabung menjadi jalur horizontal (run), lalu
 * setiap run menjadi kotak `M x y h w v 1 h -w z` — pola yang sama dipakai
 * SVG QR optimal lainnya.
 */
export function qrKePathSvg(qr: MatriksQr, op: { x: number; y: number; modulMm: number; zonaTenang?: number }): string {
  const zona = op.zonaTenang ?? 4;
  const sisi = op.modulMm;
  const bagian: string[] = [];

  for (let y = 0; y < qr.ukuran; y++) {
    let x = 0;
    while (x < qr.ukuran) {
      if (!qr.modul[y][x]) {
        x++;
        continue;
      }
      const mulai = x;
      while (x < qr.ukuran && qr.modul[y][x]) x++;
      const lebarModul = x - mulai;
      /* Nol berlebih dibuang: berkas QR jadi jauh lebih kecil. */
      const mx = +(op.x + (mulai + zona) * sisi).toFixed(3);
      const my = +(op.y + (y + zona) * sisi).toFixed(3);
      const mw = +(lebarModul * sisi).toFixed(3);
      bagian.push(`M${mx} ${my}h${mw}v${+sisi.toFixed(3)}h${-mw}z`);
    }
  }
  return bagian.join('');
}

/** Jumlah modul gelap — dipakai tes untuk memastikan matriks tidak kosong. */
export function jumlahModulGelap(qr: MatriksQr): number {
  let n = 0;
  for (const baris of qr.modul) for (const m of baris) if (m) n++;
  return n;
}

/**
 * Apakah teks bisa dijadikan QR pada tingkat koreksi tertentu.
 *
 * Dipakai UI sebelum ekspor massal, supaya pengguna tidak baru tahu ada yang
 * gagal setelah menunggu 452 nama diproses.
 */
export function bisaJadiQr(teks: string, koreksi: 'L' | 'M' | 'Q' | 'H' = 'M'): boolean {
  try {
    hitungQr(teks, { koreksi });
    return true;
  } catch {
    return false;
  }
}
