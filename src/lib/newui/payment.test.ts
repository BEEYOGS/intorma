import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPaymentProofNote,
  parsePaymentProofNote,
  paymentMethodLabel,
} from './payment';

test('paymentMethodLabel returns readable studio payment methods', () => {
  assert.equal(paymentMethodLabel('bca'), 'Transfer BCA');
  assert.equal(paymentMethodLabel('qris'), 'QRIS Studio');
  assert.equal(paymentMethodLabel('tunai'), 'Tunai Studio');
});

test('formatPaymentProofNote serializes and parsePaymentProofNote round-trips structured proof', () => {
  const serialized = formatPaymentProofNote({
    method: 'bca',
    senderName: 'Nadia Kusuma',
    amount: 204000,
    refCode: 'TRF-8821',
    note: 'Sudah lunas DP+pelunasan',
  });

  assert.equal(
    serialized,
    '[Transfer BCA] · a.n. Nadia Kusuma · Rp204.000 · Ref:TRF-8821 · Catatan:Sudah lunas DP+pelunasan',
  );

  const parsed = parsePaymentProofNote(serialized);
  assert.equal(parsed.isStructured, true);
  assert.equal(parsed.method, 'Transfer BCA');
  assert.equal(parsed.sender, 'Nadia Kusuma');
  assert.equal(parsed.nominal, 'Rp204.000');
  assert.equal(parsed.ref, 'TRF-8821');
  assert.equal(parsed.note, 'Sudah lunas DP+pelunasan');
});

test('parsePaymentProofNote preserves free-text legacy notes gracefully', () => {
  const legacy = parsePaymentProofNote('Transfer BCA Rp150.000 a.n. Budi');
  assert.equal(legacy.isStructured, false);
  assert.equal(legacy.raw, 'Transfer BCA Rp150.000 a.n. Budi');
});
