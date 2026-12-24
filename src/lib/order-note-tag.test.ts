import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSpkTags } from './order-note-tag.ts';

test('buildSpkTags membentuk daftar tag SPK standar studio', () => {
  assert.deepEqual(
    buildSpkTags({ urgent: true, eyeletCount: 6, laminated: 'doff', install: true }),
    ['[KILAT]', '[MA6]', '[LAM-DOFF]', '[PASANG]'],
  );
});
