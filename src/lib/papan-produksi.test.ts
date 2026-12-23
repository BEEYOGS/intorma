import test from 'node:test';
import assert from 'node:assert/strict';
import { urutkanPapan, kelompokkanPerTahap, hitungTerlambat, prioritasValid, itemPapanDariOrder, type ItemPapan } from './papan-produksi';

function item(partial: Partial<ItemPapan> & Pick<ItemPapan, 'code'>): ItemPapan {
  return {
    stage: 'dikerjakan',
    priority: 'normal',
    dueAt: null,
    createdAt: '2024-01-01T00:00:00.000Z',
    ...partial,
  };
}

test('prioritas urgent dulu', () => {
  const items = [
    { code: 'A', stage: 'production', priority: 'normal' as const, dueAt: null, createdAt: '2024-01-01' },
    { code: 'B', stage: 'production', priority: 'urgent' as const, dueAt: null, createdAt: '2024-01-02' },
  ];
  const sorted = urutkanPapan(items);
  assert.equal(sorted[0].code, 'B');
});

test('tenggat lebih dekat dulu saat prioritas sama', () => {
  const items = [
    { code: 'A', stage: 'production', priority: 'normal' as const, dueAt: '2024-01-10', createdAt: '2024-01-01' },
    { code: 'B', stage: 'production', priority: 'normal' as const, dueAt: '2024-01-05', createdAt: '2024-01-02' },
  ];
  const sorted = urutkanPapan(items);
  assert.equal(sorted[0].code, 'B');
});

test('kelompokkan per tahap', () => {
  const items = [
    { code: 'A', stage: 'qc', priority: 'normal' as const, dueAt: null, createdAt: '2024-01-01' },
    { code: 'B', stage: 'production', priority: 'normal' as const, dueAt: null, createdAt: '2024-01-02' },
  ];
  const g = kelompokkanPerTahap(items);
  assert.equal(g.qc.length, 1);
  assert.equal(g.production.length, 1);
});

test('hitung terlambat', () => {
  const items = [
    { code: 'A', stage: 'production', priority: 'normal' as const, dueAt: '2020-01-01', createdAt: '2024-01-01' },
    { code: 'B', stage: 'done', priority: 'normal' as const, dueAt: '2020-01-01', createdAt: '2024-01-02' },
  ];
  assert.equal(hitungTerlambat(items, new Date('2024-01-01')), 1);
});

test('prioritasValid', () => {
  assert.equal(prioritasValid('urgent'), true);
  assert.equal(prioritasValid('foo'), false);
});

test('itemPapanDariOrder memetakan order dan menormalkan prioritas non-urgent', () => {
  const dariOrder = (priority?: 'normal' | 'urgent') =>
    itemPapanDariOrder({
      code: 'INT-1',
      status: 'dikerjakan',
      priority,
      deadline_at: '2024-02-01T00:00:00.000Z',
      created_at: '2024-01-01T00:00:00.000Z',
    });
  assert.deepEqual(dariOrder('urgent'), {
    code: 'INT-1',
    stage: 'dikerjakan',
    priority: 'urgent',
    dueAt: '2024-02-01T00:00:00.000Z',
    createdAt: '2024-01-01T00:00:00.000Z',
  });
  assert.equal(dariOrder('normal').priority, 'normal');
  assert.equal(dariOrder(undefined).priority, 'normal');
});

test('urutkanPapan deterministik saat prioritas, tenggat, dan tanggal dibuat sama', () => {
  const sorted = urutkanPapan([
    item({ code: 'C' }),
    item({ code: 'A' }),
    item({ code: 'B' }),
  ]);
  assert.deepEqual(sorted.map((i) => i.code), ['A', 'B', 'C']);
});

test('tanggal tenggat atau tanggal dibuat rusak dianggap paling akhir', () => {
  const sorted = urutkanPapan([
    item({ code: 'rusak', dueAt: 'bukan-tanggal' }),
    item({ code: 'kosong', dueAt: null }),
    item({ code: 'awal', dueAt: '2024-01-02T00:00:00.000Z' }),
  ]);
  assert.deepEqual(sorted.map((i) => i.code), ['awal', 'kosong', 'rusak']);
  const tanpaTanggal = urutkanPapan([
    item({ code: 'B', createdAt: 'rusak' }),
    item({ code: 'A', createdAt: '2024-01-01T00:00:00.000Z' }),
  ]);
  assert.equal(tanpaTanggal[0].code, 'A');
});

test('hitungTerlambat mengecualikan semua status tuntas dan tanggal rusak', () => {
  const now = new Date('2024-03-01T00:00:00.000Z');
  const items = [
    item({ code: 'lambat', stage: 'dikerjakan', dueAt: '2024-02-01T00:00:00.000Z' }),
    item({ code: 'selesai', stage: 'selesai', dueAt: '2024-02-01T00:00:00.000Z' }),
    item({ code: 'batal', stage: 'batal', dueAt: '2024-02-01T00:00:00.000Z' }),
    item({ code: 'done', stage: 'done', dueAt: '2024-02-01T00:00:00.000Z' }),
    item({ code: 'cancelled', stage: 'cancelled', dueAt: '2024-02-01T00:00:00.000Z' }),
    item({ code: 'rusak', stage: 'revisi', dueAt: 'bukan-tanggal' }),
  ];
  assert.equal(hitungTerlambat(items, now), 1);
});

test('kelompokkanPerTahap mengurutkan tiap tahap dengan prioritas lebih dulu', () => {
  const grouped = kelompokkanPerTahap([
    item({ code: 'normal', stage: 'revisi', priority: 'normal' }),
    item({ code: 'urgent', stage: 'revisi', priority: 'urgent' }),
    item({ code: 'lain', stage: 'dikerjakan', priority: 'rendah' }),
  ]);
  assert.deepEqual(grouped.revisi.map((i) => i.code), ['urgent', 'normal']);
  assert.deepEqual(grouped.dikerjakan.map((i) => i.code), ['lain']);
});
