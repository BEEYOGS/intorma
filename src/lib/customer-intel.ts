/**
 * Intelijen pelanggan untuk halaman admin Pelanggan.
 *
 * Menggabungkan tiga mesin murni yang sudah ada menjadi satu profil yang siap
 * dipakai UI:
 *  - `rfm-engine`        -> skor Recency / Frequency / Monetary (1–5)
 *  - `churn-predictor`   -> risiko churn 0–100 + rekomendasi aksi
 *  - `crm-segment`       -> segmen VIP / Repeat / Berisiko / Baru + saran aksi
 *
 * Semua fungsi deterministik: `now` selalu bisa diberikan agar hasil tes tidak
 * bergantung jam dinding. Tidak ada efek samping dan input tidak dimutasi.
 */
import { predictCustomerChurn } from './churn-predictor';
import { classifyCustomerSegment, type CustomerSegment } from './crm-segment';
import { computeRfmScore, type RfmSegment } from './rfm-engine';

export type FollowUpPriority = 'TINGGI' | 'SEDANG' | 'RENDAH';

export interface CustomerIntelInput {
  name: string;
  orders: number;
  spent: number;
  first_at: string;
  last_at: string;
}

export interface CustomerIntel {
  daysSinceLastOrder: number;
  avgCycleDays: number;
  rfm: {
    r: number;
    f: number;
    m: number;
    total: number;
    segment: RfmSegment;
    label: string;
  };
  churn: {
    riskScore: number;
    band: 'SEHAT' | 'PERHATIAN' | 'BERISIKO';
    label: string;
    recommendedAction: string;
  };
  segment: {
    id: CustomerSegment;
    label: string;
    actionHint: string;
  };
  priority: FollowUpPriority;
  priorityLabel: string;
  priorityScore: number;
  priorityReason: string;
  followUpMessage: string;
}

export const FOLLOW_UP_PRIORITY_LABEL: Record<FollowUpPriority, string> = {
  TINGGI: 'Prioritas tinggi',
  SEDANG: 'Perlu follow-up',
  RENDAH: 'Tidak mendesak',
};

const RFM_LABEL: Record<RfmSegment, string> = {
  CHAMPION: 'Champion',
  LOYAL: 'Loyal',
  POTENTIAL: 'Potensial',
  AT_RISK: 'Mulai Pudar',
  HIBERNATING: 'Tidur Panjang',
};

const CHURN_LABEL: Record<CustomerIntel['churn']['band'], string> = {
  SEHAT: 'Aman',
  PERHATIAN: 'Perlu perhatian',
  BERISIKO: 'Risiko tinggi',
};

const DAY_MS = 86_400_000;
const DEFAULT_CYCLE_DAYS = 30;
const VIP_SPEND_BONUS = 1_500_000;

function parseTime(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function validNow(now: Date): number {
  const ms = now?.getTime?.();
  return typeof ms === 'number' && Number.isFinite(ms) ? ms : Date.now();
}

function determinePriority(
  segmentId: CustomerSegment,
  churnBand: CustomerIntel['churn']['band'],
  rfmSegment: RfmSegment,
): FollowUpPriority {
  if (churnBand === 'BERISIKO') return 'TINGGI';
  if (segmentId === 'VIP' && churnBand === 'PERHATIAN') return 'TINGGI';
  if (churnBand === 'PERHATIAN' || segmentId === 'Berisiko' || rfmSegment === 'AT_RISK') {
    return 'SEDANG';
  }
  return 'RENDAH';
}

function priorityReasonFor(
  priority: FollowUpPriority,
  segmentId: CustomerSegment,
  rfmSegment: RfmSegment,
  churn: CustomerIntel['churn'],
): string {
  if (priority === 'TINGGI') {
    return churn.band === 'BERISIKO'
      ? `Risiko churn tinggi (${churn.riskScore}%).`
      : `Pelanggan VIP mulai jarang order (risiko churn ${churn.riskScore}%).`;
  }
  if (priority === 'SEDANG') {
    if (segmentId === 'Berisiko') return 'Belum order lebih dari 90 hari.';
    if (rfmSegment === 'AT_RISK') return 'Dulu aktif, kini jarang order.';
    return `Risiko churn mulai naik (${churn.riskScore}%).`;
  }
  return 'Hubungan pelanggan sehat.';
}

function buildFollowUpMessage(
  name: string,
  segmentHint: string,
  churnAction: string,
  priority: FollowUpPriority,
): string {
  const greeting = name.trim() ? `Halo Kak ${name.trim()}` : 'Halo Kak';
  const advice = priority === 'RENDAH' ? segmentHint : `${segmentHint} ${churnAction}`;
  return `${greeting}, ini dari studio in.torma. ${advice} Balas pesan ini jika ingin dibantu cek harga dan estimasi pengerjaan.`;
}

export function buildCustomerIntel(
  customer: CustomerIntelInput,
  now: Date = new Date(),
): CustomerIntel {
  const orders = Math.max(0, Math.floor(Number(customer.orders) || 0));
  const spent = Math.max(0, Number(customer.spent) || 0);
  const nowMs = validNow(now);
  const lastMs = parseTime(customer.last_at);
  const firstMs = parseTime(customer.first_at);

  const daysSinceLastOrder =
    lastMs === null ? 0 : Math.max(0, Math.floor((nowMs - lastMs) / DAY_MS));

  let avgCycleDays = DEFAULT_CYCLE_DAYS;
  if (orders >= 2 && firstMs !== null && lastMs !== null && lastMs > firstMs) {
    const spanDays = (lastMs - firstMs) / DAY_MS;
    avgCycleDays = Math.max(7, Math.round(spanDays / (orders - 1)));
  }

  const rfmRaw = computeRfmScore({
    daysSinceLastOrder,
    orderCount: orders,
    totalSpent: spent,
  });
  const churnRaw = predictCustomerChurn({
    daysSinceLastOrder,
    avgCycleDays,
    orderCount: orders,
    unresolvedComplaints: 0,
  });
  const segmentRaw = classifyCustomerSegment({
    ordersCount: orders,
    totalSpent: spent,
    daysSinceLastOrder,
  });

  const rfm = {
    ...rfmRaw,
    label: RFM_LABEL[rfmRaw.segment],
  };
  const churn = {
    ...churnRaw,
    label: CHURN_LABEL[churnRaw.band],
  };
  const priority = determinePriority(segmentRaw.segment, churn.band, rfm.segment);
  const priorityScore = Math.min(
    100,
    Math.round(
      churn.riskScore * 0.6 +
        (15 - rfm.total) * 3 +
        (spent >= VIP_SPEND_BONUS ? 7 : 0),
    ),
  );

  return {
    daysSinceLastOrder,
    avgCycleDays,
    rfm,
    churn,
    segment: {
      id: segmentRaw.segment,
      label: segmentRaw.label,
      actionHint: segmentRaw.actionHint,
    },
    priority,
    priorityLabel: FOLLOW_UP_PRIORITY_LABEL[priority],
    priorityScore,
    priorityReason: priorityReasonFor(priority, segmentRaw.segment, rfm.segment, churn),
    followUpMessage: buildFollowUpMessage(
      customer.name,
      segmentRaw.actionHint,
      churn.recommendedAction,
      priority,
    ),
  };
}

/**
 * Urutkan dua intel untuk antrean follow-up: skor prioritas tertinggi dulu,
 * lalu risiko churn, lalu skor RFM. Mengembalikan 0 bila setara agar sort
 * stabil mempertahankan urutan asli pelanggan.
 */
export function compareCustomerIntelPriority(a: CustomerIntel, b: CustomerIntel): number {
  if (a.priorityScore !== b.priorityScore) return b.priorityScore - a.priorityScore;
  if (a.churn.riskScore !== b.churn.riskScore) return b.churn.riskScore - a.churn.riskScore;
  if (a.rfm.total !== b.rfm.total) return b.rfm.total - a.rfm.total;
  return 0;
}

/** Pelanggan terurut prioritas follow-up beserta hasil intelnya (input tidak diubah). */
export function rankCustomersByFollowUp<T extends CustomerIntelInput>(
  customers: readonly T[],
  now: Date = new Date(),
): Array<{ customer: T; intel: CustomerIntel }> {
  return customers
    .map((customer) => ({ customer, intel: buildCustomerIntel(customer, now) }))
    .sort((a, b) => compareCustomerIntelPriority(a.intel, b.intel));
}

export interface CustomerIntelSummary {
  total: number;
  needFollowUp: number;
  highPriority: number;
  mediumPriority: number;
  atRisk: number;
  vip: number;
}

/** Ringkasan cepat untuk panel intelijen di halaman admin. */
export function summarizeCustomerIntel(
  customers: readonly CustomerIntelInput[],
  now: Date = new Date(),
): CustomerIntelSummary {
  const summary: CustomerIntelSummary = {
    total: customers.length,
    needFollowUp: 0,
    highPriority: 0,
    mediumPriority: 0,
    atRisk: 0,
    vip: 0,
  };
  for (const customer of customers) {
    const intel = buildCustomerIntel(customer, now);
    if (intel.priority !== 'RENDAH') summary.needFollowUp += 1;
    if (intel.priority === 'TINGGI') summary.highPriority += 1;
    if (intel.priority === 'SEDANG') summary.mediumPriority += 1;
    if (intel.churn.band === 'BERISIKO') summary.atRisk += 1;
    if (intel.segment.id === 'VIP') summary.vip += 1;
  }
  return summary;
}
