import test from 'node:test';
import assert from 'node:assert/strict';
import { studioCapacity, type CapacityOrder } from './capacity';

const NOW = new Date(2026, 0, 10, 12, 0, 0);

const at = (day: number, hour = 10): string => new Date(2026, 0, day, hour, 0, 0).toISOString();

const order = (overrides: Partial<CapacityOrder>): CapacityOrder => ({
  status: 'menunggu',
  deadline_at: null,
  updated_at: null as unknown as string,
  ...overrides,
});

test('metrik antrean dipisah: terlambat, hari ini, dan tiga hari ke depan', () => {
  const orders: CapacityOrder[] = [
    order({ status: 'dikerjakan', deadline_at: at(10, 18) }),
    order({ status: 'menunggu', deadline_at: at(12, 10) }),
    order({ status: 'revisi', deadline_at: at(9, 10) }),
    order({ status: 'selesai', updated_at: at(8, 9) }),
    order({ status: 'batal', deadline_at: at(20, 10) }),
  ];
  const result = studioCapacity(orders, { now: NOW, dailyCapacity: 6 });
  assert.equal(result.active, 3);
  assert.equal(result.overdue, 1);
  assert.equal(result.dueToday, 1);
  assert.equal(result.dueSoon, 1);
  assert.equal(result.completedRecent, 1);
  assert.equal(result.throughputPerDay, 0.07);
  assert.equal(result.backlogDays, 0.5);
  assert.equal(result.loadPercent, 50);
  assert.equal(result.tone, 'tenang');
  assert.equal(result.belowPlan, true);
});

test('beban di atas kapasitas ditandai padat', () => {
  const orders = Array.from({ length: 12 }, () => order({ status: 'menunggu' }));
  const result = studioCapacity(orders, { now: NOW, dailyCapacity: 6 });
  assert.equal(result.loadPercent, 200);
  assert.equal(result.tone, 'padat');
  assert.equal(result.backlogDays, 2);
  assert.equal(result.belowPlan, false, 'tanpa histori selesai tidak mengklaim di bawah rencana');
});

test('antrean kosong menghasilkan nol, bukan NaN', () => {
  const result = studioCapacity([], { now: NOW });
  assert.deepEqual(
    {
      active: result.active,
      overdue: result.overdue,
      dueToday: result.dueToday,
      dueSoon: result.dueSoon,
      throughput: result.throughputPerDay,
      backlog: result.backlogDays,
      load: result.loadPercent,
      belowPlan: result.belowPlan,
    },
    { active: 0, overdue: 0, dueToday: 0, dueSoon: 0, throughput: 0, backlog: 0, load: 0, belowPlan: false },
  );
  assert.equal(result.updatedAt, NOW.toISOString());
});

test('tenggat tidak valid diabaikan, bukan dianggap hari ini', () => {
  const result = studioCapacity(
    [order({ status: 'dikerjakan', deadline_at: 'bukan-tanggal' }), order({ deadline_at: null })],
    { now: NOW },
  );
  assert.equal(result.active, 2);
  assert.equal(result.dueToday, 0);
  assert.equal(result.dueSoon, 0);
  assert.equal(result.overdue, 0);
});

test('tenggat besok masuk dueSoon, hari ini lewat masuk overdue', () => {
  const tomorrow = new Date(2026, 0, 11, 0, 30).toISOString();
  const todayPast = new Date(2026, 0, 10, 9, 0).toISOString();
  const result = studioCapacity(
    [order({ deadline_at: tomorrow }), order({ deadline_at: todayPast })],
    { now: NOW },
  );
  assert.equal(result.dueSoon, 1);
  assert.equal(result.overdue, 1);
  assert.equal(result.dueToday, 0);
});

test('selesai di luar jendela histori tidak dihitung', () => {
  const old = new Date(2025, 11, 1, 10, 0, 0).toISOString();
  const result = studioCapacity([order({ status: 'selesai', updated_at: old })], {
    now: NOW,
    lookbackDays: 14,
  });
  assert.equal(result.completedRecent, 0);
});
