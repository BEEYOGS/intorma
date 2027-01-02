import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeRatings } from './review-score.ts';

test('summarizeRatings menghitung rata-rata dan distribusi bintang', () => {
  const res = summarizeRatings([5, 5, 4, 5, 3]);
  assert.equal(res.count, 5);
  assert.equal(res.average, 4.4);
  assert.equal(res.distribution[5], 3);
  assert.equal(res.distribution[4], 1);
  assert.equal(res.distribution[3], 1);
});

test('summarizeRatings mempertahankan nilai pecahan dan mengabaikan NaN', () => {
  const res = summarizeRatings([5, 4.5, Number.NaN]);
  assert.equal(res.count, 2);
  assert.equal(res.average, 4.75);
  assert.equal(res.distribution[5], 2);
});
