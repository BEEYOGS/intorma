import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBoxDieline } from './box-dieline';

test('calculateBoxDieline menghitung lebar dan tinggi lembaran datar box', () => {
  const res = calculateBoxDieline({ lengthCm: 10, widthCm: 5, heightCm: 15, glueFlapCm: 1.5, tuckFlapCm: 2 });
  assert.equal(res.flatWidthCm, 31.5);
  assert.equal(res.flatHeightCm, 29);
  assert.equal(res.areaCm2, 914);
});
