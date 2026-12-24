import test from 'node:test';
import assert from 'node:assert/strict';
import { planDailyCapacity } from './capacity-planner';

test('planDailyCapacity mengklasifikasikan NORMAL, BUSY, dan OVERLOAD', () => {
  assert.equal(planDailyCapacity({ queuedHours: 4, dailyCapacityHours: 10 }).level, 'NORMAL');
  assert.equal(planDailyCapacity({ queuedHours: 8, dailyCapacityHours: 10 }).level, 'BUSY');
  const over = planDailyCapacity({ queuedHours: 16, dailyCapacityHours: 10 });
  assert.equal(over.level, 'OVERLOAD');
  assert.equal(over.extraDaysNeeded, 1);
});
