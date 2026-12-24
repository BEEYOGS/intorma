import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePaperWeightKg } from './paper-weight.ts';

test('calculatePaperWeightKg menghitung 500 lembar A4 80 GSM ≈ 2.5 kg', () => {
  const kg = calculatePaperWeightKg({ widthCm: 21, heightCm: 29.7, gsm: 80, sheets: 500 });
  assert.ok(kg >= 2.4 && kg <= 2.6, `berat tak terduga: ${kg}`);
});
