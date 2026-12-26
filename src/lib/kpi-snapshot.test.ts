import test from 'node:test';
import assert from 'node:assert/strict';
import { buildExecutiveKpiSnapshot } from './kpi-snapshot.ts';

test('buildExecutiveKpiSnapshot merangkum delta omzet, SLA on-time, AOV & margin', () => {
  const res = buildExecutiveKpiSnapshot({
    revenueCurrent: 30_000_000,
    revenuePrevious: 20_000_000,
    ordersTotal: 100,
    ordersOnTime: 94,
    grossProfit: 13_500_000,
  });
  assert.equal(res.revenueCompact, 'Rp30 jt');
  assert.equal(res.revenueDelta, '+50%');
  assert.equal(res.aov, 300_000);
  assert.equal(res.onTimeRatePercent, 94);
  assert.equal(res.grossMarginPercent, 45);
});
