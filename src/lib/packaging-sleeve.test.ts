import test from 'node:test';
import assert from 'node:assert/strict';
import { estimatePackagingSleeve } from './packaging-sleeve.ts';

test('estimatePackagingSleeve menghitung diskon volume besar', () => {
  const small = estimatePackagingSleeve({ lengthCm: 35, widthCm: 6, qty: 100 });
  const large = estimatePackagingSleeve({ lengthCm: 35, widthCm: 6, qty: 1000 });
  assert.ok(large.unitPrice < small.unitPrice);
  assert.equal(large.totalPrice, large.unitPrice * 1000);
});
