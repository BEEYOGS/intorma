import test from 'node:test';
import assert from 'node:assert/strict';
import { addBusinessDays } from './business-days';

test('addBusinessDays melewati hari Minggu', () => {
  // 2026-12-26 adalah Sabtu -> +1 hari kerja harus Senin 2026-12-28
  const saturday = new Date('2026-12-26T08:00:00Z');
  const next = addBusinessDays(saturday, 1);
  assert.equal(next.getDay(), 1);
  assert.equal(next.getUTCDate(), 28);
});
