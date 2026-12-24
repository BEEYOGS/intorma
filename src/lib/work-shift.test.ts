import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateOvertimePay } from './work-shift.ts';

test('calculateOvertimePay menerapkan pengali 1.5x jam pertama dan 2x jam berikutnya', () => {
  const res = calculateOvertimePay({ hourlyRate: 20000, overtimeHours: 3 });
  assert.equal(res.firstHourPay, 30000);
  assert.equal(res.extraHoursPay, 80000);
  assert.equal(res.totalOvertime, 110000);
});
