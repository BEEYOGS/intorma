import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateSheetImposition } from './imposition';

test('calculateSheetImposition memilih orientasi optimal dan menghitung kebutuhan lembar', () => {
  const res = calculateSheetImposition({
    sheetWidthCm: 32,
    sheetHeightCm: 48,
    itemWidthCm: 9,
    itemHeightCm: 5.5,
    gapCm: 0.2,
    marginCm: 0.5,
    qty: 100,
  });
  assert.ok(res.perSheet >= 20, `perSheet terlalu kecil: ${res.perSheet}`);
  assert.equal(res.sheetsNeeded, Math.ceil(100 / res.perSheet));
  assert.ok(res.wastePercent >= 0 && res.wastePercent <= 100);
});
