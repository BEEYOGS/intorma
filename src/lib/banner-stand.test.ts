import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateStandingBanner } from './banner-stand.ts';

test('estimateStandingBanner menghitung paket roll-up dengan diskon grosir', () => {
  const res = estimateStandingBanner({ type: 'roll_up_80', media: 'albatros_luster', qty: 10 });
  assert.equal(res.discountPercent, 10);
  assert.equal(res.totalPrice, res.unitPrice * 10);
});

test('estimateStandingBanner printOnly menghilangkan biaya rangka', () => {
  const full = estimateStandingBanner({ type: 'x_banner', media: 'flexi_280', qty: 1 });
  const printOnly = estimateStandingBanner({ type: 'x_banner', media: 'flexi_280', qty: 1, printOnly: true });
  assert.equal(full.unitPrice - printOnly.unitPrice, 35000);
});
