import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  createMidtransCharge,
  isMidtransFailed,
  isMidtransSettled,
  isSafeMidtransRedirectUrl,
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

test('isSafeMidtransRedirectUrl hanya mengizinkan domain resmi Midtrans HTTPS', () => {
  assert.equal(isSafeMidtransRedirectUrl('https://app.midtrans.com/snap/v2/vtweb/abc'), true);
  assert.equal(isSafeMidtransRedirectUrl('https://app.sandbox.midtrans.com/snap/v2/vtweb/abc'), true);
  assert.equal(isSafeMidtransRedirectUrl('http://app.midtrans.com/snap/v2/vtweb/abc'), false);
  assert.equal(isSafeMidtransRedirectUrl('https://evil.example/snap/abc'), false);
  assert.equal(isSafeMidtransRedirectUrl('javascript:alert(1)'), false);
  assert.equal(isSafeMidtransRedirectUrl(undefined), false);
});

test('createMidtransCharge fallback otomatis ke Snap saat Core API mengembalikan 402', async () => {
  process.env.MIDTRANS_SERVER_KEY = 'SB-Mid-server-TEST';
  process.env.MIDTRANS_IS_PRODUCTION = 'false';
  const origFetch = globalThis.fetch;
  const calls: string[] = [];
  let snapBody: Record<string, unknown> | null = null;
  globalThis.fetch = (async (input: URL | RequestInfo, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    if (url.includes('/v2/charge')) {
      return new Response(
        JSON.stringify({ status_code: '402', status_message: 'Payment channel is not activated.' }),
        { status: 402, headers: { 'content-type': 'application/json' } },
      );
    }
    if (typeof init?.body === 'string') {
      snapBody = JSON.parse(init.body) as Record<string, unknown>;
    }
    return new Response(
      JSON.stringify({
        token: 'snap-tok-123',
        redirect_url: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-tok-123',
      }),
      { status: 201, headers: { 'content-type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const out = await createMidtransCharge(
      { code: 'INT-301226001', price: 75000, name: 'Yogi', wa: '081234567890' },
      'qris',
      1,
    );
    assert.equal(out.viaSnap, true);
    assert.equal(out.snapToken, 'snap-tok-123');
    assert.equal(out.redirectUrl, 'https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-tok-123');
    assert.equal(calls.length, 3);
    assert.deepEqual(snapBody?.['enabled_payments'], ['other_qris', 'gopay']);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('createMidtransCharge mencoba Core API GoPay QR saat QRIS 402 sebelum fallback Snap', async () => {
  process.env.MIDTRANS_SERVER_KEY = 'SB-Mid-server-TEST';
  process.env.MIDTRANS_IS_PRODUCTION = 'false';
  const origFetch = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (input: URL | RequestInfo, init?: RequestInit) => {
    const url = String(input);
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
    calls.push(`${url}:${body.payment_type || ''}`);
    if (url.includes('/v2/charge') && body.payment_type === 'qris') {
      return new Response(
        JSON.stringify({ status_code: '402', status_message: 'Payment channel is not activated.' }),
        { status: 402, headers: { 'content-type': 'application/json' } },
      );
    }
    if (url.includes('/v2/charge') && body.payment_type === 'gopay') {
      return new Response(
        JSON.stringify({
          transaction_id: 'gp-123',
          order_id: body.transaction_details.order_id,
          transaction_status: 'pending',
          qr_string: '00020101021226300014ID.GOPAY.WWW',
        }),
        { status: 201, headers: { 'content-type': 'application/json' } },
      );
    }
    throw new Error(`Unexpected call: ${url}`);
  }) as typeof fetch;

  try {
    const out = await createMidtransCharge(
      { code: 'INT-301226001', price: 30000, name: 'Yogi', wa: '081234567890' },
      'qris',
      1,
    );
    assert.equal(out.viaSnap, false);
    assert.ok(out.qrDataUrl?.startsWith('data:image/png;base64,'));
    assert.equal(calls.length, 2);
  } finally {
    globalThis.fetch = origFetch;
  }
});
