import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FOLLOW_UP_NOTE_MAX,
  FOLLOW_UP_OUTCOME_OPTIONS,
  followUpOutcomeLabel,
  indexCustomerFollowUps,
  parseCustomerFollowUpInput,
  summarizeCustomerFollowUps,
} from './customer-followup';
import type { CustomerFollowUp } from './types';

const NOW = new Date('2026-06-30T10:00:00.000Z');

function record(partial: Partial<CustomerFollowUp> & Pick<CustomerFollowUp, 'id' | 'created_at'>): CustomerFollowUp {
  return {
    customer_wa: '6281200000011',
    outcome: 'terhubung',
    note: '',
    next_follow_up_at: null,
    created_by: 'admin',
    ...partial,
  };
}

test('parseCustomerFollowUpInput menerima seluruh hasil dan menormalkan catatan', () => {
  assert.equal(FOLLOW_UP_OUTCOME_OPTIONS.length, 4);
  for (const meta of FOLLOW_UP_OUTCOME_OPTIONS) {
    const parsed = parseCustomerFollowUpInput(
      { outcome: meta.id, note: '  sudah dihubungi  ', nextFollowUpAt: '' },
      NOW,
    );
    assert.equal(parsed.ok, true, `hasil ${meta.id} harus valid`);
    if (parsed.ok) {
      assert.equal(parsed.value.outcome, meta.id);
      assert.equal(parsed.value.note, 'sudah dihubungi');
      assert.equal(parsed.value.nextFollowUpAt, null);
    }
  }
});

test('parseCustomerFollowUpInput menolak hasil asing, catatan kepanjangan, dan tanggal lampau', () => {
  const outcome = parseCustomerFollowUpInput({ outcome: 'spam' }, NOW);
  assert.equal(outcome.ok, false);
  if (!outcome.ok) assert.match(outcome.error, /hasil follow-up/i);

  const tooLong = parseCustomerFollowUpInput(
    { outcome: 'minat', note: 'x'.repeat(FOLLOW_UP_NOTE_MAX + 1) },
    NOW,
  );
  assert.equal(tooLong.ok, false);
  if (!tooLong.ok) assert.match(tooLong.error, /maksimal 280/);

  const badDate = parseCustomerFollowUpInput(
    { outcome: 'minat', nextFollowUpAt: '2026-02-31' },
    NOW,
  );
  assert.equal(badDate.ok, false);
  if (!badDate.ok) assert.match(badDate.error, /tidak valid/);

  const pastDate = parseCustomerFollowUpInput(
    { outcome: 'minat', nextFollowUpAt: '2026-06-29' },
    NOW,
  );
  assert.equal(pastDate.ok, false);
  if (!pastDate.ok) assert.match(pastDate.error, /masa lalu/);

  const pastIso = parseCustomerFollowUpInput(
    { outcome: 'minat', nextFollowUpAt: '2026-06-30T09:00:00.000Z' },
    NOW,
  );
  assert.equal(pastIso.ok, false);
});

test('parseCustomerFollowUpInput menerima tanggal hari ini dan ISO masa depan dalam bentuk ISO', () => {
  const dateOnly = parseCustomerFollowUpInput(
    { outcome: 'tidak_terjawab', nextFollowUpAt: '2026-06-30' },
    NOW,
  );
  assert.equal(dateOnly.ok, true);
  if (dateOnly.ok) assert.equal(dateOnly.value.nextFollowUpAt, '2026-06-30T00:00:00.000Z');

  const iso = parseCustomerFollowUpInput(
    { outcome: 'minat', next_follow_up_at: '2026-07-02T08:30:00+07:00' },
    NOW,
  );
  assert.equal(iso.ok, true);
  if (iso.ok) assert.equal(iso.value.nextFollowUpAt, '2026-07-02T01:30:00.000Z');
});

test('indexCustomerFollowUps menormalkan WA, mengurutkan terbaru dulu, dan tidak memutasi input', () => {
  const records = [
    record({ id: 'a', customer_wa: '081200000011', created_at: '2026-06-01T00:00:00Z' }),
    record({ id: 'b', customer_wa: '6281200000011', created_at: '2026-06-10T00:00:00Z' }),
    record({ id: 'c', customer_wa: '6281200000022', created_at: '2026-06-05T00:00:00Z' }),
  ];
  const before = records.map((r) => r.id);
  const index = indexCustomerFollowUps(records);

  assert.deepEqual(index.get('6281200000011')?.map((r) => r.id), ['b', 'a']);
  assert.deepEqual(index.get('6281200000022')?.map((r) => r.id), ['c']);
  assert.deepEqual(records.map((r) => r.id), before);
});

test('summarizeCustomerFollowUps menghitung pelanggan unik serta jadwal terbaru yang terlambat/jatuh tempo', () => {
  const records = [
    // Pelanggan A: catatan lama terlambat, tetapi jadwal terbaru sudah diganti ke depan.
    record({
      id: 'a1',
      customer_wa: '081200000011',
      created_at: '2026-06-01T00:00:00Z',
      next_follow_up_at: '2026-06-05T00:00:00Z',
    }),
    record({
      id: 'a2',
      customer_wa: '6281200000011',
      created_at: '2026-06-20T00:00:00Z',
      next_follow_up_at: '2026-07-03T00:00:00Z',
    }),
    // Pelanggan B: jadwal terbaru sudah lewat -> terlambat.
    record({
      id: 'b1',
      customer_wa: '6281200000022',
      created_at: '2026-06-21T00:00:00Z',
      next_follow_up_at: '2026-06-25T00:00:00Z',
    }),
    // Pelanggan C: tanpa jadwal.
    record({ id: 'c1', customer_wa: '6281200000033', created_at: '2026-06-22T00:00:00Z' }),
  ];
  const summary = summarizeCustomerFollowUps(records, NOW);
  assert.deepEqual(summary, { total: 4, customers: 3, overdue: 1, dueSoon: 1 });
  assert.equal(followUpOutcomeLabel('minat'), 'Minat order');
  assert.equal(followUpOutcomeLabel('asing'), 'asing');
});
