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
  for (const selector of ['.btn-ghost:focus-visible', '.chip:focus-visible', '.link-underline:focus-visible']) {
    assert.ok(cssSource.includes(selector), `${selector} harus didefinisikan`);
  }
  assert.match(
    cssSource,
    /prefers-reduced-motion: reduce/,
    'animasi harus diredupkan saat pengguna meminta gerak minimum',
  );
});

test('dropdown bulan dan tahun tidak memotong nama bulan terpanjang', () => {
  // "September" = 62px teks + 20px padding horizontal + ~16px chevron.
  const monthSelect = calendarSource.slice(calendarSource.indexOf('aria-label="Pilih bulan"'));
  const className = monthSelect.match(/className="([^"]*)"/)?.[1] ?? '';

  assert.ok(
    !/w-\[(?:[0-8]\d|9[0-7])px\]/.test(className),
    `lebar tetap kurang dari 98px akan memotong "September" (didapat: ${className})`,
  );
  const minWidth = className.match(/min-w-\[(\d+)px\]/)?.[1];
  assert.ok(
    minWidth && Number(minWidth) >= 98,
    `dropdown bulan harus punya min-w minimal 98px agar "September" utuh (didapat: ${minWidth})`,
  );
  assert.match(
    calendarSource,
    /flex-wrap/,
    'baris navigasi bulan harus boleh membungkus agar tidak memotong di 320px',
  );
});
