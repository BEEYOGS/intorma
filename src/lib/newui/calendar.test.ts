import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysIso,
  buildCalendarGrid,
  formatIndonesianDate,
  parseIsoParts,
  shiftMonth,
} from './calendar';

test('parseIsoParts validates real dates and rejects invalid days', () => {
  assert.deepEqual(parseIsoParts('2026-12-02'), { year: 2026, month: 11, day: 2 });
  assert.equal(parseIsoParts('2026-02-30'), null);
  assert.equal(parseIsoParts('not-a-date'), null);
});

test('addDaysIso shifts dates across month and year boundaries cleanly', () => {
  const base = new Date(2026, 11, 30); // 30 Dec 2026
  assert.equal(addDaysIso(0, base), '2026-12-30');
  assert.equal(addDaysIso(3, base), '2027-01-02');
});

test('shiftMonth wraps year forward and backward correctly', () => {
  assert.deepEqual(shiftMonth(2026, 11, 1), { year: 2027, month: 0 });
  assert.deepEqual(shiftMonth(2026, 0, -1), { year: 2025, month: 11 });
});

test('buildCalendarGrid produces dynamic Monday-first cells (35 for Dec 2026) and disables dates before minIso', () => {
  const cells = buildCalendarGrid(2026, 11, {
    minIso: '2026-12-02',
    todayIso: '2026-12-02',
  });
  assert.equal(cells.length, 35);
  // Dec 1, 2026 is Tuesday -> index 0 is Monday Nov 30
  assert.equal(cells[0].iso, '2026-11-30');
  assert.equal(cells[0].inMonth, false);
  assert.equal(cells[0].isDisabled, true);

  const dec1 = cells.find((c) => c.iso === '2026-12-01');
  const dec2 = cells.find((c) => c.iso === '2026-12-02');
  assert.equal(dec1?.isDisabled, true);
  assert.equal(dec2?.isToday, true);
  assert.equal(dec2?.isDisabled, false);
});

test('formatIndonesianDate formats readable Indonesian dates', () => {
  assert.equal(formatIndonesianDate('2026-12-02'), 'Rabu, 2 Des 2026');
});
