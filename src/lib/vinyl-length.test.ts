import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateRollLengthCm } from './vinyl-length';

test('estimateRollLengthCm menghitung jumlah per baris dan panjang meter DTF/vinyl', () => {
  const res = estimateRollLengthCm({ rollWidthCm: 58, itemWidthCm: 10, itemHeightCm: 10, qty: 20, gapCm: 1 });
  assert.equal(res.perRow, 5);
  assert.equal(res.rows, 4);
  assert.equal(res.lengthCm, 43);
  assert.equal(res.lengthMeters, 0.43);
});
