import test from 'node:test';
import assert from 'node:assert/strict';
import { checkColorContrast } from './color-contrast.ts';

test('checkColorContrast menghitung hitam di atas putih = 21:1', () => {
  const res = checkColorContrast('#000000', '#ffffff');
  assert.equal(res.ratio, 21);
  assert.equal(res.aaNormal, true);
  assert.equal(res.aaaNormal, true);
});

test('checkColorContrast menandai warna kontras rendah gagal AA', () => {
  const res = checkColorContrast('#aaaaaa', '#ffffff');
  assert.equal(res.aaNormal, false);
});
