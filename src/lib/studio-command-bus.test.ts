import test from 'node:test';
import assert from 'node:assert/strict';
import { formatStudioEventSummary, STUDIO_EVENT_REGISTRY } from './studio-command-bus.ts';

test('STUDIO_EVENT_REGISTRY memuat 6 event kanonik dan formatter ringkasan valid', () => {
  assert.equal(Object.keys(STUDIO_EVENT_REGISTRY).length, 6);
  const msg = formatStudioEventSummary('BOTTLENECK_DETECTED', 'Large Format', 'Utilisasi 150%');
  assert.equal(msg, '[CRITICAL] Bottleneck Produksi (Large Format) — Utilisasi 150%');
});
