import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateQuote,
  encodeBreakdown,
  parseBreakdown,
  calculatePromoDiscount,
  getDefaultSelection,
  priceLabel,
} from './pricing';
import { INITIAL_PROMOS, INITIAL_SERVICES, INITIAL_ORDERS } from './catalog-data';
import { canTransition } from './status';
import { normalizeWA, normalizeCode, isValidCode, rupiah } from './format';
import { computeOrderMetrics, buildCustomerSummaries } from './analytics';

test('area pricing for spanduk-flexi enforces minimum area, adds unit deltas, and rounds up', () => {
  const flexi = INITIAL_SERVICES.find((s) => s.id === 'spanduk-flexi');
  assert.ok(flexi);

  // 300 x 200 cm = 6 m2; base 25.000/m2 + korea440 (+7.000/m2) = 32.000/m2 * 6 = 192.000
  // mata ayam default 4 pcs (gratis) -> tidak menambah biaya
  const quote = calculateQuote(flexi, {
    widthCm: 300,
    heightCm: 200,
    selected: { bahan: ['korea440'] },
  });

  assert.equal(quote.error, undefined);
  assert.equal(quote.area, 6);
  assert.equal(quote.price, 192_000);

  // 6 pcs mata ayam -> 2 pcs di atas gratis x 2.000 = +4.000
  const sixEyelets = calculateQuote(flexi, {
    widthCm: 300,
    heightCm: 200,
    selected: { bahan: ['korea440'], 'mata-ayam': ['6'] },
  });
  assert.equal(sixEyelets.price, 196_000);

  // Small banner 50 x 50 cm = 0.25 m2 -> billed at min_area_m2 (1 m2) -> 25.000, but min_price is 30.000
  const smallQuote = calculateQuote(flexi, {
    widthCm: 50,
    heightCm: 50,
    selected: { bahan: ['china280'] },
  });
  assert.equal(smallQuote.price, 30_000);
});

test('count option group gives the first free pcs per order and charges the rest per pcs', () => {
  const flexi = INITIAL_SERVICES.find((s) => s.id === 'spanduk-flexi');
  assert.ok(flexi);

  assert.deepEqual(getDefaultSelection(flexi)['mata-ayam'], ['4']);

  // 300 x 200 cm = 6 m2 x 25.000 = 150.000; pcs 0-4 gratis, di atasnya 2.000/pcs
  const price = (pcs: string) =>
    calculateQuote(flexi, {
      widthCm: 300,
      heightCm: 200,
      selected: { bahan: ['china280'], 'mata-ayam': [pcs] },
    });

  assert.equal(price('0').price, 150_000);
  assert.equal(price('4').price, 150_000);
  assert.equal(price('4').options.find((o) => o.group === 'mata-ayam')?.amount, 0);
  assert.equal(price('10').price, 150_000 + 6 * 2_000);
  assert.equal(price('10').options.find((o) => o.group === 'mata-ayam')?.amount, 12_000);

  const invalid = price('2.5');
  assert.ok(invalid.error);
  assert.ok(price('-1').error);
  assert.ok(price('10001').error);
});

test('per_unit pricing for kaos-dtf enforces min/max qty and calculates multi-point deltas', () => {
  const kaos = INITIAL_SERVICES.find((s) => s.id === 'kaos-dtf');
  assert.ok(kaos);

  // 10 pcs: base 650.000 + oversized 100.000 + 2 titik 100.000 + XXL 6 pcs × 5.000 = 30.000 + combed24 50.000 = 930.000
  const quote = calculateQuote(kaos, {
    selected: {
      rincian: ['s:4', 'xxl:6'],
      jenis: ['oversized'],
      titik: ['2'],
      bahan: ['combed24'],
    },
  });
  assert.equal(quote.qty, 10);
  assert.equal(quote.price, 930_000);

  const defaulted = calculateQuote(kaos, { selected: {} });
  assert.equal(defaulted.qty, 1); // default: M 1 pcs

  const allZero = calculateQuote(kaos, { selected: { rincian: [] } });
  assert.ok(allZero.error); // semua 0 tidak kembali ke default

  const badCode = calculateQuote(kaos, { selected: { rincian: ['xl:2', 'xl:3'] } });
  assert.ok(badCode.error);

  const overMax = calculateQuote(kaos, { selected: { rincian: ['m:501'] } });
  assert.ok(overMax.error);
});

test('kaos-dtf rincian ukuran menentukan jumlah pcs dan harga per ukuran', () => {
  const kaos = INITIAL_SERVICES.find((s) => s.id === 'kaos-dtf');
  assert.ok(kaos);
  const group = kaos.option_groups.find((g) => g.code === 'rincian');
  assert.ok(group);
  assert.deepEqual(parseBreakdown(group, ['m:2', 'l:3']), { m: 2, l: 3 });
  assert.equal(encodeBreakdown({ m: 2, s: 0, l: 3 }).join(','), 'm:2,l:3');
  assert.deepEqual(getDefaultSelection(kaos).rincian, ['m:1']);
});

test('ID card CR80 memakai harga per pcs dengan opsi potret dan dua sisi', () => {
  const idCard = INITIAL_SERVICES.find((s) => s.id === 'id-card');
  assert.ok(idCard);
  assert.equal(idCard.pricing_model, 'per_unit');
  assert.equal(idCard.price_from, 12_000);
  assert.equal(idCard.price_note?.includes('CR80'), true);

  const defaults = getDefaultSelection(idCard);
  assert.deepEqual(defaults.orientasi, ['lanskap']);
  assert.deepEqual(defaults.sisi, ['1sisi']);
  assert.deepEqual(defaults.bahan, ['pvc']);

  // 12.000 dasar + 5.000 dua sisi + 1.500 slot = 18.500 per kartu.
  const quote = calculateQuote(idCard, {
    qty: '1',
    selected: {
      orientasi: ['potret'],
      sisi: ['2sisi'],
      bahan: ['pvc'],
      tambahan: ['slot'],
    },
  });
  assert.equal(quote.error, undefined);
  assert.equal(quote.qty, 1);
  assert.equal(quote.price, 18_500);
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
