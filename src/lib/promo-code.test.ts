import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPromoRule } from './promo-code.ts';

test('applyPromoRule menerapkan plafon maksimal dan minimal belanja', () => {
  const rule = { code: 'INTORMA10', kind: 'percent' as const, value: 10, minOrder: 100000, maxDiscount: 25000 };
  assert.equal(applyPromoRule(50000, rule).eligible, false);
  const ok = applyPromoRule(500000, rule);
  assert.equal(ok.eligible, true);
  assert.equal(ok.discount, 25000);
  assert.equal(ok.finalTotal, 475000);
});
