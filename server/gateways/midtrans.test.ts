import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  isMidtransFailed,
  isMidtransSettled,
  makeUniqueMidtransOrderId,
  parseMidtransExpiry,
  verifyMidtransSignature,
} from './midtrans';

test('isMidtransSettled handles settlement and capture fraud status', () => {
  assert.equal(isMidtransSettled('settlement'), true);
  assert.equal(isMidtransSettled('capture', 'accept'), true);
  assert.equal(isMidtransSettled('capture'), true);
  assert.equal(isMidtransSettled('capture', 'challenge'), false);
  assert.equal(isMidtransSettled('capture', 'deny'), false);
  assert.equal(isMidtransSettled('pending'), false);
  assert.equal(isMidtransSettled('expire'), false);
});

test('isMidtransFailed detects terminal failure statuses', () => {
  for (const status of ['deny', 'cancel', 'expire', 'failure']) {
    assert.equal(isMidtransFailed(status), true, status);
  }
  assert.equal(isMidtransFailed('pending'), false);
  assert.equal(isMidtransFailed('settlement'), false);
});

test('parseMidtransExpiry parses WIB timestamp and falls back safely', () => {
  assert.equal(
    parseMidtransExpiry('2026-12-19 10:00:00', Date.UTC(2026, 11, 19, 0, 0, 0)),
    '2026-12-19T03:00:00.000Z',
  );
  const fallback = parseMidtransExpiry(undefined, Date.UTC(2026, 11, 19, 0, 0, 0));
  assert.equal(fallback, '2026-12-19T01:00:00.000Z');
  const invalid = parseMidtransExpiry('bukan-waktu', Date.UTC(2026, 11, 19, 0, 0, 0));
  assert.equal(invalid, '2026-12-19T01:00:00.000Z');
});

test('makeUniqueMidtransOrderId is deterministic for same input', () => {
  const a = makeUniqueMidtransOrderId('INT-191225001', 'qris', 50000, 123);
  const b = makeUniqueMidtransOrderId('INT-191225001', 'qris', 50000, 123);
  const c = makeUniqueMidtransOrderId('INT-191225001', 'qris', 50000, 124);
  assert.equal(a, b);
  assert.match(a, /^INT-191225001-P[A-Z0-9]{8}$/);
  assert.notEqual(a, c);
});

test('verifyMidtransSignature rejects malformed signature and accepts valid server-key signature', () => {
  process.env.MIDTRANS_SERVER_KEY = 'SB-Mid-server-TEST';
  process.env.MIDTRANS_SIGNATURE_SECRET_KEY = '';
  const orderId = 'INT-191225001-PABC12345';
  const statusCode = '200';
  const grossAmount = '50000.00';
  const signature = crypto
    .createHash('sha512')
    .update(`${orderId}${statusCode}${grossAmount}${process.env.MIDTRANS_SERVER_KEY}`)
    .digest('hex');
  assert.equal(verifyMidtransSignature(orderId, statusCode, grossAmount, signature), true);
  assert.equal(verifyMidtransSignature(orderId, statusCode, grossAmount, 'not-hex'), false);
  assert.equal(verifyMidtransSignature(orderId, statusCode, grossAmount, '00'.repeat(64)), false);
});
