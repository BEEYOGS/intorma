import test from 'node:test';
import assert from 'node:assert/strict';
import { scaleProportional } from './aspect-ratio.ts';

test('scaleProportional menjaga rasio 16:9 ke lebar 320 cm', () => {
  const res = scaleProportional({ sourceWidth: 1920, sourceHeight: 1080, targetWidth: 320 });
  assert.equal(res.targetHeight, 180);
  assert.equal(res.ratioLabel, '16:9');
});
