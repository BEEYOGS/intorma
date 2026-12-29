/**
 * Penjaga skala radius — Obsidian Geist Nyx v2 (OpenCode Console Dark).
 *
 * Sistem v2 memakai tangga radius rapat dan simetris: 2 / 4 / 6 / 8 px
 * (xs / sm / md / lg). Tidak ada radius 12/16/24px, tidak ada sudut asimetris.
 *
 * Diukur sebelum v2: 103 kelas `rounded-bl-none` membuat sudut kartu/tombol
 * pincang, 71 `rounded-xl` dan 39 `rounded-2xl` membuat sudut terlalu bulat
 * dibanding kepadatan konsol. Sesudah v2: hanya 2/4/6/8 + pill (`rounded-full`).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const akar = process.cwd();
const css = readFileSync(join(akar, 'src', 'index.css'), 'utf8');
const cssNext = readFileSync(join(akar, 'app', 'globals.css'), 'utf8');

/** Ambil blok token berdasarkan selektornya dengan penghitung kurung kurawal. */
function blok(cssTeks: string, selektor: string): string {
  const mulai = cssTeks.indexOf(`${selektor} {`);
  assert.ok(mulai >= 0, `blok ${selektor} tidak ditemukan`);
  let dalam = 0;
  for (let i = cssTeks.indexOf('{', mulai); i < cssTeks.length; i++) {
    if (cssTeks[i] === '{') dalam++;
    else if (cssTeks[i] === '}') {
      dalam--;
      if (dalam === 0) return cssTeks.slice(mulai, i);
    }
  }
  throw new Error(`blok ${selektor} tidak tertutup`);
}

const TANGGA_V2 = [2, 4, 6, 8];

for (const [nama, cssTeks] of [
  ['SPA', css],
  ['Next', cssNext],
] as const) {
  test(`${nama}: token radius ada di tangga v2 (2 / 4 / 6 / 8)`, () => {
    const isi = blok(cssTeks, ':root');
    const token = [...isi.matchAll(/(--radius-[a-z]+):\s*(\d+)px/g)];
    assert.ok(token.length >= 4, `token radius ditemukan ${token.length}; seharusnya 4`);

    for (const [, namaToken, nilai] of token) {
      assert.ok(
        TANGGA_V2.includes(Number(nilai)),
        `${namaToken}: ${nilai}px tidak ada di tangga v2 ${TANGGA_V2.join(' / ')}`,
      );
    }

    const peta = new Map(token.map(([, n, v]) => [n, Number(v)]));
    assert.equal(peta.get('--radius-xs'), 2, '--radius-xs harus 2px');
    assert.equal(peta.get('--radius-sm'), 4, '--radius-sm harus 4px');
    assert.equal(peta.get('--radius-md'), 6, '--radius-md harus 6px');
    assert.equal(peta.get('--radius-lg'), 8, '--radius-lg harus 8px');
    assert.equal(peta.has('--radius-xl'), false, '--radius-xl tidak boleh ada di v2');
  });

  test(`${nama}: radius tidak melebihi 8px`, () => {
    const isi = blok(cssTeks, ':root');
    const maks = Math.max(
      ...[...isi.matchAll(/--radius-[a-z]+:\s*(\d+)px/g)].map((m) => Number(m[1])),
    );
    assert.ok(maks <= 8, `radius terbesar ${maks}px terlalu besar untuk v2 (maks 8px)`);
  });

  test(`${nama}: token radius menimpa token bawaan Tailwind`, () => {
    const isi = blok(cssTeks, ':root');
    for (const namaToken of ['--radius-xs', '--radius-sm', '--radius-md', '--radius-lg']) {
      assert.ok(
        isi.includes(`${namaToken}:`),
        `${namaToken} hilang dari :root — .rounded-* akan memakai nilai bawaan Tailwind`,
      );
    }
  });
}

test('html.dark memakai tangga radius yang sama dengan :root', () => {
  for (const selektor of [':root', 'html.dark']) {
    const isi = blok(css, selektor);
    assert.match(isi, /--radius-xs:\s*2px;/, `${selektor} tanpa --radius-xs: 2px`);
    assert.match(isi, /--radius-sm:\s*4px;/, `${selektor} tanpa --radius-sm: 4px`);
    assert.match(isi, /--radius-md:\s*6px;/, `${selektor} tanpa --radius-md: 6px`);
    assert.match(isi, /--radius-lg:\s*8px;/, `${selektor} tanpa --radius-lg: 8px`);
  }
});
