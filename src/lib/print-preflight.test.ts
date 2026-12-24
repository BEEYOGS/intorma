import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePrintPreflight } from './print-preflight.ts';

test('evaluatePrintPreflight menandai file 300 DPI indoor sebagai SIAP_CETAK', () => {
  const res = evaluatePrintPreflight({
    pixelWidth: 2480,
    pixelHeight: 3508,
    targetWidthCm: 21,
    targetHeightCm: 29.7,
    usage: 'indoor_a3',
  });
  assert.equal(res.grade, 'SIAP_CETAK');
  assert.ok(res.effectiveDpi >= 295);
});

test('evaluatePrintPreflight menandai gambar kecil sebagai BURAM', () => {
  const res = evaluatePrintPreflight({
    pixelWidth: 400,
    pixelHeight: 300,
    targetWidthCm: 100,
    targetHeightCm: 50,
    usage: 'outdoor_banner',
  });
  assert.equal(res.grade, 'BURAM');
});
