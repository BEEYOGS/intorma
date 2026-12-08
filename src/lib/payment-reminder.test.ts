import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPaymentReminderMessage, isPaymentReminderEligible } from './payment-reminder';

const unpaidOrder = {
  paid: false,
  status: 'menunggu' as const,
  payment_status: 'none' as const,
  price: 204000,
};

const paymentSettings = {
  enabled: true,
  bankName: 'BCA',
  bankAccount: '1234567890',
  bankHolder: 'In Torma Studio',
  note: 'Mohon konfirmasi setelah transfer.',
};

test('payment reminder hanya tersedia untuk tagihan aktif yang belum menunggu verifikasi', () => {
  assert.equal(isPaymentReminderEligible(unpaidOrder), true);
  assert.equal(isPaymentReminderEligible({ ...unpaidOrder, payment_status: 'rejected' }), true);
  assert.equal(isPaymentReminderEligible({ ...unpaidOrder, payment_status: 'pending_review' }), false);
  assert.equal(isPaymentReminderEligible({ ...unpaidOrder, paid: true }), false);
  assert.equal(isPaymentReminderEligible({ ...unpaidOrder, status: 'selesai' }), false);
  assert.equal(isPaymentReminderEligible({ ...unpaidOrder, status: 'batal' }), false);
  assert.equal(isPaymentReminderEligible({ ...unpaidOrder, price: null }), false);
  assert.equal(isPaymentReminderEligible({ ...unpaidOrder, price: 0 }), false);
  assert.equal(isPaymentReminderEligible({ ...unpaidOrder, price: Number.NaN }), false);
});

test('payment reminder includes amount, configured bank details, note, and tracking link', () => {
  const message = buildPaymentReminderMessage({
    code: 'INT-010126001',
    name: 'Nadia',
    serviceLabel: 'Kaos DTF',
    amount: 204000,
    settings: paymentSettings,
    trackUrl: 'https://intorma.com/lacak/INT-010126001',
  });

  assert.match(message, /Halo Nadia/);
  assert.match(message, /Rp204\.000/);
  assert.match(message, /BCA: 1234567890 a\.n\. In Torma Studio/);
  assert.match(message, /Mohon konfirmasi setelah transfer/);
  assert.match(message, /https:\/\/intorma\.com\/lacak\/INT-010126001/);
});

test('payment reminder does not expose disabled bank instructions', () => {
  const message = buildPaymentReminderMessage({
    code: 'INT-010126001',
    name: 'Nadia',
    serviceLabel: 'Kaos DTF',
    amount: 204000,
    settings: { ...paymentSettings, enabled: false },
    trackUrl: 'https://intorma.com/lacak/INT-010126001',
  });

  assert.match(message, /Detail metode pembayaran tersedia/);
  assert.doesNotMatch(message, /1234567890/);
});
