/**
 * Jalankan satu mutasi dari berkas spesifikasi JSON.
 *
 * KENAPA ADA: meneruskan target yang mengandung CRLF lewat argumen baris
 * perintah kehilangan byte CR-nya, sehingga `apply-mutation.mjs` melaporkan
 * "pemakaian" atau "target tidak ditemukan" — bukan karena mutasinya salah,
 * tetapi karena targetnya rusak sebelum sampai. Ini sudah terjadi pada M57/M58.
 *
 * CARA KERJA — semua di SATU proses Node, tanpa argumen lewat shell sama sekali:
 *   1. Baca spesifikasi JSON (target & pengganti dibaca sebagai teks apa adanya).
 *   2. Pasang mutasi, tulis ke disk, baca ulang untuk memastikan benar berubah.
 *   3. Jalankan perintah uji sebagai proses anak (argumennya pendek dan aman).
 *   4. Pulihkan byte-identik di blok `finally`, apa pun hasilnya.
 *
 * Spesifikasi (`.mut-<id>.json`):
 *   { "berkas": "...", "cari": "...", "ganti": "...", "ket": "..." }
 *
 * Pemakaian:
 *   node scripts/recovery/run-mutation.mjs .mut-M57.json -- node --import tsx --test <berkas>
 *
 * Exit 0 = MUTASI MENGGIGIT (tes gagal saat kode dirusak) — berarti tesnya ada gunanya.
 * Exit 1 = TIDAK MENGGIGIT. Exit 2 = tidak bisa disimpulkan (pemasangan gagal).
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const [, , berkasSpes, ...sisa] = process.argv;
const pemisah = sisa.indexOf('--');

function gagal(pesan) {
  console.error(`TIDAK BISA DISIMPULKAN: ${pesan}`);
  process.exit(2);
}

if (!berkasSpes || pemisah < 0 || pemisah === sisa.length - 1) {
  gagal('pemakaian: run-mutation.mjs <spesifikasi.json> -- <perintah uji...>');
}
if (!fs.existsSync(berkasSpes)) gagal(`spesifikasi tidak ada: ${berkasSpes}`);

const spes = JSON.parse(fs.readFileSync(berkasSpes, 'utf8'));
const perintahUji = sisa.slice(pemisah + 1);

const id = path.basename(berkasSpes, '.json');
const asli = fs.readFileSync(spes.berkas);
const teksAsli = asli.toString('utf8');

/* BOM dilestarikan: `src/index.css` ber-BOM, dan pola tidak boleh terpengaruh. */
const adaBom = teksAsli.charCodeAt(0) === 0xfeff;
const isi = adaBom ? teksAsli.slice(1) : teksAsli;
const tulisUlang = (teks) => fs.writeFileSync(spes.berkas, (adaBom ? '\uFEFF' : '') + teks, 'utf8');

const jumlah = isi.split(spes.cari).length - 1;
if (jumlah !== 1) {
  gagal(
    `teks target ditemukan ${jumlah} kali di ${spes.berkas} (harus tepat 1).\n` +
      `  dicari: ${JSON.stringify(spes.cari.slice(0, 120))}`,
  );
}

try {
  tulisUlang(isi.replace(spes.cari, spes.ganti));
  const diDiskMentah = fs.readFileSync(spes.berkas, 'utf8');
  const diDisk = adaBom ? diDiskMentah.slice(1) : diDiskMentah;
  if (diDisk === isi) gagal('berkas tidak berubah di disk setelah ditulis.');
  if (!diDisk.includes(spes.ganti)) gagal('teks pengganti tidak ditemukan di disk setelah ditulis.');
  if (adaBom && diDiskMentah.charCodeAt(0) !== 0xfeff) gagal('BOM hilang saat menulis mutasi.');

  console.log(`[${id}] terpasang: ${spes.ket ?? ''}`);
  const hasil = spawnSync(perintahUji[0], perintahUji.slice(1), {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  const lulus = hasil.status === 0;
  console.log(
    lulus
      ? `[${id}] MUTASI TIDAK MENGGIGIT: tes tetap lulus saat kode dirusak (tes ini belum membuktikan apa pun).`
      : `[${id}] MUTASI MENGGIGIT: tes gagal seperti seharusnya.`,
  );
  process.exitCode = lulus ? 1 : 0;
} finally {
  fs.writeFileSync(spes.berkas, asli);
  const pulih = fs.readFileSync(spes.berkas);
  if (!pulih.equals(asli)) {
    console.error(`[${id}] GAGAL MEMULIHKAN ${spes.berkas}! Periksa git diff.`);
    process.exitCode = 2;
  } else {
    console.log(`[${id}] pulih: ${spes.berkas}`);
  }
}
