import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOwnerDailyDigest } from './whatsapp-digest.ts';

test('buildOwnerDailyDigest menyusun laporan harian WA lengkap dengan alert', () => {
  const text = buildOwnerDailyDigest({
    dateLabel: '26 Des 2026',
    revenueToday: 2_450_000,
    ordersIn: 9,
    ordersPaid: 7,
    ordersOverdue: 1,
    bottleneckLabel: 'Large Format',
    lowStockItems: ['Flexi 340g', 'Tinta Cyan'],
  });
  assert.match(text, /2\.450\.000/);
  assert.match(text, /Large Format/);
  assert.match(text, /Flexi 340g/);
});
