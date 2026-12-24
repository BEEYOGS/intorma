import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateWasteKpi } from './waste-kpi';

test('evaluateWasteKpi menghitung persentase waste dan grade efisiensi', () => {
  assert.equal(evaluateWasteKpi({ totalJobs: 100, reprintJobs: 1 }).grade, 'A');
  assert.equal(evaluateWasteKpi({ totalJobs: 100, reprintJobs: 4 }).grade, 'B');
  assert.equal(evaluateWasteKpi({ totalJobs: 100, reprintJobs: 8 }).grade, 'C');
  assert.equal(evaluateWasteKpi({ totalJobs: 100, reprintJobs: 15 }).grade, 'D');
});
