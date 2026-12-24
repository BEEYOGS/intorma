import test from 'node:test';
import assert from 'node:assert/strict';
import { getDeliverySlotsForHour } from './delivery-slot.ts';

test('getDeliverySlotsForHour menonaktifkan slot yang sudah lewat', () => {
  const morning = getDeliverySlotsForHour(9);
  assert.equal(morning.filter((s) => s.available).length, 3);
  const afternoon = getDeliverySlotsForHour(14);
  assert.equal(afternoon[0].available, false);
  assert.equal(afternoon[1].available, false);
  assert.equal(afternoon[2].available, true);
});
