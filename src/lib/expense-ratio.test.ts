import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeExpenseRatio } from './expense-ratio.ts';

test('analyzeExpenseRatio mengklasifikasi SEHAT, WASPADA, dan DEFISIT', () => {
  assert.equal(analyzeExpenseRatio({ revenue: 20_000_000, materialCost: 8_000_000, payrollCost: 4_000_000, overheadCost: 2_000_000 }).health, 'SEHAT');
  assert.equal(analyzeExpenseRatio({ revenue: 10_000_000, materialCost: 6_000_000, payrollCost: 2_000_000, overheadCost: 1_000_000 }).health, 'WASPADA');
  assert.equal(analyzeExpenseRatio({ revenue: 5_000_000, materialCost: 4_000_000, payrollCost: 2_000_000, overheadCost: 1_000_000 }).health, 'DEFISIT');
});
