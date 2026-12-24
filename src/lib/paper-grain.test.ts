import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPaperGrain } from './paper-grain.ts';

test('checkPaperGrain mendeteksi lipatan sejajar vs melawan serat', () => {
  assert.equal(checkPaperGrain({ sheetWidthCm: 32, sheetHeightCm: 48, grainAxis: 'height', foldAxis: 'height' }).aligned, true);
  assert.equal(checkPaperGrain({ sheetWidthCm: 32, sheetHeightCm: 48, grainAxis: 'height', foldAxis: 'width' }).aligned, false);
});
