import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileDailyCash } from './daily-cash.ts';

test('reconcileDailyCash mendeteksi status PAS, LEBIH, dan KURANG', () => {
  const pas = reconcileDailyCash({ openingCash: 200000, cashIn: 500000, nonCashIn: 300000, expenses: 100000, countedCash: 600000 });
  assert.equal(pas.expectedCash, 600000);
  assert.equal(pas.totalRevenue, 800000);
  assert.equal(pas.status, 'PAS');

  const short = reconcileDailyCash({ openingCash: 200000, cashIn: 500000, nonCashIn: 0, expenses: 0, countedCash: 680000 });
  assert.equal(short.status, 'KURANG');
  assert.equal(short.variance, -20000);
});
