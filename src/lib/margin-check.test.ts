import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateMarginHealth } from './margin-check.ts';

test('evaluateMarginHealth mengklasifikasi SEHAT, TIPIS, dan RUGI', () => {
  assert.equal(evaluateMarginHealth(50000, 100000).status, 'SEHAT');
  assert.equal(evaluateMarginHealth(80000, 100000).status, 'TIPIS');
  assert.equal(evaluateMarginHealth(120000, 100000).status, 'RUGI');
});
