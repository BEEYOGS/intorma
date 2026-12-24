import test from 'node:test';
import assert from 'node:assert/strict';
import { WA_QUICK_REPLIES } from './wa-quick-replies.ts';

test('WA_QUICK_REPLIES menyediakan minimal 5 template siap pakai', () => {
  assert.ok(WA_QUICK_REPLIES.length >= 5);
  for (const r of WA_QUICK_REPLIES) {
    assert.ok(r.id && r.label && r.text.length > 20);
  }
});
