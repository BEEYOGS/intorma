import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateQueueEtaDays } from './queue-eta.ts';

test('estimateQueueEtaDays menghitung status beban dan ETA urgent', () => {
  const normal = estimateQueueEtaDays({ activeOrders: 12, dailyCapacity: 6 });
  const urgent = estimateQueueEtaDays({ activeOrders: 12, dailyCapacity: 6, isUrgent: true });
  assert.equal(normal.statusLabel, 'Padat');
  assert.ok(urgent.estimatedDays <= normal.estimatedDays);
});
