import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDynamicSlaPromise } from './smart-sla-engine.ts';

test('computeDynamicSlaPromise membedakan prioritas reguler, ekspres, dan kilat', () => {
  const mon = new Date('2026-12-21T02:00:00Z');
  const reguler = computeDynamicSlaPromise({ startDate: mon, activeQueueOrders: 18, dailyCapacity: 6, priority: 'reguler' });
  const ekspres = computeDynamicSlaPromise({ startDate: mon, activeQueueOrders: 18, dailyCapacity: 6, priority: 'ekspres_24h' });
  const kilat = computeDynamicSlaPromise({ startDate: mon, activeQueueOrders: 18, dailyCapacity: 6, priority: 'kilat_sameday' });
  assert.ok(reguler.workdaysNeeded >= 4);
  assert.equal(ekspres.workdaysNeeded, 1);
  assert.equal(kilat.workdaysNeeded, 0);
  assert.equal(reguler.confidence, 'KETAT');
});
