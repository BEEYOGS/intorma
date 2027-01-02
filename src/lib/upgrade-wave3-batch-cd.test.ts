import assert from 'node:assert/strict';
import test from 'node:test';
import { filterFaqsByKeyword } from './faq-quick-picks';
import { computeReviewInsights } from './review-insights';
import { summarizePortalOrders } from './portal-summary';
import { detectProductionBottleneck } from './production-bottleneck';
import { computeCashflowSummary } from './cashflow-summary';
import { scoreVendor } from './vendor-score';
import { assessOrderSlaRisk } from './order-sla-risk';
import { sanitizeCsvCell } from './csv-safe';

test('filterFaqsByKeyword memfilter pertanyaan secara case-insensitive', () => {
  const faqs = [
    { q: 'Berapa lama revisi?', a: 'Maksimal 2 hari kerja.' },
    { q: 'Metode pembayaran?', a: 'Transfer BCA atau QRIS.' },
  ];
  assert.equal(filterFaqsByKeyword(faqs, 'qris').length, 1);
  assert.equal(filterFaqsByKeyword(faqs, '').length, 2);
});

test('computeReviewInsights menghitung rata-rata dan persentase kepuasan', () => {
  const res = computeReviewInsights([5, 5, 4, 2]);
  assert.equal(res.total, 4);
  assert.equal(res.average, 4);
  assert.equal(res.satisfactionPercent, 75);
});

test('computeReviewInsights mempertahankan rating pecahan dan mengabaikan NaN', () => {
  const res = computeReviewInsights([5, 4.5, Number.NaN]);
  assert.equal(res.total, 2);
  assert.equal(res.average, 4.8);
  assert.equal(res.satisfactionPercent, 100);
});

test('summarizePortalOrders mengabaikan pesanan batal dari total belanja', () => {
  const res = summarizePortalOrders([
    { status: 'selesai', price: 100_000, paid: true },
    { status: 'dikerjakan', price: 50_000, paid: false },
    { status: 'batal', price: 999_000, paid: false },
  ]);
  assert.equal(res.totalOrders, 3);
  assert.equal(res.totalSpent, 150_000);
  assert.equal(res.unpaidTotal, 50_000);
});

test('detectProductionBottleneck menemukan tahap terpadat dan status overload', () => {
  const rep = detectProductionBottleneck(['menunggu', 'dikerjakan', 'dikerjakan', 'revisi'], 3);
  assert.equal(rep.bottleneckStage, 'dikerjakan');
  assert.equal(rep.overloaded, true);
  assert.equal(rep.revisionRatioPercent, 25);
});

test('computeCashflowSummary, scoreVendor, assessOrderSlaRisk, sanitizeCsvCell', () => {
  const cash = computeCashflowSummary({ paidIncome: 1_000_000, pendingReceivables: 200_000, expenses: 400_000 });
  assert.equal(cash.netCash, 600_000);
  assert.equal(cash.cashMarginPercent, 60);

  assert.equal(scoreVendor({ onTimePercent: 95, qualityPercent: 90, priceCompetitivenessPercent: 85 }).grade, 'A');
  assert.equal(assessOrderSlaRisk({ hoursLeft: 2, remainingTasks: 3, hoursPerTask: 2 }).risk, 'tinggi');
  assert.equal(sanitizeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(sanitizeCsvCell('a, "b"'), '"a, ""b"""');
});
