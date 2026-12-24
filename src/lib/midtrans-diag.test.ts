import test from 'node:test';
import assert from 'node:assert/strict';
import { diagnoseMidtransError } from './midtrans-diag.ts';

test('diagnoseMidtransError memetakan kode 401, 402, dan 406 ke saran yang jelas', () => {
  assert.match(diagnoseMidtransError('401', 'Access denied'), /MIDTRANS_SERVER_KEY/);
  assert.match(diagnoseMidtransError('402', 'Payment channel is not activated'), /belum diaktifkan/);
  assert.match(diagnoseMidtransError('406', 'Duplicate order_id'), /duplikat/);
  assert.equal(diagnoseMidtransError('200', 'OK'), '');
});
