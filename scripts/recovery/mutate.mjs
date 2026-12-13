// Uji mutasi yang aman untuk INTORMA.
//
// Kenapa ada berkas ini: pemulihan manual lewat perintah terpisah sudah
// berkali-kali gagal. Putaran mati di tengah, dan kode tertinggal tersabotase.
// Berkas ini memasang mutasi, menjalankan tes, dan MENGEMBALIKAN kode dalam
// satu proses — termasuk saat tesnya gagal, saat kena Ctrl+C, atau saat proses
// dibunuh. Bila proses mati dengan cara tak wajar (listrik, mesin dimatikan),
// scripts/recovery/restore-mutations.mjs tetap bisa memulihkan dari penanda.
//
// Pemakaian:
//   node scripts/recovery/mutate.mjs <berkas> <teks-asli> <teks-mutasi> [--test <berkas-test>]
//
// <teks-asli> harus persis (termasuk indentasi). Mutasi dipasang pada
// kemunculan pertama. Contoh konkretnya sengaja TIDAK ditulis di berkas ini:
// teks contoh itu akan dianggap penanda mutasi oleh skrip pemulihan, dan
// skrip ini dilaporkan "tersabotase".
//
// Hasil: exit 0 = mutasi MENGGIGIT (bagus, tes menangkapnya)
//        exit 1 = mutasi TIDAK menggigit (tes tidak membuktikan apa pun)
//        exit 2 = gagal memasang mutasi / berkas pulih / tidak bisa dipakai

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const WORD = 'MU' + 'TASI';
// Penanda bernomor ("// " + WORD + "-<n>: ...") agar cocok dengan pola yang
// dicari scripts/recovery/restore-mutations.mjs. Jangan menulis bentuk
// penandanya secara harfiah di berkas ini: skrip pemulihan akan menganggap
// skrip ini sendiri tersabotase (sudah terjadi, --check jadi exit 1).
const MARKER_TAG = '1';

const args = process.argv.slice(2);
const testFlag = args.indexOf('--test');
const testTarget = testFlag >= 0 ? args[testFlag + 1] : null;
const positional = testFlag >= 0 ? args.slice(0, testFlag) : args;

if (positional.length < 3) {
  console.error('pemakaian: node scripts/recovery/mutate.mjs <berkas> <teks-asli> <teks-mutasi> [--test <berkas-test>]');
  process.exit(2);
}

const [targetFile, original, replacement] = positional;
const abs = path.resolve(root, targetFile);
if (!fs.existsSync(abs)) {
  console.error(`berkas tidak ada: ${targetFile}`);
  process.exit(2);
}

const before = fs.readFileSync(abs, 'utf8');
const eol = before.includes('\r\n') ? '\r\n' : '\n';

// Penanda komentar ditulis tepat sebelum baris mutasi, agar pemulihan darurat
// bisa menemukannya walau proses ini mati mendadak.
const MARKER = `// ${WORD}-${MARKER_TAG}:`;
const mutated = `// ${WORD}-${MARKER_TAG}: uji mutasi aktif${eol}${replacement}`;

if (!before.includes(original)) {
  console.error('teks asli tidak ditemukan di berkas. Mutasi TIDAK dipasang.');
  console.error('Periksa spasi/CRLF. Petunjuk: teks harus persis, termasuk indentasi.');
  process.exit(2);
}

const after = before.replace(original, mutated);
if (after === before) {
  console.error('penggantian tidak mengubah apa pun. Mutasi TIDAK dipasang.');
  process.exit(2);
}

let restored = false;
function restore() {
  if (restored) return;
  restored = true;
  try {
    fs.writeFileSync(abs, before);
    console.log(`pulih: ${targetFile}`);
  } catch (err) {
    console.error(`GAGAL MEMULIHKAN ${targetFile}: ${err.message}`);
    console.error(`Pulihkan dengan: node scripts/recovery/restore-mutations.mjs`);
  }
}

process.on('SIGINT', () => { restore(); process.exit(130); });
process.on('SIGTERM', () => { restore(); process.exit(143); });
process.on('uncaughtException', (err) => { restore(); console.error(err); process.exit(2); });
process.on('exit', restore);

fs.writeFileSync(abs, after);
// Bukti mutasi benar-benar terpasang, bukan diasumsikan.
const check = fs.readFileSync(abs, 'utf8');
if (!check.includes(MARKER)) {
  console.error('mutasi tidak terpasang (penanda tidak ditemukan). Dibatalkan.');
  restore();
  process.exit(2);
}
console.log(`mutasi terpasang di ${targetFile}`);

const testArgs = testTarget ? ['--test', testTarget] : ['test'];
const run = spawnSync('npx', ['tsx', ...testArgs], { cwd: root, stdio: 'inherit', shell: true });
const testOk = run.status === 0;

restore();

if (testOk) {
  console.error(`\nMUTASI TIDAK MENGGIGIT: tes tetap lulus. Tes ini belum membuktikan apa pun.`);
  process.exit(1);
}
console.log(`\nMUTASI MENGGIGIT: tes gagal seperti seharusnya.`);
process.exit(0);
