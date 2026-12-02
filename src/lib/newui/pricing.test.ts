import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateQuote, calculatePromoDiscount, priceLabel } from './pricing';
import { INITIAL_PROMOS, INITIAL_SERVICES, INITIAL_ORDERS } from './catalog-data';
import { canTransition } from './status';
import { normalizeWA, normalizeCode, isValidCode, rupiah } from './format';
import { computeOrderMetrics, buildCustomerSummaries } from './analytics';

test('area pricing for spanduk-flexi enforces minimum area, adds unit deltas, and rounds up', () => {
  const flexi = INITIAL_SERVICES.find((s) => s.id === 'spanduk-flexi');
  assert.ok(flexi);

  // 300 x 200 cm = 6 m2; base 25.000/m2 + korea440 (+7.000/m2) + mata-ayam (+2.000/m2) = 34.000/m2 * 6 = 204.000
  const quote = calculateQuote(flexi, {
    widthCm: 300,
    heightCm: 200,
    selected: {
      bahan: ['korea440'],
      finishing: ['mata-ayam'],
    },
  });

  assert.equal(quote.error, undefined);
  assert.equal(quote.area, 6);
  assert.equal(quote.price, 204_000);

  // Small banner 50 x 50 cm = 0.25 m2 -> billed at min_area_m2 (1 m2) -> 25.000, but min_price is 30.000
  const smallQuote = calculateQuote(flexi, {
    widthCm: 50,
    heightCm: 50,
    selected: { bahan: ['china280'] },
  });
  assert.equal(smallQuote.price, 30_000);
});

test('per_unit pricing for kaos-dtf enforces min/max qty and calculates multi-point deltas', () => {
  const kaos = INITIAL_SERVICES.find((s) => s.id === 'kaos-dtf');
  assert.ok(kaos);

  // 10 pcs * (65.000 base + 5.000 XXL + 10.000 dua sisi + 5.000 combed24) = 10 * 85.000 = 850.000
  const quote = calculateQuote(kaos, {
    qty: 10,
    selected: {
      ukuran: ['xxl'],
      posisi: ['dua'],
      bahan: ['combed24'],
    },
  });
  assert.equal(quote.price, 850_000);

  const invalid = calculateQuote(kaos, { qty: 0 });
  assert.ok(invalid.error);
});

test('flat package pricing for logo calculates package + optional addons', () => {
  const logo = INITIAL_SERVICES.find((s) => s.id === 'logo');
  assert.ok(logo);

  const quote = calculateQuote(logo, {
    selected: {
      paket: ['standard'], // +200.000
      tambahan: ['brandguide'], // +150.000
    },
  });
  assert.equal(quote.price, 600_000);
});

test('custom service (lain) returns helpful brief guidance instead of 0', () => {
  const custom = INITIAL_SERVICES.find((s) => s.id === 'lain');
  assert.ok(custom);
  assert.equal(priceLabel(custom), 'Sesuai brief');

  const quote = calculateQuote(custom);
  assert.equal(quote.price, null);
  assert.ok(quote.error);
});

test('promo discount enforces min_order and max_discount caps', () => {
  const hemat = INITIAL_PROMOS.find((p) => p.code === 'HEMAT10');
  assert.ok(hemat);

  const belowMin = calculatePromoDiscount(hemat, 80_000);
  assert.equal(belowMin.discount, 0);
  assert.ok(belowMin.error);

  // 10% of 1.000.000 = 100.000, capped at 75.000
  const capped = calculatePromoDiscount(hemat, 1_000_000);
  assert.equal(capped.discount, 75_000);
  assert.equal(capped.error, undefined);
});

test('status transitions prevent invalid jumps and allow valid steps', () => {
  assert.equal(canTransition('menunggu', 'dikerjakan'), true);
  assert.equal(canTransition('menunggu', 'batal'), true);
  assert.equal(canTransition('menunggu', 'selesai'), false);
  assert.equal(canTransition('dikerjakan', 'selesai'), true);
  assert.equal(canTransition('revisi', 'selesai'), true);
});

test('Indonesian formatting helpers normalize WA and order codes cleanly', () => {
  assert.equal(normalizeWA('0812-3456-7890'), '6281234567890');
  assert.equal(normalizeWA('81234567890'), '6281234567890');
  assert.equal(normalizeWA('123'), '');
  assert.equal(normalizeCode(' int-011226001 '), 'INT-011226001');
  assert.equal(isValidCode('INT-011226001'), true);
  assert.equal(isValidCode('bad'), false);
  assert.equal(rupiah(250_000), 'Rp250.000');
});

test('analytics computes revenue, unpaid amounts, and customer CRM summaries', () => {
  const metrics = computeOrderMetrics(INITIAL_ORDERS);
  assert.equal(metrics.total, 5);
  assert.equal(metrics.paidCount, 4);
  assert.equal(metrics.revenue, 540_000 + 910_000 + 220_000 + 625_000);
  assert.equal(metrics.unpaidCount, 1);
  assert.equal(metrics.unpaidAmount, 204_000);

  const customers = buildCustomerSummaries(INITIAL_ORDERS);
  const raka = customers.find((c) => c.wa === '6281234567890');
  assert.ok(raka);
  assert.equal(raka.orders, 2);
  assert.equal(raka.spent, 540_000 + 220_000);
});
