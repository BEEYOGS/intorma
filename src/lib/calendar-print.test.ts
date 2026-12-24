import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateCalendarOrder } from './calendar-print.ts';

test('estimateCalendarOrder menghitung kalender meja dan diskon grosir', () => {
  const res = estimateCalendarOrder({ kind: 'meja_spiral', sheets: 7, qty: 100 });
  assert.equal(res.discountPercent, 10);
  assert.equal(res.totalPrice, res.unitPrice * 100);
  assert.ok(res.estimatedWeightKg > 30);
});
