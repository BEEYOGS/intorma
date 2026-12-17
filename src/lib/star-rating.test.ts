import assert from 'node:assert/strict';
import test from 'node:test';
import { isiBintang } from './star-rating';

test('4.5 menghasilkan 4 bintang penuh + 1 setengah', () => {
  assert.deepEqual(isiBintang(4.5), [1, 1, 1, 1, 0.5]);
});

test('rating bulat tidak menghasilkan setengah bintang', () => {
  assert.deepEqual(isiBintang(5), [1, 1, 1, 1, 1]);
  assert.deepEqual(isiBintang(4), [1, 1, 1, 1, 0]);
  assert.deepEqual(isiBintang(0), [0, 0, 0, 0, 0]);
});

test('rating pecahan dibulatkan ke kelipatan 0,5 terdekat', () => {
  assert.deepEqual(isiBintang(4.7), [1, 1, 1, 1, 0.5]);
  assert.deepEqual(isiBintang(4.8), [1, 1, 1, 1, 1]);
  assert.deepEqual(isiBintang(3.2), [1, 1, 1, 0, 0]);
  assert.deepEqual(isiBintang(3.5), [1, 1, 1, 0.5, 0]);
});

test('nilai di luar 0..5 dan NaN dijepit dengan aman', () => {
  assert.deepEqual(isiBintang(-2), [0, 0, 0, 0, 0]);
  assert.deepEqual(isiBintang(9), [1, 1, 1, 1, 1]);
  assert.deepEqual(isiBintang(Number.NaN), [0, 0, 0, 0, 0]);
});
