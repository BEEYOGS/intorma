import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRgbToCmykRisk } from './color-check';

test('checkRgbToCmykRisk mendeteksi risiko tinggi warna neon dan normal untuk abu-abu', () => {
  const neon = checkRgbToCmykRisk('#00FF44');
  assert.ok(neon);
  assert.equal(neon.risk, 'HIGH');

  const gray = checkRgbToCmykRisk('#555555');
  assert.ok(gray);
  assert.equal(gray.risk, 'LOW');
  assert.equal(checkRgbToCmykRisk('invalid'), null);
});
