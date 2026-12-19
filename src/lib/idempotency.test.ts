import test from 'node:test';
import assert from 'node:assert/strict';
import { buatKunci, validasiKunci, dedup } from './idempotency';

test('buatKunci format', () => {
  assert.equal(buatKunci({ orderCode: 'O1', transactionId: 'T1', provider: 'midtrans' }), 'midtrans:o1:t1');
});

test('validasiKunci', () => {
  assert.equal(validasiKunci({ orderCode: 'O1', transactionId: 'T1', provider: 'midtrans' }), true);
  assert.equal(validasiKunci({ orderCode: '', transactionId: 'T1', provider: 'midtrans' }), false);
});

test('dedup menghapus duplikat', () => {
  const list = [
    { orderCode: 'O1', transactionId: 'T1', provider: 'midtrans' },
    { orderCode: 'O1', transactionId: 'T1', provider: 'midtrans' },
    { orderCode: 'O2', transactionId: 'T2', provider: 'midtrans' },
  ];
  assert.equal(dedup(list).length, 2);
});
