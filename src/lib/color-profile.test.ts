import test from 'node:test';
import assert from 'node:assert/strict';
import { recommendColorProfile } from './color-profile.ts';

test('recommendColorProfile memetakan proses cetak ke ICC profile yang sesuai', () => {
  assert.match(recommendColorProfile('large_format').profile, /FOGRA39/);
  assert.match(recommendColorProfile('sublimasi').tip, /Mirror/);
});
