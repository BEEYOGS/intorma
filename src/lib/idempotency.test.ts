import test from 'node:test';
import assert from 'node:assert/strict';
import { buatKunci, validasiKunci, dedup, kunciEventMidtrans } from './idempotency';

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

test('kunciEventMidtrans stabil dan memisahkan status serta nominal', () => {
  const base = {
    orderCode: 'INT-011226001',
    orderId: 'INT-011226001-P12345678',
    statusCode: '200',
    grossAmount: '150000.00',
  };
  const key = kunciEventMidtrans(base);
  assert.equal(key, kunciEventMidtrans({ ...base }));
  assert.match(key, /^midtrans:int-011226001:/);
  assert.notEqual(key, kunciEventMidtrans({ ...base, statusCode: '201' }));
  assert.notEqual(key, kunciEventMidtrans({ ...base, grossAmount: '150001.00' }));
  assert.notEqual(key, kunciEventMidtrans({ ...base, orderId: 'INT-011226001-P87654321' }));
});

test('kunciEventMidtrans kosong bila field wajib tidak lengkap', () => {
  assert.equal(kunciEventMidtrans({ orderCode: '', orderId: 'X', statusCode: '200', grossAmount: '1' }), '');
  assert.equal(kunciEventMidtrans({ orderCode: 'O', orderId: '', statusCode: '200', grossAmount: '1' }), '');
  assert.equal(kunciEventMidtrans({ orderCode: 'O', orderId: 'X', statusCode: '', grossAmount: '1' }), '');
  assert.equal(kunciEventMidtrans({ orderCode: 'O', orderId: 'X', statusCode: '200', grossAmount: '' }), '');
});
