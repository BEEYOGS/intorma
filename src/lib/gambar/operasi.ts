/**
 * Operasi gambar untuk Alat Gambar: hapus latar, tingkatkan, dan mockup.
 *
 * Semua fungsi bekerja pada data piksel murni (`GambarRgba`), tanpa DOM dan
 * tanpa API luar. Halaman hanya menyiapkan canvas, memanggil fungsi ini, dan
 * menggambar hasilnya. Dengan begitu perilaku bisa diuji tanpa browser.
 *
 * Batas yang jujur: hapus latar di sini adalah pemotongan dari TEPI dengan
 * toleransi warna (cocok untuk latar polos: putih, hijau kroma, abu rata),
 * bukan deteksi objek berbasis model. Foto dengan latar ramai tetap butuh
 * layanan penghapus latar berbayar; hasil di sini akan dilaporkan apa adanya.
 */

export interface GambarRgba {
  width: number;
  height: number;
  /** RGBA, 4 byte per piksel, panjang = width * height * 4. */
  data: Uint8ClampedArray;
}

export function buatGambarKosong(width: number, height: number): GambarRgba {
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));
  return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
}

/** Warna rata (untuk mengisi latar mockup). */
export function isiWarna(gambar: GambarRgba, rgba: readonly [number, number, number, number]): GambarRgba {
  const { data } = gambar;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rgba[0];
    data[i + 1] = rgba[1];
    data[i + 2] = rgba[2];
    data[i + 3] = rgba[3];
  }
  return gambar;
}

function indeks(x: number, y: number, width: number): number {
  return (y * width + x) * 4;
}

/** Jarak warna ternormalisasi (0..1) antara dua piksel RGBA. */
export function jarakWarna(
  data: Uint8ClampedArray,
  i: number,
  j: number,
): number {
  const dr = data[i] - data[j];
  const dg = data[i + 1] - data[j + 1];
  const db = data[i + 2] - data[j + 2];
  const da = data[i + 3] - data[j + 3];
  return Math.sqrt(dr * dr + dg * dg + db * db + da * da) / (255 * 2);
}

/**
 * Hapus latar mulai dari tepi (flood fill 4-arah).
 *
 * Hanya wilayah yang TERHUBUNG ke tepi dan mirip warna tepinya yang dibuat
 * transparan. Ini penting: warna putih di tengah gambar (mis. baju putih)
 * tidak ikut terhapus karena tidak tersambung ke tepi.
 *
 * `toleransi` 0..1: 0 = hanya warna hampir persis, 1 = semua tersambung.
 */
export function hapusLatar(
  gambar: GambarRgba,
  opsi: { toleransi?: number; tepiLunak?: boolean } = {},
): { gambar: GambarRgba; terhapus: number } {
  const toleransi = Math.min(0.9, Math.max(0, opsi.toleransi ?? 0.18));
  const tepiLunak = opsi.tepiLunak ?? true;
  const { width, height, data } = gambar;
  const total = width * height;
  if (total === 0) return { gambar, terhapus: 0 };

  // Warna acuan: rata-rata piksel pada keempat tepi yang belum transparan.
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;
  let n = 0;
  const tambah = (x: number, y: number) => {
    const i = indeks(x, y, width);
    if (data[i + 3] === 0) return;
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
    a += data[i + 3];
    n++;
  };
  for (let x = 0; x < width; x++) {
    tambah(x, 0);
    tambah(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    tambah(0, y);
    tambah(width - 1, y);
  }
  if (n === 0) return { gambar, terhapus: 0 };
  const acuan = new Uint8ClampedArray([r / n, g / n, b / n, a / n]);

  const cocok = (x: number, y: number): boolean => {
    const i = indeks(x, y, width);
    if (data[i + 3] === 0) return false;
    let jarak = 0;
    for (let c = 0; c < 4; c++) {
      const d = data[i + c] - acuan[c];
      jarak += d * d;
    }
    return Math.sqrt(jarak) / (255 * 2) <= toleransi;
  };

  const dikunjungi = new Uint8Array(total);
  const antre = new Int32Array(total);
  let kepala = 0;
  let ekor = 0;
  const dorong = (x: number, y: number) => {
    const p = y * width + x;
    if (dikunjungi[p]) return;
    if (!cocok(x, y)) return;
    dikunjungi[p] = 1;
    antre[ekor++] = p;
  };
  for (let x = 0; x < width; x++) {
    dorong(x, 0);
    dorong(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    dorong(0, y);
    dorong(width - 1, y);
  }

  let terhapus = 0;
  while (kepala < ekor) {
    const p = antre[kepala++];
    const x = p % width;
    const y = (p - x) / width;
    const i = p * 4;
    if (tepiLunak) {
      // Alfa berkurang bertahap agar tepi objek tidak bergerigi keras.
      data[i + 3] = Math.round(data[i + 3] * 0.15);
    } else {
      data[i + 3] = 0;
    }
    terhapus++;
    if (x > 0) dorong(x - 1, y);
    if (x + 1 < width) dorong(x + 1, y);
    if (y > 0) dorong(x, y - 1);
    if (y + 1 < height) dorong(x, y + 1);
  }
  return { gambar, terhapus };
}

/** Histogram kecerahan satu kanal. */
function histogram(data: Uint8ClampedArray, kanal: number, langkah = 4): number[] {
  const hist = new Array<number>(256).fill(0);
  for (let i = kanal; i < data.length; i += langkah) hist[data[i]]++;
  return hist;
}

/**
 * Rentang kecerahan yang benar-benar dipakai (persentil bawah/atas),
 * mengabaikan piksel transparan.
 */
export function rentangKecerahan(
  gambar: GambarRgba,
  potongPersen = 0.005,
): { min: number; max: number } {
  const { data } = gambar;
  const hist = new Array<number>(256).fill(0);
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const luma = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    hist[luma]++;
    total++;
  }
  if (total === 0) return { min: 0, max: 255 };
  const batas = Math.floor(total * Math.min(0.4, Math.max(0, potongPersen)));
  let min = 0;
  let max = 255;
  let akumulasi = 0;
  for (let v = 0; v < 256; v++) {
    akumulasi += hist[v];
    if (akumulasi > batas) {
      min = v;
      break;
    }
  }
  akumulasi = 0;
  for (let v = 255; v >= 0; v--) {
    akumulasi += hist[v];
    if (akumulasi > batas) {
      max = v;
      break;
    }
  }
  if (max <= min) return { min: 0, max: 255 };
  return { min, max };
}

/**
 * Tingkatkan gambar: regangkan rentang kecerahan (auto-level) lalu
 * pertajam dengan unsharp mask sederhana.
 *
 * `kekuatan` 0..1 mengatur seberapa kuat peregangan diterapkan.
 */
export function tingkatkan(
  gambar: GambarRgba,
  opsi: { kekuatan?: number; tajam?: number } = {},
): GambarRgba {
  const kekuatan = Math.min(1, Math.max(0, opsi.kekuatan ?? 1));
  const tajam = Math.min(1, Math.max(0, opsi.tajam ?? 0.35));
  const { width, height, data } = gambar;
  const { min, max } = rentangKecerahan(gambar);
  const rentang = max - min || 1;

  // Auto-level per kanal RGB, alfa dipertahankan.
  const asli = new Uint8ClampedArray(data);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    for (let c = 0; c < 3; c++) {
      const ternormal = (asli[i + c] - min) / rentang;
      const level = Math.min(255, Math.max(0, ternormal * 255));
      data[i + c] = asli[i + c] + (level - asli[i + c]) * kekuatan;
    }
  }

  if (tajam > 0 && width >= 3 && height >= 3) {
    // Unsharp mask: hasil = asli + tajam * (asli - blur 3x3).
    const hasil = new Uint8ClampedArray(data);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = indeks(x, y, width);
        if (data[i + 3] === 0) continue;
        for (let c = 0; c < 3; c++) {
          let jumlah = 0;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              jumlah += data[indeks(x + dx, y + dy, width) + c];
            }
          }
          const blur = jumlah / 9;
          hasil[i + c] = data[i + c] + (data[i + c] - blur) * tajam * 2;
        }
      }
    }
    data.set(hasil);
  }
  return gambar;
}

/**
 * Tempel `gambar` ke latar mockup: kanvas berwarna, bayangan lembut di bawah
 * objek, dan margin proporsional.
 *
 * `skala` 0..1 mengatur seberapa besar gambar mengisi kanvas.
 */
export function mockup(
  gambar: GambarRgba,
  opsi: {
    lebarKanvas?: number;
    tinggiKanvas?: number;
    latar?: readonly [number, number, number, number];
    marginPersen?: number;
    bayangan?: boolean;
  } = {},
): GambarRgba {
  const margin = Math.min(0.4, Math.max(0, opsi.marginPersen ?? 0.08));
  const lebarKanvas = Math.max(
    gambar.width,
    Math.floor(opsi.lebarKanvas ?? gambar.width * (1 + margin * 2)),
  );
  const tinggiKanvas = Math.max(
    gambar.height,
    Math.floor(opsi.tinggiKanvas ?? gambar.height * (1 + margin * 2)),
  );
  const hasil = buatGambarKosong(lebarKanvas, tinggiKanvas);
  isiWarna(hasil, opsi.latar ?? [245, 245, 245, 255]);

  const offsetX = Math.floor((lebarKanvas - gambar.width) / 2);
  const offsetY = Math.floor((tinggiKanvas - gambar.height) / 2);
  const { data } = hasil;

  // Bayangan lembut: salinan gelap yang digeser ke bawah, hanya di area gambar.
  if (opsi.bayangan ?? true) {
    const geser = Math.max(2, Math.round(gambar.height * 0.02));
    for (let y = 0; y < gambar.height; y++) {
      for (let x = 0; x < gambar.width; x++) {
        const si = indeks(x, y, gambar.width);
        if (gambar.data[si + 3] < 16) continue;
        const tx = offsetX + x;
        const ty = offsetY + y + geser;
        if (tx < 0 || ty < 0 || tx >= lebarKanvas || ty >= tinggiKanvas) continue;
        const ti = indeks(tx, ty, lebarKanvas);
        for (let c = 0; c < 3; c++) data[ti + c] = Math.round(data[ti + c] * 0.8);
      }
    }
  }

  // Tempel gambar di atas latar (alpha blending sederhana).
  for (let y = 0; y < gambar.height; y++) {
    for (let x = 0; x < gambar.width; x++) {
      const si = indeks(x, y, gambar.width);
      const alfa = gambar.data[si + 3] / 255;
      if (alfa === 0) continue;
      const tx = offsetX + x;
      const ty = offsetY + y;
      if (tx < 0 || ty < 0 || tx >= lebarKanvas || ty >= tinggiKanvas) continue;
      const ti = indeks(tx, ty, lebarKanvas);
      for (let c = 0; c < 3; c++) {
        data[ti + c] = Math.round(gambar.data[si + c] * alfa + data[ti + c] * (1 - alfa));
      }
      data[ti + 3] = 255;
    }
  }
  return hasil;
}

/** Ubah ukuran (piksel tetangga terdekat) — cukup untuk pratinjau cepat. */
export function ubahUkuran(gambar: GambarRgba, lebarBaru: number, tinggiBaru: number): GambarRgba {
  const w = Math.max(1, Math.floor(lebarBaru));
  const h = Math.max(1, Math.floor(tinggiBaru));
  const hasil = buatGambarKosong(w, h);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(gambar.height - 1, Math.floor((y * gambar.height) / h));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(gambar.width - 1, Math.floor((x * gambar.width) / w));
      const si = indeks(sx, sy, gambar.width);
      const ti = indeks(x, y, w);
      hasil.data[ti] = gambar.data[si];
      hasil.data[ti + 1] = gambar.data[si + 1];
      hasil.data[ti + 2] = gambar.data[si + 2];
      hasil.data[ti + 3] = gambar.data[si + 3];
    }
  }
  return hasil;
}

/** Ringkasan statistik untuk ditampilkan ke pengguna. */
export function ringkasGambar(gambar: GambarRgba): {
  lebar: number;
  tinggi: number;
  pikselTembus: number;
  persenTembus: number;
  rataWarna: { r: number; g: number; b: number };
} {
  const { data } = gambar;
  let tembus = 0;
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) {
      tembus++;
      continue;
    }
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
    n++;
  }
  const total = gambar.width * gambar.height;
  return {
    lebar: gambar.width,
    tinggi: gambar.height,
    pikselTembus: tembus,
    persenTembus: total ? Math.round((tembus / total) * 100) : 0,
    rataWarna: {
      r: n ? Math.round(r / n) : 0,
      g: n ? Math.round(g / n) : 0,
      b: n ? Math.round(b / n) : 0,
    },
  };
}
