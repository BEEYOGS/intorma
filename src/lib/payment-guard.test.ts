import test from 'node:test';
import assert from 'node:assert/strict';
import { bolehMasukProduksi, persentaseTerbayar } from './payment-guard';

test('lunas -> boleh', () => {
  const r = bolehMasukProduksi({ code: 'O1', paymentStatus: 'lunas', total: 100, paidAmount: 100 });
  assert.equal(r.boleh, true);
});

test('belum -> tidak boleh', () => {
  const r = bolehMasukProduksi({ code: 'O1', paymentStatus: 'belum', total: 100, paidAmount: 0 });
  assert.equal(r.boleh, false);
});

test('dp boleh jika tidak wajib lunas', () => {
  const r = bolehMasukProduksi({ code: 'O1', paymentStatus: 'dp', total: 100, paidAmount: 30 });
  assert.equal(r.boleh, true);
});

test('requiresFullPayment: dp tidak boleh', () => {
  const r = bolehMasukProduksi({ code: 'O1', paymentStatus: 'dp', total: 100, paidAmount: 30, requiresFullPaymentBeforeProduction: true });
  assert.equal(r.boleh, false);
});

test('refund -> tidak boleh', () => {
  const r = bolehMasukProduksi({ code: 'O1', paymentStatus: 'refund', total: 100, paidAmount: 0 });
  assert.equal(r.boleh, false);
});

test('persentaseTerbayar', () => {
  assert.equal(persentaseTerbayar({ code: 'O1', paymentStatus: 'dp', total: 100, paidAmount: 30 }), 30);
  assert.equal(persentaseTerbayar({ code: 'O1', paymentStatus: 'dp', total: 0, paidAmount: 0 }), 0);
});
