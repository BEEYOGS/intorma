import test from 'node:test';
import assert from 'node:assert/strict';
import { forecastWeeklyCapacity } from './capacity-forecast.ts';

test('forecastWeeklyCapacity menemukan hari puncak dan jumlah hari lembur', () => {
  const res = forecastWeeklyCapacity([4, 6, 9, 5, 8, 3], 6);
  assert.equal(res.peakDay?.day, 'Rab');
  assert.equal(res.peakDay?.utilizationPercent, 150);
  assert.equal(res.overtimeDaysCount, 2);
});
