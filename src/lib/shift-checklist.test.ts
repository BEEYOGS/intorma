import test from 'node:test';
import assert from 'node:assert/strict';
import { checklistByShift } from './shift-checklist';

test('checklistByShift memisahkan checklist buka dan tutup shift', () => {
  const open = checklistByShift('open');
  const close = checklistByShift('close');
  assert.ok(open.length >= 4);
  assert.ok(close.length >= 4);
  assert.ok(open.every((i) => i.shift === 'open'));
  assert.ok(close.every((i) => i.shift === 'close'));
});
