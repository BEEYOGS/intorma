import test from 'node:test';
import assert from 'node:assert/strict';
import { scheduleProductionLoad } from './production-scheduler.ts';

test('scheduleProductionLoad mendeteksi stasiun BOTTLENECK dan rata-rata utilisasi', () => {
  const res = scheduleProductionLoad([
    { station: 'large_format', queuedMinutes: 720, dailyCapacityMinutes: 480 },
    { station: 'laser_a3', queuedMinutes: 240, dailyCapacityMinutes: 480 },
  ]);
  assert.equal(res.bottleneck?.station, 'large_format');
  assert.equal(res.bottleneck?.utilizationPercent, 150);
  assert.equal(res.avgUtilizationPercent, 100);
});
