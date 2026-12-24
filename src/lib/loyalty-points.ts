/**
 * Engine poin loyalitas & tier member pelanggan in.torma.
 */
export type MemberTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum';

export interface LoyaltySummary {
  tier: MemberTier;
  pointsEarned: number;
  redeemableRupiah: number;
  nextTier: MemberTier | null;
  remainingForNextTier: number;
  progressPercent: number;
}

const THRESHOLDS: Array<{ tier: MemberTier; minSpend: number; multiplier: number }> = [
  { tier: 'Platinum', minSpend: 10_000_000, multiplier: 2.0 },
  { tier: 'Gold', minSpend: 3_000_000, multiplier: 1.5 },
  { tier: 'Silver', minSpend: 1_000_000, multiplier: 1.2 },
  { tier: 'Bronze', minSpend: 0, multiplier: 1.0 },
];

export function evaluateLoyalty(totalSpendRupiah: number): LoyaltySummary {
  const spend = Math.max(0, Math.round(Number(totalSpendRupiah) || 0));
  const idx = THRESHOLDS.findIndex((t) => spend >= t.minSpend);
  const current = THRESHOLDS[idx === -1 ? THRESHOLDS.length - 1 : idx];
  const next = idx > 0 ? THRESHOLDS[idx - 1] : null;

  const basePoints = Math.floor(spend / 10_000);
  const pointsEarned = Math.round(basePoints * current.multiplier);
  const redeemableRupiah = pointsEarned * 100; // 1 poin = Rp100

  let progressPercent = 100;
  let remainingForNextTier = 0;
  if (next) {
    const span = next.minSpend - current.minSpend;
    progressPercent = Math.min(100, Math.round(((spend - current.minSpend) / span) * 100));
    remainingForNextTier = Math.max(0, next.minSpend - spend);
  }

  return {
    tier: current.tier,
    pointsEarned,
    redeemableRupiah,
    nextTier: next?.tier ?? null,
    remainingForNextTier,
    progressPercent,
  };
}
