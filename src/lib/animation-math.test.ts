import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampAnimationProgress,
  easeOutCubicValue,
  normalizeZero,
} from './animation-math';

test('clampAnimationProgress menjepit timestamp rAF yang lebih kecil dari start ke 0', () => {
  assert.equal(clampAnimationProgress(998.2, 1000, 520), 0);
  assert.equal(clampAnimationProgress(1000, 1000, 520), 0);
  assert.equal(clampAnimationProgress(1260, 1000, 520), 0.5);
  assert.equal(clampAnimationProgress(2000, 1000, 520), 1);
  assert.equal(clampAnimationProgress(1000, 1000, 0), 1);
});

test('easeOutCubicValue dan normalizeZero tidak pernah menghasilkan -0', () => {
  const negZero = Math.round(easeOutCubicValue(0, 1, clampAnimationProgress(997.5, 1000, 520)));
  assert.equal(Object.is(negZero, 0), true);
  assert.equal(negZero.toLocaleString('id-ID'), '0');
  assert.equal(Object.is(normalizeZero(-0), 0), true);
  assert.equal(normalizeZero(-0).toLocaleString('id-ID'), '0');
  assert.equal(easeOutCubicValue(0, 100, 1), 100);
});
