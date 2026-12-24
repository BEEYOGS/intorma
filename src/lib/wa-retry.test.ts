import test from 'node:test';
import assert from 'node:assert/strict';
import { WA_BASE_DELAY_MS, WA_MAX_DELAY_MS, computeWaRetryDecision } from './wa-retry';

test('computeWaRetryDecision menandai sent saat gateway sukses', () => {
  const res = computeWaRetryDecision({ ok: true, currentRetryCount: 2, now: 1000 });
  assert.deepEqual(res, { status: 'sent', retryCount: 2, nextRetryAt: null });
});

test('computeWaRetryDecision memakai exponential backoff hingga batas maxRetries', () => {
  const now = 1_700_000_000_000;
  const r1 = computeWaRetryDecision({ ok: false, currentRetryCount: 0, now, maxRetries: 3 });
  assert.equal(r1.status, 'pending');
  assert.equal(r1.retryCount, 1);
  assert.equal(Date.parse(r1.nextRetryAt!) - now, WA_BASE_DELAY_MS);

  const r2 = computeWaRetryDecision({ ok: false, currentRetryCount: 1, now, maxRetries: 3 });
  assert.equal(r2.status, 'pending');
  assert.equal(r2.retryCount, 2);
  assert.equal(Date.parse(r2.nextRetryAt!) - now, WA_BASE_DELAY_MS * 2);

  const r3 = computeWaRetryDecision({ ok: false, currentRetryCount: 2, now, maxRetries: 3 });
  assert.equal(r3.status, 'failed');
  assert.equal(r3.retryCount, 3);
  assert.equal(r3.nextRetryAt, null);

  const capped = computeWaRetryDecision({ ok: false, currentRetryCount: 10, now, maxRetries: 20 });
  assert.equal(Date.parse(capped.nextRetryAt!) - now, WA_MAX_DELAY_MS);
});
