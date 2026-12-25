import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyDeadlineUrgency } from './deadline-alerts';
import { buildDailyOwnerReport } from './daily-report';
import { classifyCustomerSegment } from './customer-segment';
import { forecastStock } from './stock-forecast';
import { createBackupSnapshot, verifyBackupSnapshot } from './export-json-backup';

test('classifyDeadlineUrgency mengelompokkan terlambat, kritis, dan aman', () => {
  const now = Date.parse('2026-12-25T10:00:00.000Z');
  assert.equal(classifyDeadlineUrgency('2026-12-25T09:00:00.000Z', now).urgency, 'terlambat');
  assert.equal(classifyDeadlineUrgency('2026-12-25T14:00:00.000Z', now).urgency, 'kritis');
  assert.equal(classifyDeadlineUrgency('2026-12-30T10:00:00.000Z', now).urgency, 'aman');
});

test('buildDailyOwnerReport memuat metrik harian dan peringatan terlambat', () => {
  const report = buildDailyOwnerReport({
    dateLabel: '25 Des 2026',
    newOrders: 12,
    completedOrders: 9,
    paidRevenue: 2_450_000,
    unpaidBalance: 600_000,
    overdueCount: 2,
  });
  assert.match(report, /25 Des 2026/);
  assert.match(report, /2\.450\.000/);
  assert.match(report, /2 pesanan/);
});

test('classifyCustomerSegment mengklasifikasikan VIP, Pasif, Repeat, Baru', () => {
  assert.equal(classifyCustomerSegment({ orderCount: 10, totalSpent: 500_000, daysSinceLastOrder: 5 }), 'VIP');
  assert.equal(classifyCustomerSegment({ orderCount: 2, totalSpent: 200_000, daysSinceLastOrder: 120 }), 'Pasif');
  assert.equal(classifyCustomerSegment({ orderCount: 4, totalSpent: 400_000, daysSinceLastOrder: 10 }), 'Repeat');
  assert.equal(classifyCustomerSegment({ orderCount: 1, totalSpent: 50_000, daysSinceLastOrder: 2 }), 'Baru');
});

test('forecastStock memicu reorder saat stok tipis', () => {
  const res = forecastStock({ currentStock: 10, avgDailyUsage: 3, leadTimeDays: 3, targetDaysCover: 14 });
  assert.equal(res.needsReorder, true);
  assert.ok(res.recommendedOrderQty > 0);
  assert.equal(res.status, 'menipis');
});

test('createBackupSnapshot dan verifyBackupSnapshot mendeteksi manipulasi data', () => {
  const snap = createBackupSnapshot([{ id: 1, name: 'Test' }]);
  assert.equal(verifyBackupSnapshot(snap), true);
  const tampered = { ...snap, data: [{ id: 1, name: 'Diubah' }] };
  assert.equal(verifyBackupSnapshot(tampered), false);
});
