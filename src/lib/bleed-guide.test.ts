import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBleedGuide } from './bleed-guide.ts';

test('calculateBleedGuide menambahkan 3mm bleed di tiap sisi kartu nama 9×5.5 cm', () => {
  const res = calculateBleedGuide({ trimWidthCm: 9, trimHeightCm: 5.5, bleedMm: 3, safeMm: 4 });
  assert.equal(res.canvasWidthCm, 9.6);
  assert.equal(res.canvasHeightCm, 6.1);
  assert.equal(res.safeWidthCm, 8.2);
  assert.equal(res.safeHeightCm, 4.7);
});
