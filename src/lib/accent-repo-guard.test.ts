/**
 * Penjaga: gradient dan tombol utama v2 (OpenCode Console Dark).
 *
 * Sejarah bug yang dijaga:
 *   1. `text-white` di atas gradient terang = teks putih di atas putih (2026-12-15).
 *   2. `.btn-primary` berlatar `--text-primary` membuat aksen tidak berpengaruh.
 *   3. Gradient v1 jingga diganti v2: gradient brand/kool/hangat kini netral
 *      kontras tinggi (#eeeeee -> #dbdbdb dst.), sementara Royal Blue hanya
 *      untuk fokus/seleksi/kartu aksi. Tes ini memastikan gradient tidak
 *      diam-diam kembali gelap/monokrom latar atau jingga.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const AKAR = join(process.cwd(), 'src');

function berkasSumber(dir: string, hasil: string[] = []): string[] {
  for (const nama of readdirSync(dir)) {
    const penuh = join(dir, nama);
    if (statSync(penuh).isDirectory()) berkasSumber(penuh, hasil);
    else if (/\.(tsx?|css)$/.test(nama) && !/\.test\.tsx?$/.test(nama)) hasil.push(penuh);
  }
  return hasil;
}

const semua = berkasSumber(AKAR);

/** Chroma kasar: selisih kanal maksimum. Netral murni = 0. */
function chroma(hex: string): number {
  const bersih = hex.replace('#', '');
  const penuh = bersih.length === 3 ? bersih.split('').map((c) => c + c).join('') : bersih.slice(0, 6);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(penuh.slice(i, i + 2), 16));
  return Math.max(r, g, b) - Math.min(r, g, b);
}

function luminance(hex: string): number {
  const bersih = hex.replace('#', '');
  const penuh = bersih.length === 3 ? bersih.split('').map((c) => c + c).join('') : bersih.slice(0, 6);
  const lin = (i: number) => {
    const c = parseInt(penuh.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4);
}

test('tidak ada teks putih di atas gradient terang', () => {
  const pelanggaran: string[] = [];
  for (const berkas of semua) {
    const isi = readFileSync(berkas, 'utf8');
    for (const [i, baris] of isi.split(/\r?\n/).entries()) {
      if (/gradient-(brand|cool|warm)\)\]/.test(baris) && /text-white\b/.test(baris)) {
        pelanggaran.push(`${relative(process.cwd(), berkas)}:${i + 1}`);
      }
    }
  }
  assert.deepEqual(
    pelanggaran,
    [],
    `teks putih di atas gradient terang tidak terbaca. Ganti dengan text-[var(--on-accent)]:\n${pelanggaran.join('\n')}`,
  );
});

test('tombol utama memakai token aksen, bukan warna teks', () => {
  const css = readFileSync(join(AKAR, 'index.css'), 'utf8');
  const awal = css.indexOf('.btn-primary {');
  assert.ok(awal > 0, '.btn-primary tidak ditemukan');
  const blok = css.slice(awal, css.indexOf('\n  }', awal));
  assert.match(blok, /background:\s*var\(--gradient-brand\)/, '.btn-primary harus berlatar gradient brand');
  assert.match(blok, /color:\s*var\(--on-accent\)/, '.btn-primary harus berteks --on-accent');
  assert.doesNotMatch(blok, /var\(--text-primary\)/, '--text-primary bukan aksen');
});

test('gradient brand/kool/hangat v2 memakai netral kontras, bukan latar gelap atau jingga', () => {
  const css = readFileSync(join(AKAR, 'index.css'), 'utf8');
  for (const nama of ['brand', 'cool', 'warm']) {
    const cocok = css.match(new RegExp(`--gradient-${nama}:\\s*([^;]+);`));
    assert.ok(cocok, `--gradient-${nama} tidak ditemukan`);
    const hex = cocok[1].match(/#[0-9a-f]{3,8}/gi) ?? [];
    assert.ok(hex.length >= 2, `--gradient-${nama} tidak punya dua warna: ${cocok[1].trim()}`);
    for (const h of hex) {
      assert.ok(
        chroma(h) <= 8,
        `--gradient-${nama} memuat warna berchroma ${h} (chroma ${chroma(h)}); v2 memakai netral`,
      );
      assert.ok(
        luminance(h) >= 0.4,
        `--gradient-${nama} memuat warna gelap ${h} (luminans ${luminance(h).toFixed(2)}); gradient v2 harus terang agar teks --on-accent terbaca`,
      );
      assertNotJingga(h);
    }
  }
});

function assertNotJingga(h: string) {
  const low = h.toLowerCase();
  for (const jingga of ['#fe500d', '#f97316', '#ea580c', '#c2410c', '#ff4a35', '#ff7333']) {
    assert.notEqual(low, jingga, `gradient memuat jingga v1 ${h}`);
  }
}
