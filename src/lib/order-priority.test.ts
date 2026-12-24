import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreOrderPriority } from './order-priority.ts';

test('scoreOrderPriority memberi level KRITIS untuk order urgent yang lunas & mepet', () => {
  const res = scoreOrderPriority({ hoursUntilDeadline: 4, paid: true, isUrgent: true, amount: 1_500_000 });
  assert.equal(res.level, 'KRITIS');
  assert.ok(res.score >= 85);
});
