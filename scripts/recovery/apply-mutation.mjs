/**
 * Pasang sabotase (mutasi) pada satu berkas, lalu kembalikan hasilnya.
 *
 * KENAPA ADA — kegagalan nyata yang terjadi di sesi ini, bukan teori:
 *
 * Saya memasang mutasi dengan `Set-Content` / `fs.writeFileSync` dari PowerShell
 * dan melaporkan "MUTASI TERPASANG" berdasarkan `berubah: true` dari
 * perbandingan string di dalam proses Node. Tetapi berkas yang ditulis dengan
 * `Set-Content -Encoding UTF8` mendapat BOM di depannya, dan pola teks target
 * yang saya cari (mis. `  return digits.replace(...)`) tidak pernah cocok
 * karena BOM menggeser isi berkas. Beberapa mutasi dilaporkan terpasang padahal
 * berkasnya tidak berubah sama sekali, sehingga "tes tetap lulus" saya artikan
 * sebagai "mutasi tidak menggigit" — padahal mutasinya tidak pernah ada.
 *
 * Skrip ini menolak menyimpulkan apa pun sebelum memastikan:
 *   1. teks target DITEMUKAN tepat satu kali,
 *   2. berkas benar-benar BERUBAH di disk (dibaca ulang, bukan dari memori),
 *   3. mutasi BERHASIL dipulihkan ke kondisi semula (byte-identik),
 *   4. tidak ada BOM yang tertinggal.
 *
 * Pemakaian:
 *   node scripts/recovery/apply-mutation.mjs <berkas> <cari> <ganti> -- <perintah uji>
 *
 * Exit 0 bila mutasi terpasang, tes GAGAL (menggigit). Exit 1 bila tes tetap
 * lulus. Exit 2 bila mutasi tidak dapat dipasang/dipulihkan dengan benar.
 *
 * JEBAKAN KEDUA yang juga sudah menipu saya: pemanggilan dari PowerShell
 * kehilangan tanda kutip tunggal. Argumen `'$1 '` sampai ke Node tanpa kutip,
 * sehingga pola tidak cocok. Bila target Anda mengandung kutip atau `$`,
 * JANGAN lewatkan sebagai argumen baris perintah — tulis skrip kecil yang
 * membaca/menyusun targetnya sendiri, lalu pakai pola yang sama di sini.
 *
 * JEBAKAN KETIGA: teks target yang sama sering muncul di komentar kepala berkas
 * dan di kode. Mutasi akan mengganti kemunculan PERTAMA (komentar) sehingga
 * kode tidak berubah. Skrip ini menolak bila kemunculannya bukan tepat satu;
 * sertakan baris sebelumnya sebagai konteks agar target unik.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const [, , berkasArg, cariArg, gantiArg, ...sisa] = process.argv;

/*
 * Sumber argumen alternatif: `run-mutation.mjs` mengisi `globalThis.__MUTASI_ARGV__`
 * agar target yang mengandung CR tidak perlu melewati batas proses Windows
 * (di sana CR dibalik dan hilang). Argumen baris perintah tetap yang utama.
 */
const dariModul = berkasArg === undefined ? globalThis.__MUTASI_ARGV__ : null;
const [berkas, cari, ganti, ...argvSisa] = dariModul ?? [berkasArg, cariArg, gantiArg, ...sisa];
const pemisah = argvSisa.indexOf('--');
const perintahUji = pemisah >= 0 ? argvSisa.slice(pemisah + 1) : [];

function gagal(pesan) {
  console.error(`TIDAK BISA DISIMPULKAN: ${pesan}`);
  process.exit(2);
}

if (!berkas || !cari || !ganti || perintahUji.length === 0) {
  gagal('pemakaian: apply-mutation.mjs <berkas> <cari> <ganti> -- <perintah uji...>');
}
if (!fs.existsSync(berkas)) gagal(`berkas tidak ada: ${berkas}`);

const asli = fs.readFileSync(berkas);
const teksAsli = asli.toString('utf8');

/*
 * BOM tidak lagi memblokir mutasi: pola dicocokkan pada isi TANPA BOM, lalu BOM
 * disisipkan kembali saat menulis. Berkas BOM sebelumnya ditolak mentah-mentah,
 * sehingga mutasi pada `src/index.css` (ber-BOM) tidak pernah bisa dijalankan —
 * itu membuat dua perbaikan kontras tidak pernah dibuktikan menggigit.
 */
const adaBom = teksAsli.charCodeAt(0) === 0xfeff;
const isi = adaBom ? teksAsli.slice(1) : teksAsli;
const tulisUlang = (teks) => fs.writeFileSync(berkas, (adaBom ? '\uFEFF' : '') + teks, 'utf8');

// (1) Teks target harus ada TEPAT satu kali.
const jumlah = isi.split(cari).length - 1;
if (jumlah !== 1) {
  gagal(
    `teks target ditemukan ${jumlah} kali di ${berkas} (harus tepat 1).\n` +
      `  dicari: ${JSON.stringify(cari.slice(0, 120))}`,
  );
}

const teksMutasi = isi.replace(cari, ganti);

try {
  // (2) Tulis, lalu BACA ULANG dari disk.
  tulisUlang(teksMutasi);
  const diDiskMentah = fs.readFileSync(berkas, 'utf8');
  const diDisk = adaBom ? diDiskMentah.slice(1) : diDiskMentah;
  if (diDisk === isi) gagal('berkas tidak berubah di disk setelah ditulis.');
  if (!diDisk.includes(ganti)) gagal('teks pengganti tidak ditemukan di disk setelah ditulis.');
  if (fs.readFileSync(berkas)[0] === 0xef && !adaBom) gagal('penulisan menambahkan BOM.');
  if (adaBom && diDiskMentah.charCodeAt(0) !== 0xfeff) gagal('BOM hilang saat menulis mutasi.');

  // (3) Jalankan perintah uji pada keadaan termutasi.
  const hasil = spawnSync(perintahUji[0], perintahUji.slice(1), {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  const lulus = hasil.status === 0;
  console.log(
    lulus
      ? 'MUTASI TIDAK MENGGIGIT: tes tetap lulus saat kode dirusak (tes ini belum membuktikan apa pun).'
      : 'MUTASI MENGGIGIT: tes gagal seperti seharusnya.',
  );
  process.exitCode = lulus ? 1 : 0;
} finally {
  // (4) Pulihkan dan pastikan byte-identik.
  fs.writeFileSync(berkas, asli);
  const pulih = fs.readFileSync(berkas);
  if (!pulih.equals(asli)) {
    console.error(`GAGAL MEMULIHKAN ${berkas}! Periksa dengan git diff.`);
    process.exitCode = 2;
  } else {
    console.log(`pulih: ${berkas}`);
  }
}
