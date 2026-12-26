import test from 'node:test';
import assert from 'node:assert/strict';
import { buildShiftHandoffNote } from './shift-handoff.ts';

test('buildShiftHandoffNote menyusun ringkasan operator lengkap', () => {
  const note = buildShiftHandoffNote({
    outgoingOperator: 'Raka',
    incomingOperator: 'Dina',
    completedJobs: 11,
    pendingJobs: 5,
    blockers: 'Tinta Magenta tinggal 20%',
  });
  assert.match(note, /Raka → Ke: Dina/);
  assert.match(note, /Tinta Magenta/);
});
