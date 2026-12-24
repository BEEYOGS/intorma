import test from 'node:test';
import assert from 'node:assert/strict';
import { bundleSavings, PROMO_BUNDLES } from './promo-bundle.ts';

test('PROMO_BUNDLES menyediakan paket dengan diskon valid', () => {
  assert.ok(PROMO_BUNDLES.length >= 3);
  for (const b of PROMO_BUNDLES) {
    const s = bundleSavings(b);
    assert.ok(s.amount > 0);
    assert.ok(s.percent >= 10 && s.percent <= 50);
  }
});
