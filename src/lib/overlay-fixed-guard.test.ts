/**
 * Penjaga overlay `position: fixed` (modal/drawer) tetap relatif ke viewport.
 *
 * Bukti render Chromium/CDP sebelum perbaikan (`/katalog` 390px, klik "Lihat detail"):
 * `.route-enter` memakai `animation: rise-in ... both`. Keyframe akhir `rise-in`
 * berisi `transform: translateY(0)`, dan fill-mode `both` mempertahankannya
 * sebagai computed transform `matrix(1, 0, 0, 1, 0, 0)` selamanya. Ancestor
 * ber-transform menjadi containing block untuk `position: fixed`, sehingga:
 *   - backdrop modal setinggi dokumen (9242px, bukan 844px viewport),
 *   - dialog terpusat di y=4242..5000 (di luar viewport 844px) — tak terlihat.
 * Drawer kanan juga ikut setinggi dokumen, bukan setinggi layar.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = process.cwd();
const baca = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');

function blokCss(css: string, selector: string): string {
  const start = css.indexOf(selector + ' {');
  assert.ok(start >= 0, `${selector} harus ada di index.css`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  assert.ok(close > open, `blok ${selector} harus ditutup`);
  return css.slice(open + 1, close);
}

test('.route-enter tidak mempertahankan transform yang menjebak position: fixed', () => {
  const css = baca('src/index.css');
  const blok = blokCss(css, '.route-enter');
  assert.doesNotMatch(
    blok,
    /animation:[^;]*\b(?:both|forwards)\b/,
    'fill-mode both/forwards mempertahankan translateY(0) dan mematahkan modal fixed',
  );
  assert.doesNotMatch(blok, /animation-fill-mode:\s*(?:both|forwards)\b/);
  assert.doesNotMatch(
    blok,
    /(?:^|;)\s*(?:transform|filter|perspective|will-change|contain)\s*:/,
    'properti yang membentuk containing block tidak boleh ada di route-enter',
  );
  assert.match(
    blok,
    /animation:\s*rise-in\s+380ms\s+var\(--motion-ease\)\s+backwards;/,
    'animasi masuk rute tetap ada tanpa menahan transform setelah selesai',
  );
});
