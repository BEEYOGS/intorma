import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateOrderRisk } from './order-guard.ts';

test('evaluateOrderRisk menandai pesanan normal AMAN dan anomali ganda TAHAN', () => {
  assert.equal(evaluateOrderRisk({ wa: '089617607952', price: 100000, standardPrice: 100000, discountPercent: 10 }).level, 'AMAN');
  const risky = evaluateOrderRisk({ wa: '123', price: 20000, standardPrice: 100000, discountPercent: 50, recentSubmitCountIn5Min: 5 });
  assert.equal(risky.level, 'TAHAN');
  assert.equal(risky.flags.length, 4);
});
