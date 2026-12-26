import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePrintheadMaintenance } from './ink-maintenance.ts';

test('evaluatePrintheadMaintenance memberi status SEHAT, PERAWATAN, dan SEGERA_BERSIHKAN', () => {
  assert.equal(evaluatePrintheadMaintenance({ hoursSinceLastNozzleCheck: 4, hoursSinceDeepClean: 40 }).status, 'SEHAT');
  assert.equal(evaluatePrintheadMaintenance({ hoursSinceLastNozzleCheck: 16, hoursSinceDeepClean: 40 }).status, 'PERAWATAN');
  assert.equal(evaluatePrintheadMaintenance({ hoursSinceLastNozzleCheck: 2, hoursSinceDeepClean: 140 }).status, 'SEGERA_BERSIHKAN');
});
