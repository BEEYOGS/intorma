import test from 'node:test';
import assert from 'node:assert/strict';
import { predictCustomerChurn } from './churn-predictor.ts';

test('predictCustomerChurn mengidentifikasi pelanggan BERISIKO dan SEHAT', () => {
  const risk = predictCustomerChurn({ daysSinceLastOrder: 100, avgCycleDays: 30, orderCount: 5, unresolvedComplaints: 1 });
  assert.equal(risk.band, 'BERISIKO');
  assert.ok(risk.riskScore >= 80);

  const healthy = predictCustomerChurn({ daysSinceLastOrder: 10, avgCycleDays: 30, orderCount: 6 });
  assert.equal(healthy.band, 'SEHAT');
  assert.equal(healthy.riskScore, 0);
});
