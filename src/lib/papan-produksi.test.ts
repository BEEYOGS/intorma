import test from 'node:test';
import assert from 'node:assert/strict';
import { urutkanPapan, kelompokkanPerTahap, hitungTerlambat, prioritasValid } from './papan-produksi';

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
