import test from 'node:test';
import assert from 'node:assert/strict';
import { addStudioWorkdays } from './workday-eta.ts';

test('addStudioWorkdays melewati hari Minggu saat menghitung estimasi selesai', () => {
  const saturday = new Date('2026-12-26T00:00:00Z'); // Sabtu
  const res = addStudioWorkdays(saturday, 2);
  // Minggu dilewati -> Senin (1) -> Selasa (2)
  assert.equal(res.toISOString().slice(0, 10), '2026-12-29');
});
