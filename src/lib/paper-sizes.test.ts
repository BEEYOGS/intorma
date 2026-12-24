import test from 'node:test';
import assert from 'node:assert/strict';
import { findPaperPreset, PAPER_PRESETS } from './paper-sizes';

test('PAPER_PRESETS memuat ukuran cetak utama dan findPaperPreset akurat', () => {
  assert.ok(PAPER_PRESETS.length >= 10);
  const a3p = findPaperPreset('a3-plus');
  assert.deepEqual(a3p && { w: a3p.widthCm, h: a3p.heightCm }, { w: 32, h: 48 });
  assert.equal(findPaperPreset('tidak-ada'), undefined);
});
