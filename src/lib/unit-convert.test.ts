import test from 'node:test';
import assert from 'node:assert/strict';
import { convertFromCm } from './unit-convert.ts';

test('convertFromCm mengonversi 2.54 cm = 1 inch = 300 px @ 300 DPI', () => {
  const res = convertFromCm(2.54, 300);
  assert.equal(res.inch, 1);
  assert.equal(res.px, 300);
  assert.equal(res.mm, 25.4);
});
