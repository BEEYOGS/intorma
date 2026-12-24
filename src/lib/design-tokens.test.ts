import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

// Tes ini menjaga dua cacat UI yang TIDAK terlihat oleh 377 tes perilaku,
// karena keduanya hanya soal angka warna dan ruang piksel:
//
// 1. Hover tak terasa. `--surface-hover` bernilai #f4f4f5 di mode terang,
//    sama persis dengan `--bg-subtle`. Akibatnya `.btn-ghost` di dalam kartu
//    dan footer memberi kontras 1.00:1 saat di-hover — mata tidak melihat
//    apa pun berubah, walau kelas `hover:`-nya ada.
// 2. Nama bulan terpotong. Lebar tetap 100px menyisakan ~54px untuk teks,
//    sedangkan "September" butuh 62px.
//
// Tes membaca nilai token langsung dari CSS: kalau ada yang mengembalikan
// nilai lama, tes ini gagal. Bukan pengganti pemeriksaan di browser, tetapi
// penjaga agar regresinya tidak masuk tanpa ketahuan.

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const cssSource = fs.readFileSync(path.join(root, 'src', 'index.css'), 'utf8');
const calendarSource = fs.readFileSync(
  path.join(root, 'src', 'components', 'ui', 'GeistCalendar.tsx'),
  'utf8',
);

/** Ambil blok `html.dark { ... }` atau `:root { ... }` pertama. */
function tokenBlock(selector: string): string {
  const start = cssSource.indexOf(`${selector} {`);
  assert.ok(start >= 0, `blok ${selector} harus ada di index.css`);
  const end = cssSource.indexOf('}', start);
  assert.ok(end > start, `blok ${selector} harus ditutup`);
  return cssSource.slice(start, end);
}

function hexToken(block: string, name: string): string {
  const match = block.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`));
  assert.ok(match, `token ${name} harus berupa warna hex tunggal`);
  return match[1].toLowerCase();
}

/** Rasio kontras WCAG 2.x antara dua warna hex. */
function contrastRatio(a: string, b: string): number {
  const luminance = (hex: string) => {
    const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const linear = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  };
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

for (const [theme, selector] of [
  ['terang', ':root'],
  ['gelap', 'html.dark'],
] as const) {
  test(`warna hover terlihat di mode ${theme}, di atas --bg maupun --bg-subtle`, () => {
    const block = tokenBlock(selector);
    const hover = hexToken(block, '--surface-hover');
    const bg = hexToken(block, '--bg');
    const bgSubtle = hexToken(block, '--bg-subtle');

    // Ambang 1.1 dipilih karena 1.00–1.05 adalah "tidak terasa" (nilai lama
    // mode terang persis 1.00 terhadap --bg-subtle), sementara 1.1 ke atas
    // masih terlihat sebagai perubahan tanpa mengganggu.
    assert.ok(
      contrastRatio(hover, bg) >= 1.1,
      `--surface-hover ${hover} terlalu mirip --bg ${bg} (rasio ${contrastRatio(hover, bg).toFixed(2)})`,
    );
    assert.ok(
      contrastRatio(hover, bgSubtle) >= 1.1,
      `--surface-hover ${hover} tidak terlihat di atas --bg-subtle ${bgSubtle} (rasio ${contrastRatio(hover, bgSubtle).toFixed(2)})`,
    );
  });
}

test('efek hover punya pasangan :focus-visible agar pengguna keyboard melihat hal yang sama', () => {
  // Tanpa ini, 268 kelas `hover:` di TSX hanya hidup untuk pengguna mouse.
  //
  // JANGAN memakai `cssSource.includes(selector)`: `.chip:focus-visible`
  // muncul di dua blok berbeda, jadi menghapus salah satunya tetap membuat
  // tes lulus (terbukti saat uji mutasi M15 — "TIDAK MENGGIGIT"). Yang diuji
  // adalah DEKLARASI aturannya beserta isi bloknya, bukan sekadar namanya.
  const focusBlocks: string[] = cssSource.match(/[^{}]*:focus-visible[^{}]*\{[^}]*\}/g) ?? [];
  assert.ok(focusBlocks.length > 0, 'harus ada aturan :focus-visible');

  const withSelector = (selector: string) =>
    focusBlocks.filter((block) => block.slice(0, block.indexOf('{')).includes(selector));

  // 1. Cincin fokus yang lebih lebar untuk kontrol kecil (target 44px).
  const offsetBlock = withSelector('.chip:focus-visible').find((block) =>
    /outline-offset:\s*3px/.test(block),
  );
  assert.ok(
    offsetBlock,
    '.chip:focus-visible harus ada di blok yang menyetel outline-offset 3px',
  );

  // 2. Latar hover juga dipakai saat fokus, supaya keyboard melihat hal sama.
  const backgroundBlock = withSelector('.btn-ghost:focus-visible').find((block) =>
    /background:\s*var\(--surface-hover\)/.test(block),
  );
  assert.ok(
    backgroundBlock,
    '.btn-ghost:focus-visible harus menerapkan background --surface-hover',
  );

  // 3. Tautan bergaris memberi warna aksen saat fokus, bukan hanya saat hover.
  const underlineBlock = cssSource.match(/\.link-underline:focus-visible\s*\{[^}]*\}/)?.[0];
  assert.ok(underlineBlock, '.link-underline:focus-visible harus didefinisikan');
  assert.match(
    underlineBlock,
    /text-decoration-color:\s*var\(--accent\)/,
    '.link-underline:focus-visible harus menyetel text-decoration-color',
  );

  assert.match(
    cssSource,
    /prefers-reduced-motion: reduce/,
    'animasi harus diredupkan saat pengguna meminta gerak minimum',
  );
});

test('dropdown bulan dan tahun tidak memotong nama bulan terpanjang', () => {
  // "September" = 62px teks + 20px padding horizontal + ~16px chevron.
  const monthStart = calendarSource.indexOf('aria-label="Pilih bulan"');
  assert.ok(monthStart >= 0, 'harus ada dropdown bulan');

  // Ambil kelas milik dropdown BULAN saja (jendela dibatasi hingga baris
  // `onValueChange` penutup), supaya kelas flex di tempat lain tidak membuat
  // tes ini lulus palsu.
  const window = calendarSource.slice(monthStart, monthStart + 400);
  const className = window.match(/className="([^"]*)"/)?.[1];
  assert.ok(className, 'dropdown bulan harus punya className');

  assert.ok(
    !/w-\[(?:[0-8]\d|9[0-7])px\]/.test(className),
    `lebar tetap kurang dari 98px akan memotong "September" (didapat: ${className})`,
  );
  const minWidth = className.match(/min-w-\[(\d+)px\]/)?.[1];
  assert.ok(
    minWidth && Number(minWidth) >= 98,
    `dropdown bulan harus punya min-w minimal 98px agar "September" utuh (didapat: ${minWidth})`,
  );

  // Di 320px baris hanya menyisakan 98px untuk dua dropdown, jadi barisnya
  // WAJIB boleh membungkus. Kelasnya ada di pembungkus baris, bukan di
  // dropdown. Mencari `<div` terakhir sebelum `aria-label` SALAH: itu
  // menemukan pembungkus dropdown, bukan barisnya. Jadi baris dicari lewat
  // kelas khasnya, dan wajib berada SEBELUM dropdown bulan.
  const rowMatch = calendarSource.match(
    /<div className="([^"]*flex-wrap items-center justify-between gap-x-[^"]*)"/,
  );
  assert.ok(rowMatch, 'baris navigasi bulan/tahun harus ada');
  assert.ok(
    rowMatch.index !== undefined && rowMatch.index < monthStart,
    'baris pembungkus harus berada sebelum dropdown bulan',
  );
  const rowClassName = rowMatch[1];
  assert.match(
    rowClassName,
    /flex-wrap/,
    'baris navigasi bulan harus boleh membungkus agar tidak memotong di 320px',
  );
  assert.match(
    rowClassName,
    /gap-y-/,
    'baris yang membungkus butuh jarak vertikal antar baris',
  );

  // Pembungkus dropdown juga wajib boleh mengambil satu baris penuh di layar
  // tersempit, kalau tidak `flex-wrap` di atas tidak akan pernah bekerja.
  const groupMatch = calendarSource.match(/<div className="([^"]*basis-full[^"]*)"/);
  assert.ok(
    groupMatch,
    'pembungkus dropdown harus punya basis-full agar bisa turun baris di 320px',
  );
  assert.match(
    groupMatch[1],
    /min-\[360px\]:basis-auto/,
    'basis-full harus dilepas lagi di 360px ke atas agar tata letak lama tidak berubah',
  );
});
