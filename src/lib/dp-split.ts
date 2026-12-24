/**
 * Kalkulator skema pembayaran DP & Pelunasan dengan pembulatan ke ribuan terdekat.
 */
export type DpPercent = 30 | 50 | 70 | 100;

export function calculateDpSplit(totalAmount: number, dpPercent: DpPercent = 50): {
  totalAmount: number;
  dpPercent: DpPercent;
  dpAmount: number;
  remainingAmount: number;
} {
  const total = Math.max(0, Math.round(Number(totalAmount) || 0));
  if (dpPercent === 100 || total === 0) {
    return { totalAmount: total, dpPercent: 100, dpAmount: total, remainingAmount: 0 };
  }
  const rawDp = (total * dpPercent) / 100;
  const dpAmount = Math.min(total, Math.ceil(rawDp / 1000) * 1000);
  return {
    totalAmount: total,
    dpPercent,
    dpAmount,
    remainingAmount: Math.max(0, total - dpAmount),
  };
}
