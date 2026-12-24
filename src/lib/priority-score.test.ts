import test from 'node:test';
import assert from 'node:assert/strict';
import { computeOrderPriorityScore } from './priority-score';

test('computeOrderPriorityScore menaikkan tier untuk order urgent, VIP, dan terlambat', () => {
  assert.equal(computeOrderPriorityScore({}).tier, 'LOW');
  const crit = computeOrderPriorityScore({
    isVip: true,
    isPaid: true,
    isUrgent: true,
    hoursToDeadline: -2,
  });
  assert.equal(crit.score, 100);
  assert.equal(crit.tier, 'CRITICAL');
});
