import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateInvitationOrCert } from './inv-card.ts';

test('estimateInvitationOrCert menghitung foil emas dan amplop', () => {
  const res = estimateInvitationOrCert({ kind: 'undangan', qty: 200, withGoldFoil: true, withEnvelope: true });
  assert.equal(res.totalPrice, res.unitPrice * 200);
  assert.ok(res.unitPrice > 6500);
});
