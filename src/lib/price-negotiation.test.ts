import test from 'node:test';
import assert from 'node:assert/strict';
import { computeNegotiationLadder } from './price-negotiation.ts';

test('computeNegotiationLadder mengklasifikasi keputusan negosiasi B2B', () => {
  assert.equal(computeNegotiationLadder(50000, 100000, 95000).decision, 'TERIMA');
  assert.equal(computeNegotiationLadder(50000, 100000, 75000).decision, 'NEGO_ADMIN');
  assert.equal(computeNegotiationLadder(50000, 100000, 56000).decision, 'BUTUH_OWNER');
  assert.equal(computeNegotiationLadder(50000, 100000, 40000).decision, 'TOLAK');
});
