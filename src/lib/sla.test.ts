import test from 'node:test';
import assert from 'node:assert/strict';
import { sisaJam, statusSla } from './sla';

test('sisaJam', () => {
  const now = new Date('2024-01-01T00:00:00Z');
  const due = '2024-01-02T00:00:00Z';
  assert.equal(sisaJam({ dueAt: due, now }), 24);
});

test('statusSla breach', () => {
  const now = new Date('2024-01-02T00:00:00Z');
  assert.equal(statusSla({ dueAt: '2024-01-01T00:00:00Z', now }), 'breach');
});

test('statusSla warning', () => {
  const now = new Date('2024-01-01T00:00:00Z');
  assert.equal(statusSla({ dueAt: '2024-01-01T12:00:00Z', now, warnHours: 24 }), 'warning');
});

test('statusSla ok', () => {
  const now = new Date('2024-01-01T00:00:00Z');
  assert.equal(statusSla({ dueAt: '2024-01-10T00:00:00Z', now }), 'ok');
});
