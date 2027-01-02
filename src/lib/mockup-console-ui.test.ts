/**
 * Penjaga konsol bersih & warna mockup.
 *
 * Ditemukan dari log dev server: `THREE.Color: Unknown color model var(--accent)`
 * dan `GSAP target [data-shadow] not found`. Keduanya bukan error, tetapi
 * menandakan warna yang diam-diam salah dan animasi yang menargetkan elemen
 * yang tidak ada di tampilan tertentu.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = process.cwd();
const baca = (rel: string) =>
  readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');

test('warna THREE tidak memakai CSS var langsung', () => {
  const mockup = baca('src/components/ui/Mockup3D.tsx');
  assert.doesNotMatch(mockup, /color:\s*'var\(--/, 'THREE.Color tidak mengenal var(--...)');
  assert.match(mockup, /resolveThemeColor\('var\(--v2-bg-button-contrast\)', '#fafafa'\)/);
  assert.equal(
    (mockup.match(/accentColor\(\)/g) ?? []).length,
    4,
    'keempat material aksen harus lewat accentColor()',
  );
});

test('shadow map memakai tipe yang masih ada di three', () => {
  const mockup = baca('src/components/ui/Mockup3D.tsx');
  assert.match(mockup, /THREE\.PCFShadowMap/);
  assert.doesNotMatch(mockup, /PCFSoftShadowMap/, 'PCFSoftShadowMap sudah dihapus di three baru');
});

test('timeline PrintMockup hanya menganimasikan target yang ada', () => {
  const print = baca('src/components/ui/PrintMockup.tsx');
  assert.match(print, /const has = \(selector: string\) => root\.querySelector\(selector\) !== null/);
  assert.match(print, /if \(has\(PRODUCT\)\) addEntrance\(/);
  for (const selector of ['[data-shadow]', '[data-dim="w"]', '[data-dim="h"]']) {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(
      print,
      new RegExp(`if \\(has\\('${escaped}'\\)\\) \\{`),
      `target '${selector}' harus dijaga sebelum dianimasikan`,
    );
  }
});
