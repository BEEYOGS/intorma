import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCustomerIntel,
  compareCustomerIntelPriority,
  FOLLOW_UP_PRIORITY_LABEL,
  rankCustomersByFollowUp,
  summarizeCustomerIntel,
  type CustomerIntelInput,
} from './customer-intel';

const NOW = new Date('2026-06-30T00:00:00.000Z');

const CUSTOMER_VIP = {
  name: 'Pelanggan A',
  orders: 8,
  spent: 6_000_000,
  first_at: '2025-06-30T00:00:00.000Z',
  last_at: '2026-04-01T00:00:00.000Z',
};

const CUSTOMER_BARU = {
  name: 'Pelanggan B',
  orders: 1,
  spent: 50_000,
  first_at: '2026-06-25T00:00:00.000Z',
  last_at: '2026-06-25T00:00:00.000Z',
};

const CUSTOMER_BERISIKO = {
  name: 'Pelanggan C',
  orders: 2,
  spent: 400_000,
  first_at: '2025-12-02T00:00:00.000Z',
  last_at: '2026-01-01T00:00:00.000Z',
};

const CUSTOMER_SEDANG = {
  name: 'Pelanggan D',
  orders: 4,
  spent: 600_000,
  first_at: '2026-02-01T00:00:00.000Z',
  last_at: '2026-05-01T00:00:00.000Z',
};

test('buildCustomerIntel: VIP yang mulai jarang order dihitung lengkap dan diprioritaskan tinggi', () => {
  const intel = buildCustomerIntel(CUSTOMER_VIP, NOW);

  assert.equal(intel.daysSinceLastOrder, 90);
  assert.equal(intel.avgCycleDays, 39);
  assert.deepEqual(
    {
      r: intel.rfm.r,
      f: intel.rfm.f,
      m: intel.rfm.m,
      total: intel.rfm.total,
      segment: intel.rfm.segment,
    },
    { r: 2, f: 4, m: 4, total: 10, segment: 'AT_RISK' },
  );
  assert.equal(intel.rfm.label, 'Mulai Pudar');
  assert.equal(intel.churn.riskScore, 45);
  assert.equal(intel.churn.band, 'PERHATIAN');
  assert.equal(intel.segment.id, 'VIP');
  assert.equal(intel.segment.label, 'Pelanggan VIP');
  assert.equal(intel.priority, 'TINGGI');
  assert.equal(intel.priorityLabel, FOLLOW_UP_PRIORITY_LABEL.TINGGI);
  assert.equal(intel.priorityScore, 49);
  assert.equal(intel.priorityReason, 'Pelanggan VIP mulai jarang order (risiko churn 45%).');
  assert.match(intel.followUpMessage, /^Halo Kak Pelanggan A, ini dari studio in\.torma\./);
  assert.ok(intel.followUpMessage.includes(intel.segment.actionHint));
  assert.ok(intel.followUpMessage.includes(intel.churn.recommendedAction));
});

test('buildCustomerIntel: pelanggan baru yang sehat berstatus RENDAH dan memakai saran segmen', () => {
  const intel = buildCustomerIntel(CUSTOMER_BARU, NOW);

  assert.equal(intel.daysSinceLastOrder, 5);
  assert.equal(intel.avgCycleDays, 30);
  assert.equal(intel.rfm.total, 7);
  assert.equal(intel.rfm.segment, 'POTENTIAL');
  assert.equal(intel.churn.band, 'SEHAT');
  assert.equal(intel.churn.riskScore, 0);
  assert.equal(intel.segment.id, 'Baru');
  assert.equal(intel.priority, 'RENDAH');
  assert.equal(intel.priorityScore, 24);
  assert.equal(intel.priorityReason, 'Hubungan pelanggan sehat.');
  assert.ok(intel.followUpMessage.includes(intel.segment.actionHint));
  assert.equal(
    intel.followUpMessage.includes(intel.churn.recommendedAction),
    false,
    'draf untuk prioritas rendah tidak perlu menumpuk saran churn',
  );
});

test('buildCustomerIntel: pelanggan lama tanpa order 90+ hari berisiko churn tinggi', () => {
  const intel = buildCustomerIntel(CUSTOMER_BERISIKO, NOW);

  assert.equal(intel.daysSinceLastOrder, 180);
  assert.equal(intel.avgCycleDays, 30);
  assert.equal(intel.churn.riskScore, 65);
  assert.equal(intel.churn.band, 'BERISIKO');
  assert.equal(intel.rfm.segment, 'HIBERNATING');
  assert.equal(intel.rfm.total, 4);
  assert.equal(intel.segment.id, 'Berisiko');
  assert.equal(intel.segment.label, 'Perlu Follow-Up');
  assert.equal(intel.priority, 'TINGGI');
  assert.equal(intel.priorityScore, 72);
  assert.equal(intel.priorityReason, 'Risiko churn tinggi (65%).');
  assert.match(intel.followUpMessage, /voucher comeback 10%/);
});

test('buildCustomerIntel: churn PERHATIAN pada pelanggan repeat berstatus SEDANG', () => {
  const intel = buildCustomerIntel(CUSTOMER_SEDANG, NOW);

  assert.equal(intel.daysSinceLastOrder, 60);
  assert.equal(intel.avgCycleDays, 30);
  assert.equal(intel.churn.riskScore, 45);
  assert.equal(intel.churn.band, 'PERHATIAN');
  assert.equal(intel.segment.id, 'Repeat');
  assert.equal(intel.rfm.segment, 'LOYAL');
  assert.equal(intel.priority, 'SEDANG');
  assert.equal(intel.priorityReason, 'Risiko churn mulai naik (45%).');
});

test('rankCustomersByFollowUp: urut skor prioritas tanpa mengubah array masukan', () => {
  const inputs = [
    { ...CUSTOMER_BARU, wa: '0811' },
    { ...CUSTOMER_VIP, wa: '0812' },
    { ...CUSTOMER_BERISIKO, wa: '0813' },
  ];
  const ranked = rankCustomersByFollowUp(inputs, NOW);

  assert.deepEqual(
    ranked.map((entry) => entry.customer.wa),
    ['0813', '0812', '0811'],
  );
  assert.deepEqual(
    ranked.map((entry) => entry.intel.priorityScore),
    [72, 49, 24],
  );
  assert.deepEqual(
    inputs.map((customer) => customer.wa),
    ['0811', '0812', '0813'],
    'array asli tidak boleh ikut terurut',
  );
});

test('compareCustomerIntelPriority: tie-break risiko churn lalu RFM lalu 0', () => {
  const dasar = buildCustomerIntel(CUSTOMER_BARU, NOW);
  const sama = buildCustomerIntel(CUSTOMER_BARU, NOW);
  assert.equal(compareCustomerIntelPriority(dasar, sama), 0);

  const risikoLebihTinggi = {
    ...dasar,
    priorityScore: dasar.priorityScore,
    churn: { ...dasar.churn, riskScore: dasar.churn.riskScore + 10 },
  };
  assert.ok(compareCustomerIntelPriority(risikoLebihTinggi, dasar) < 0);
  assert.ok(compareCustomerIntelPriority(dasar, risikoLebihTinggi) > 0);

  const rfmLebihTinggi = {
    ...dasar,
    rfm: { ...dasar.rfm, total: dasar.rfm.total + 2 },
  };
  assert.ok(compareCustomerIntelPriority(rfmLebihTinggi, dasar) < 0);
});

test('summarizeCustomerIntel: menghitung prioritas, risiko churn, dan VIP', () => {
  const summary = summarizeCustomerIntel(
    [CUSTOMER_BARU, CUSTOMER_VIP, CUSTOMER_BERISIKO, CUSTOMER_SEDANG],
    NOW,
  );

  assert.deepEqual(summary, {
    total: 4,
    needFollowUp: 3,
    highPriority: 2,
    mediumPriority: 1,
    atRisk: 1,
    vip: 1,
  });
});

test('buildCustomerIntel: input kosong, tanggal rusak, dan tanggal masa depan tidak menghasilkan NaN', () => {
  const rusak: CustomerIntelInput = {
    name: 'Tanpa Tanggal',
    orders: -3,
    spent: -500_000,
    first_at: '',
    last_at: 'bukan-tanggal',
  };
  const intel = buildCustomerIntel(rusak, NOW);
  assert.equal(intel.daysSinceLastOrder, 0);
  assert.equal(intel.avgCycleDays, 30);
  assert.equal(intel.segment.id, 'Baru');
  assert.equal(intel.priority, 'RENDAH');
  for (const nilai of [
    intel.rfm.r,
    intel.rfm.f,
    intel.rfm.m,
    intel.rfm.total,
    intel.churn.riskScore,
    intel.priorityScore,
    intel.daysSinceLastOrder,
    intel.avgCycleDays,
  ]) {
    assert.equal(Number.isFinite(nilai), true, `nilai tidak valid: ${nilai}`);
  }

  const masaDepan = buildCustomerIntel(
    { ...CUSTOMER_BARU, name: '   ', last_at: '2027-01-01T00:00:00.000Z' },
    NOW,
  );
  assert.equal(masaDepan.daysSinceLastOrder, 0);
  assert.match(masaDepan.followUpMessage, /^Halo Kak, ini dari studio in\.torma\./);

  assert.equal(
    buildCustomerIntel(CUSTOMER_VIP, NOW).priorityScore,
    buildCustomerIntel({ ...CUSTOMER_VIP }, new Date(NOW.getTime())).priorityScore,
  );
});
