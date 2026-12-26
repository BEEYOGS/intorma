/**
 * Full 1–5 RFM Scoring Engine (Recency, Frequency, Monetary).
 */
export type RfmSegment = 'CHAMPION' | 'LOYAL' | 'POTENTIAL' | 'AT_RISK' | 'HIBERNATING';

export function computeRfmScore(input: {
  daysSinceLastOrder: number;
  orderCount: number;
  totalSpent: number;
}): {
  r: number;
  f: number;
  m: number;
  total: number;
  segment: RfmSegment;
} {
  const d = Math.max(0, input.daysSinceLastOrder);
  const c = Math.max(0, input.orderCount);
  const s = Math.max(0, input.totalSpent);

  const r = d <= 14 ? 5 : d <= 30 ? 4 : d <= 60 ? 3 : d <= 120 ? 2 : 1;
  const f = c >= 12 ? 5 : c >= 7 ? 4 : c >= 4 ? 3 : c >= 2 ? 2 : 1;
  const m = s >= 10_000_000 ? 5 : s >= 4_000_000 ? 4 : s >= 1_500_000 ? 3 : s >= 500_000 ? 2 : 1;
  const total = r + f + m;

  let segment: RfmSegment = 'HIBERNATING';
  if (r >= 4 && f >= 4 && m >= 4) segment = 'CHAMPION';
  else if (r >= 3 && f >= 3) segment = 'LOYAL';
  else if (r >= 4 && f <= 2) segment = 'POTENTIAL';
  else if (r <= 2 && f >= 3) segment = 'AT_RISK';

  return { r, f, m, total, segment };
}
