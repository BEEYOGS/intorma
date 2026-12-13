// Pemulihan otomatis untuk pengawas otonom (scripts/autopilot.mjs).
// Dipakai bila putaran agen berhenti karena kuota model habis DI TENGAH uji
// mutasi. Uji mutasi sengaja merusak kode untuk membuktikan tes menangkapnya;
// kalau prosesnya mati sebelum kode dikembalikan, repo tertinggal dalam
// keadaan SABOTASE. Ini bukan bug kecil: penjaga keamanan yang terhapus dan
// tidak pulih bisa ter-commit dan ter-deploy.
//
// Prinsip: hanya memulihkan hal yang BUATAN KITA SENDIRI, yaitu penanda
// mutasi yang kita tulis (baris berkomentar berisi kata MUTASI). Tidak
// menyentuh perubahan lain, tidak memakai git reset.
//
// Pemakaian: node scripts/recovery/restore-mutations.mjs [--check]
//   --check  hanya memeriksa, exit 1 bila masih ada sisa mutasi.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// Kata penanda disusun dari potongan agar berkas ini tidak cocok dengan
// polanya sendiri (dan dengan skrip pengawas yang menyebutnya).
const WORD = 'MU' + 'TASI';
const MARKER = new RegExp(`//\\s*${WORD}-\\d+`);
const MARKER_LINE = new RegExp(`^[ \\t]*//\\s*${WORD}-\\d+:[^\\n]*\\r?\\n?`, 'gm');
const MARKER_GENERIC = new RegExp(`^[ \\t]*//\\s*${WORD}-\\d+:`, 'm');

/** Lokasi yang boleh dipulihkan, beserta teks penggantinya. */
const KNOWN = [
  {
    file: 'server/routes/chat.ts',
    // Penjaga kepemilikan lampiran lampiran chat. Tanpa ini, pelanggan bisa
    // melampirkan berkas milik nomor lain ke percakapan sendiri.
    marker: '// ' + WORD + '-1: pemeriksaan kepemilikan dihapus',
    restore: [
      '      if (',
      "        caller.role === 'customer' &&",
      "        normalizeWA(String(upload.owner_wa ?? '')) !== caller.ref",
      '      ) {',
      "        return forbidden(res, 'Lampiran hanya boleh berkas milik nomor WhatsApp Anda.');",
      '      }',
    ],
  },
];

const checkOnly = process.argv.includes('--check');
const dirs = ['server', 'src', 'scripts', 'db'];
let leftovers = 0;
let restored = 0;

for (const dir of dirs) {
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs)) continue;
  for (const rel of walk(abs)) {
    const text = fs.readFileSync(rel, 'utf8');
    if (!MARKER.test(text)) continue;
    leftovers += 1;
    const short = path.relative(root, rel);
    const known = KNOWN.find((entry) => entry.file === short.split(path.sep).join('/'));
    if (checkOnly) {
      console.log(`SISA ${WORD}: ${short}`);
      continue;
    }
    if (known && text.includes(known.marker)) {
      const eol = text.includes('\r\n') ? '\r\n' : '\n';
      fs.writeFileSync(rel, text.replace(known.marker, known.restore.join(eol)));
      console.log(`dipulihkan (blok dikenal): ${short}`);
      restored += 1;
      continue;
    }
    // Penanda generik `MUTASI-N: ...` dari scripts/recovery/mutate.mjs: baris
    // penanda ditulis TEPAT SEBELUM baris hasil mutasi, jadi membuang baris
    // penanda saja tidak memulihkan apa pun — kodenya masih tersabotase.
    if (MARKER_GENERIC.test(text)) {
      console.log(`PERLU TANGAN MANUSIA: ${short} memuat penanda generik; pulihkan baris di bawahnya`);
      continue;
    }
    console.log(`PERLU TANGAN MANUSIA: penanda mutasi di ${short} tidak dikenali`);
  }
}

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      yield* walk(abs);
    } else if (/\.(ts|tsx|mjs|cjs|js|sql)$/.test(entry.name)) {
      yield abs;
    }
  }
}

if (checkOnly) {
  console.log(leftovers ? `\n${leftovers} sisa mutasi ditemukan.` : 'tidak ada sisa mutasi.');
  process.exit(leftovers ? 1 : 0);
}
if (leftovers === 0) console.log(`tidak ada sisa ${WORD}.`);
else console.log(`\nsisa ${leftovers}, dipulihkan ${restored}.`);
