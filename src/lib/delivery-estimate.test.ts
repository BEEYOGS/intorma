import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateStudioDeliveryDate } from './delivery-estimate.ts';

test('estimateStudioDeliveryDate melewati hari Minggu dan mendukung mode rush', () => {
  // 2026-12-26 is Saturday; +1 workday skips Sunday 2026-12-27 -> Monday 2026-12-28
  const res = estimateStudioDeliveryDate({ startIsoDate: '2026-12-26', workDays: 1 });
  assert.equal(res.isoDate, '2026-12-28');
  assert.equal(res.totalCalendarDays, 2);

  const rush = estimateStudioDeliveryDate({ startIsoDate: '2026-12-26', workDays: 4, rush: true });
  assert.equal(rush.rushApplied, true);
  assert.equal(rush.isoDate, '2026-12-29');
});
