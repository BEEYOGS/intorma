import test from 'node:test';
import assert from 'node:assert/strict';
import { groupJobsByMedia } from './production-batcher.ts';

test('groupJobsByMedia mengelompokkan order per bahan dan mengurutkan dari luas terbesar', () => {
  const groups = groupJobsByMedia([
    { code: 'INT-1', media: 'Flexi 340g', areaM2: 3 },
    { code: 'INT-2', media: 'Stiker Vinyl', areaM2: 1.5 },
    { code: 'INT-3', media: 'Flexi 340g', areaM2: 4.5 },
  ]);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].media, 'Flexi 340g');
  assert.equal(groups[0].jobCount, 2);
  assert.equal(groups[0].totalAreaM2, 7.5);
});
