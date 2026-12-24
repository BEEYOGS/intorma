import test from 'node:test';
import assert from 'node:assert/strict';
import { formatSlaCountdown } from './sla-countdown.ts';

test('formatSlaCountdown memformat status terlambat, mendesak, dan aman', () => {
  const now = Date.UTC(2026, 11, 24, 10, 0, 0);
  const late = formatSlaCountdown(new Date(now - 125 * 60_000).toISOString(), now);
  assert.equal(late.overdue, true);
  assert.match(late.label, /Terlambat 2 jam 5 mnt/);

  const soon = formatSlaCountdown(new Date(now + 180 * 60_000).toISOString(), now);
  assert.equal(soon.overdue, false);
  assert.equal(soon.urgent, true);
  assert.match(soon.label, /Tersisa 3 jam/);

  const calm = formatSlaCountdown(new Date(now + 49 * 60 * 60_000).toISOString(), now);
  assert.equal(calm.urgent, false);
  assert.match(calm.label, /Tersisa 2 hari 1 jam/);
});
