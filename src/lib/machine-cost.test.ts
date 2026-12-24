import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateMachineCostPerHour } from './machine-cost.ts';

test('estimateMachineCostPerHour menghitung penyusutan, listrik, dan perawatan per jam', () => {
  const res = estimateMachineCostPerHour({
    purchasePrice: 50_000_000,
    lifespanHours: 5000,
    watts: 1000,
    kwhTariff: 1700,
    maintenanceMonthly: 360_000,
    hoursPerMonth: 180,
  });
  assert.equal(res.depreciationPerHour, 10000);
  assert.equal(res.electricityPerHour, 1700);
  assert.equal(res.maintenancePerHour, 2000);
  assert.equal(res.totalPerHour, 13700);
});
