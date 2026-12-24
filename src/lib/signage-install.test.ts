import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateSignageInstall } from './signage-install.ts';

test('estimateSignageInstall menghitung biaya pasang tinggi dengan scaffolding', () => {
  const res = estimateSignageInstall({ areaM2: 6, distanceKm: 10, heightMeters: 5, needsScaffolding: true });
  assert.equal(res.transportFee, 50000);
  assert.equal(res.equipmentFee, 150000);
  assert.equal(res.totalFee, res.installFee + 200000);
});
