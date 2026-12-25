import assert from 'node:assert/strict';
import test from 'node:test';
import { simulatePromoMargin } from './promo-simulator';
import { STUDIO_BUNDLES, calculateBundleQuote } from './bundling-engine';
import { calculateExpressQuote } from './express-tier';
import { buildBulkTierTable } from './bulk-quote-compare';
import { calculateInstallmentPlan, remainingAfterPayments } from './payment-installment';

test('simulatePromoMargin memberi peringatan bila diskon memakan margin atau rugi', () => {
  const safe = simulatePromoMargin({ basePrice: 100_000, costHpp: 50_000, discountPercent: 10 });
  assert.equal(safe.safe, true);
  assert.equal(safe.finalPrice, 90_000);
  assert.ok(safe.breakEvenQtyMultiplier && safe.breakEvenQtyMultiplier > 1);

  const loss = simulatePromoMargin({ basePrice: 100_000, costHpp: 80_000, discountPercent: 30 });
  assert.equal(loss.safe, false);
  assert.match(loss.warning ?? '', /rugi/i);
});

test('calculateBundleQuote menghitung total dan hemat dengan akurat', () => {
  const pkg = STUDIO_BUNDLES[0];
  const quote = calculateBundleQuote(pkg);
  assert.ok(quote.normalTotal > quote.bundleTotal);
  assert.equal(quote.bundleTotal + quote.discountAmount, quote.normalTotal);
  assert.ok(quote.savingsPercent > 0);
});

test('calculateExpressQuote mengenakan biaya minimum untuk express & 0 untuk reguler', () => {
  const reg = calculateExpressQuote(40_000, 3, 'reguler');
  assert.equal(reg.surcharge, 0);
  assert.equal(reg.finalPrice, 40_000);

  const exp = calculateExpressQuote(40_000, 3, 'express_24h');
  assert.equal(exp.surcharge, 15_000);
  assert.equal(exp.finalPrice, 55_000);
  assert.equal(exp.requiresReadyFile, true);
});

test('buildBulkTierTable menandai tier paling hemat sebagai best value', () => {
  const rows = buildBulkTierTable(10_000);
  assert.equal(rows.length, 6);
  assert.equal(rows[0].savingsPercent, 0);
  assert.equal(rows[rows.length - 1].isBestValue, true);
  assert.ok(rows[rows.length - 1].unitPrice < rows[0].unitPrice);
});

test('calculateInstallmentPlan dan remainingAfterPayments menghitung sisa tagihan', () => {
  const plan = calculateInstallmentPlan(200_000, 30);
  assert.equal(plan.dpAmount, 60_000);
  assert.equal(plan.remainingAmount, 140_000);
  assert.equal(remainingAfterPayments(200_000, [60_000, 40_000]), 100_000);
  assert.equal(remainingAfterPayments(200_000, [250_000]), 0);
});
