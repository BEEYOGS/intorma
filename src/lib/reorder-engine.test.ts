import test from 'node:test';
import assert from 'node:assert/strict';
import { computeReorderPlan } from './reorder-engine.ts';

test('computeReorderPlan memicu order saat stok menyentuh Reorder Point', () => {
  const low = computeReorderPlan({ currentStock: 10, avgDailyUsage: 3, leadTimeDays: 4, safetyDays: 2, orderCycleDays: 20 });
  assert.equal(low.safetyStock, 6);
  assert.equal(low.reorderPoint, 18);
  assert.equal(low.shouldOrderNow, true);
  assert.ok(low.suggestedOrderQty >= 50);

  const ok = computeReorderPlan({ currentStock: 50, avgDailyUsage: 3, leadTimeDays: 4, safetyDays: 2 });
  assert.equal(ok.shouldOrderNow, false);
  assert.equal(ok.suggestedOrderQty, 0);
});
