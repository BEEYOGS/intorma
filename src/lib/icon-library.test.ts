/**
 * Penjaga penggantian pustaka ikon UI.
 *
 * Semua ikon UI wajib berasal dari Icons.d2studio.dev lewat `@icons-d2/react`
 * (adaptor `src/components/ui/d2-icons.ts`). Tes ini mengunci tiga hal:
 * 1. `lucide-react` tidak lagi menjadi dependensi atau diimpor sumber UI;
 * 2. ikon benar-benar dirender oleh `@icons-d2/react` (punya `data-icon` Vadivam/Solar);
 * 3. bintang & hati yang diisi memakai selektor anak `[&_path]:fill-*` karena
 *    setiap `<path>` ikon d2 membawa `fill="none"` sendiri.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Bell, FlipHorizontal2, Heart, Star } from '../components/ui/d2-icons';

const root = process.cwd();
const baca = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');

const lewati = new Set(['node_modules', '.next', 'dist', 'dev-dist', 'dist-server', '.git']);
function kumpulkanSumber(dir: string, hasil: string[] = []): string[] {
  for (const entri of readdirSync(dir, { withFileTypes: true })) {
    if (lewati.has(entri.name)) continue;
    const penuh = join(dir, entri.name);
    if (entri.isDirectory()) {
      kumpulkanSumber(penuh, hasil);
    } else if (/\.(ts|tsx)$/.test(entri.name) && !/\.test\.tsx?$/.test(entri.name)) {
      hasil.push(penuh);
    }
  }
  return hasil;
}

const sumberUi = [
  ...kumpulkanSumber(join(root, 'src')),
  ...kumpulkanSumber(join(root, 'app')),
].map((penuh) => ({ rel: relative(root, penuh).replace(/\\/g, '/'), isi: readFileSync(penuh, 'utf8') }));

test('dependensi ikon adalah @icons-d2/react, bukan lucide-react', () => {
  const pkg = JSON.parse(baca('package.json')) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  assert.ok(pkg.dependencies?.['@icons-d2/react'], '@icons-d2/react harus jadi dependensi');
  assert.equal(pkg.dependencies?.['lucide-react'], undefined, 'lucide-react tidak boleh tersisa');
  assert.equal(pkg.devDependencies?.['lucide-react'], undefined, 'lucide-react tidak boleh tersisa');
  assert.doesNotMatch(baca('components.json'), /lucide/i, 'components.json masih menunjuk lucide');
});

test('tidak ada sumber UI yang mengimpor lucide-react', () => {
  assert.ok(sumberUi.length > 100, 'pemindaian sumber UI tidak boleh kosong');
  const tersisa = sumberUi
    .filter(({ isi }) => /(?:from\s*|import\s*|require\s*\()\s*['"]lucide-react['"]/.test(isi))
    .map(({ rel }) => rel);
  assert.deepEqual(tersisa, [], `masih ada impor lucide-react: ${tersisa.join(', ')}`);
});

test('hanya adaptor pusat yang menyentuh paket @icons-d2/react', () => {
  const pemakaiPaket = sumberUi
    .filter(({ isi }) => /from\s*['"]@icons-d2\/react(?:\/[^'"]*)?['"]/.test(isi))
    .map(({ rel }) => rel);
  assert.deepEqual(pemakaiPaket, ['src/components/ui/d2-icons.ts']);
});

test('adaptor merender ikon @icons-d2/react dengan data-icon', () => {
  const bell = renderToStaticMarkup(createElement(Bell, { className: 'size-4' }));
  assert.match(bell, /data-icon="bell"/);
  assert.match(bell, /class="size-4"/);
  assert.doesNotMatch(bell, /lucide/i);
  assert.match(renderToStaticMarkup(createElement(Star)), /data-icon="star"/);
  assert.match(renderToStaticMarkup(createElement(Heart)), /data-icon="heart"/);
  assert.match(renderToStaticMarkup(createElement(FlipHorizontal2)), /data-icon="flip-horizontal-linear"/);
});

test('strokeWidth prop menskalakan goresan ikon d2', () => {
  const bawaan = renderToStaticMarkup(createElement(Bell));
  assert.match(bawaan, /stroke-width="2"/, 'Vadivam asli bertebal 2');
  const tebal = renderToStaticMarkup(createElement(Bell, { strokeWidth: 3 }));
  assert.match(tebal, /stroke-width="3"/, 'strokeWidth=3 harus diteruskan ke goresan');
});

test('bintang dan hati yang diisi memakai [&_path]:fill-*, bukan fill pada <svg>', () => {
  const pelanggaran: string[] = [];
  for (const { rel, isi } of sumberUi) {
    if (!/\.tsx$/.test(rel)) continue;
    for (const m of isi.matchAll(/<(Star|Heart)\b[\s\S]*?\/>/g)) {
      const tag = m[0];
      const tanpaSelektorPath = tag.replace(/\[&_path\]:fill-[^\s'"`}]+/g, '');
      if (/\bfill-(?:current|\[[^\]]+\])/.test(tanpaSelektorPath)) {
        pelanggaran.push(`${rel}: fill pada <${m[1]}> tidak mengenai <path>`);
      }
      if (/\bfill\s*:/.test(tag)) {
        pelanggaran.push(`${rel}: style fill pada <${m[1]}> tidak menembus fill="none" anak`);
      }
    }
  }
  assert.deepEqual(pelanggaran, []);
});
