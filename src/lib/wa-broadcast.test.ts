import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeBroadcastList } from './wa-broadcast.ts';

test('sanitizeBroadcastList menormalisasi, deduplikasi, dan membuang nomor invalid', () => {
  const res = sanitizeBroadcastList('0896-1760-7952\n6289617607952, 081234567890; abc; 123', 10);
  assert.deepEqual(res.validNumbers, ['6289617607952', '6281234567890']);
  assert.equal(res.duplicateCount, 1);
  assert.equal(res.invalidCount, 2);
  assert.equal(res.truncatedCount, 0);
});
