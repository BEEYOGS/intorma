import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateInkCoverageSurcharge } from './press-ink-surcharge.ts';

test('estimateInkCoverageSurcharge memberi surcharge pada blok warna padat & ekstra pekat', () => {
  const normal = estimateInkCoverageSurcharge({ areaM2: 3, coveragePercent: 90, baseCostPerM2: 20_000 });
  assert.equal(normal.level, 'Normal');
  assert.equal(normal.surcharge, 0);

  const dense = estimateInkCoverageSurcharge({ areaM2: 3, coveragePercent: 180, baseCostPerM2: 20_000 });
  assert.equal(dense.level, 'Padat');
  assert.ok(dense.surcharge > 0);

  const heavy = estimateInkCoverageSurcharge({ areaM2: 3, coveragePercent: 280, baseCostPerM2: 20_000 });
  assert.equal(heavy.level, 'Ekstra Pekat');
  assert.equal(heavy.finalTotal, 75_000);
});
