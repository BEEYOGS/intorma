import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIdempotencyKey, isValidIdempotencyKey } from './idempotency-key';

test('buildIdempotencyKey deterministik dan membedakan namespace/input', () => {
  const a = buildIdempotencyKey('wa', 'INT-001', 'order_paid');
  const b = buildIdempotencyKey('wa', 'INT-001', 'order_paid');
  const c = buildIdempotencyKey('wa', 'INT-002', 'order_paid');
  const d = buildIdempotencyKey('webhook', 'INT-001', 'order_paid');

  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.notEqual(a, d);
  assert.equal(isValidIdempotencyKey(a), true);
  assert.equal(isValidIdempotencyKey('invalid-key'), false);
});
