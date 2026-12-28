import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectRuleConflicts,
  evaluateRules,
  validateRule,
  type BusinessRule,
} from './rule-engine';

const reminderRule: BusinessRule = {
  id: 'rule-rem-1',
  name: 'Reminder invoice jatuh tempo',
  domain: 'billing',
  trigger: 'invoice.due_soon',
  priority: 10,
  enabled: true,
  conditions: [
    { field: 'invoice.balance_due', operator: '>', value: 0 },
    { field: 'customer.reminder_opt_in', operator: '=', value: true },
  ],
  actions: [
    { type: 'create_collection_task', target: 'finance' },
    { type: 'queue_notification', template: 'invoice_due_reminder' },
  ],
  cooldownMinutes: 1440,
};

test('rule allowlist diterima dan mengeksekusi aksi deterministik tanpa duplikasi', () => {
  assert.equal(validateRule(reminderRule).ok, true);

  const first = evaluateRules({
    rules: [reminderRule],
    trigger: 'invoice.due_soon',
    entityId: 'INV-001',
    facts: { 'invoice.balance_due': 250000, 'customer.reminder_opt_in': true },
    bucketKey: '2026-12-28',
  });
  assert.equal(first.actions.length, 2);
  assert.equal(first.skippedDuplicates.length, 0);

  const executed = new Set(first.actions.map((a) => a.idempotencyKey));
  const second = evaluateRules({
    rules: [reminderRule],
    trigger: 'invoice.due_soon',
    entityId: 'INV-001',
    facts: { 'invoice.balance_due': 250000, 'customer.reminder_opt_in': true },
    executedKeys: executed,
    bucketKey: '2026-12-28',
  });
  assert.equal(second.actions.length, 0);
  assert.equal(second.skippedDuplicates.length, 2);
});

test('rule menolak script, field tidak terdaftar, prototype traversal, dan aksi bypass approval', () => {
  const badField: BusinessRule = {
    ...reminderRule,
    id: 'bad-1',
    conditions: [{ field: '__proto__.polluted', operator: '=', value: true }],
  };
  assert.equal(validateRule(badField).ok, false);

  const badAction: BusinessRule = {
    ...reminderRule,
    id: 'bad-2',
    actions: [{ type: 'mark_paid_without_verification' as any }],
  };
  assert.equal(validateRule(badAction).ok, false);

  const badScript: BusinessRule = {
    ...reminderRule,
    id: 'bad-3',
    name: '<script>alert(1)</script>',
  };
  assert.equal(validateRule(badScript).ok, false);
});

test('detectRuleConflicts mendeteksi dua rule aktif dengan trigger dan kondisi identik', () => {
  const dup: BusinessRule = { ...reminderRule, id: 'rule-rem-2', name: 'Reminder duplikat' };
  const conflicts = detectRuleConflicts([reminderRule, dup]);
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].ruleA, 'rule-rem-1');
  assert.equal(conflicts[0].ruleB, 'rule-rem-2');
});
