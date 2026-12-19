import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAudit, maskSensitive } from './audit-log';

test('formatAudit', () => {
  const s = formatAudit({ actor: 'admin', action: 'LOGIN', target: 'auth', detail: 'ok', at: '2024-01-01T00:00:00Z' });
  assert.match(s, /admin :: LOGIN/);
});

test('maskSensitive', () => {
  assert.equal(maskSensitive('card 1234567890123456'), 'card 1234****3456');
});
