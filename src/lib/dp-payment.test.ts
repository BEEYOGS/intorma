import test from 'node:test';
import assert from 'node:assert/strict';
import { computePaymentBalance } from './dp-payment';

test('computePaymentBalance membedakan UNPAID, DP_PAID, dan PAID dengan tepat', () => {
  const unpaid = computePaymentBalance({ total: 200_000, dpAmount: 0, paid: false });
  assert.equal(unpaid.state, 'UNPAID');
  assert.equal(unpaid.remainingAmount, 200_000);
  assert.equal(unpaid.paidPercent, 0);

  const dp = computePaymentBalance({ total: 200_000, dpAmount: 100_000, paid: false });
  assert.equal(dp.state, 'DP_PAID');
  assert.equal(dp.remainingAmount, 100_000);
  assert.equal(dp.paidPercent, 50);

  const overDp = computePaymentBalance({ total: 200_000, dpAmount: 250_000, paid: false });
  assert.equal(overDp.state, 'PAID');
  assert.equal(overDp.remainingAmount, 0);
  assert.equal(overDp.dpAmount, 200_000);

  const paid = computePaymentBalance({ total: 200_000, dpAmount: 0, paid: true });
  assert.equal(paid.state, 'PAID');
  assert.equal(paid.remainingAmount, 0);
  assert.equal(paid.paidPercent, 100);
});
