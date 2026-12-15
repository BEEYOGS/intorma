/**
 * Penjaga skala radius — Geist Design System (vercel.com/geist/materials).
 *
 * Geist menyatakan radius material secara eksplisit:
 *   base/small 6px · medium/large 12px · tooltip 6px · menu/modal 12px ·
 *   fullscreen 16px
 *
 * Jadi tangga radius aplikasi ini WAJIB 6 / 12 / 16. Nilai lain adalah
 * kebetulan, bukan keputusan — dan sebelum tes ini ada, aplikasi ini memakai
 * empat radius berbeda dalam satu halaman.
 *
 * Diukur di tier produksi sebelum perbaikan:
 *   142 elemen 9999px (pill) · 30 kartu 16px · 7 tombol 10px · 6 elemen 24px
 *   `--radius-md: 10px` tidak ada di tangga Geist mana pun
 *   `--radius-xl: 24px` = 1,5x radius fullscreen Geist TERBESAR
 *
 * Sesudah: 142 pill, 44 elemen 12px, 3 elemen 16px — dua tingkat saja.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const akar = process.cwd();
const css = readFileSync(join(akar, 'src', 'index.css'), 'utf8');

/** Ambil blok token di dalam `:root` (blok tema terang). */
function blokRoot(): string {
  const mulai = css.indexOf(':root {');
  assert.ok(mulai >= 0, ':root tidak ditemukan');
  /* Penghitung kurung kurawal: :root berisi komentar dan @media tidak, tetapi
   * jangan bergantung pada regex untuk memastikan penutupnya. */
  let dalam = 0;
  for (let i = css.indexOf('{', mulai); i < css.length; i++) {
    if (css[i] === '{') dalam++;
    else if (css[i] === '}') {
      dalam--;
      if (dalam === 0) return css.slice(mulai, i);
    }
  }
  throw new Error('blok :root tidak tertutup');
}

const TANGGA_GEIST = [6, 12, 16];

test('setiap token radius ada di tangga Geist (6 / 12 / 16)', () => {
  const blok = blokRoot();
  const token = [...blok.matchAll(/(--radius-[a-z]+):\s*(\d+)px/g)];
  assert.ok(token.length >= 4, `token radius ditemukan ${token.length}; seharusnya 4`);

  for (const [, nama, nilai] of token) {
    assert.ok(
      TANGGA_GEIST.includes(Number(nilai)),
      `${nama}: ${nilai}px tidak ada di tangga Geist ${TANGGA_GEIST.join(' / ')} — ` +
        'radius di luar tangga membuat bentuk komponen tidak konsisten',
    );
  }

  /*
   * Urutan harus menaik: xs < sm < md <= lg < xl. Radius `md` yang lebih kecil
   * dari `sm` adalah salah ketik yang lolos tanpa tes ini.
   */
  const peta = new Map(token.map(([, n, v]) => [n, Number(v)]));
  const sm = peta.get('--radius-sm');
  const md = peta.get('--radius-md');
  const lg = peta.get('--radius-lg');
  const xl = peta.get('--radius-xl');
  assert.ok(sm! < md!, `--radius-sm ${sm} >= --radius-md ${md}`);
  assert.ok(md! <= lg!, `--radius-md ${md} > --radius-lg ${lg}`);
  assert.ok(lg! < xl!, `--radius-lg ${lg} >= --radius-xl ${xl}`);
});

test('radius tidak melebihi ukuran kontrol terkecil', () => {
  /*
   * Radius 16px pada kontrol tinggi 36px (`h-9`) memakan hampir separuh
   * tinggi. Toko seperti ini melingkar penuh dan tidak lagi terlihat
   * seperti tombol. Batas aman: radius maksimum = setengah tinggi kontrol
   * terkecil yang dipakai (h-9 = 36px) → 18px.
   */
  const blok = blokRoot();
  const maks = Math.max(...[...blok.matchAll(/--radius-[a-z]+:\s*(\d+)px/g)].map((m) => Number(m[1])));
  assert.ok(maks <= 18, `radius terbesar ${maks}px terlalu besar untuk kontrol h-9 (36px)`);
});

test('token radius app disadari menimpa token bawaan Tailwind', () => {
  /*
   * Tailwind 4 memakai namespace yang SAMA: `--radius-sm/md/lg/xl`
   * (.125/.25/.375/.5rem) dan `.rounded-lg` → `var(--radius-lg)`.
   * Karena `:root` ditulis sesudah `@import "tailwindcss"`, token app menang.
   * Tes ini bukan larangan, tetapi dokumentasi yang dieksekusi: kalau nama
   * token diganti tanpa mengubah `tailwind.config`/`@theme`, `.rounded-*`
   * akan diam-diam kembali ke 2/4/6/8px.
   */
  const blok = blokRoot();
  for (const nama of ['--radius-sm', '--radius-md', '--radius-lg', '--radius-xl']) {
    assert.ok(
      blok.includes(`${nama}:`),
      `${nama} hilang dari :root — .rounded-* akan memakai nilai bawaan Tailwind, bukan tangga Geist`,
    );
  }
});
