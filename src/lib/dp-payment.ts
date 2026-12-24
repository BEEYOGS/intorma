/**
 * Kalkulasi pembayaran bertahap / DP (murni, tanpa DOM/DB).
 */

export type DpPaymentState = 'UNPAID' | 'DP_PAID' | 'PAID';

export interface PaymentBalance {
  state: DpPaymentState;
  totalAmount: number;
  dpAmount: number;
  remainingAmount: number;
  paidPercent: number;
}

export function computePaymentBalance(input: {
  total: number | null | undefined;
  dpAmount?: number | null | undefined;
  paid?: boolean;
}): PaymentBalance {
  const totalAmount =
    typeof input.total === 'number' && Number.isFinite(input.total) && input.total > 0
      ? Math.round(input.total)
      : 0;

  if (input.paid) {
    return {
      state: 'PAID',
      totalAmount,
      dpAmount: totalAmount,
      remainingAmount: 0,
      paidPercent: totalAmount > 0 ? 100 : 0,
    };
  }

  const rawDp =
    typeof input.dpAmount === 'number' && Number.isFinite(input.dpAmount) && input.dpAmount > 0
      ? Math.round(input.dpAmount)
      : 0;
  const dpAmount = totalAmount > 0 ? Math.min(rawDp, totalAmount) : rawDp;
  const remainingAmount = Math.max(0, totalAmount - dpAmount);

  if (totalAmount > 0 && dpAmount >= totalAmount) {
    return {
      state: 'PAID',
      totalAmount,
      dpAmount: totalAmount,
      remainingAmount: 0,
      paidPercent: 100,
    };
  }

  if (dpAmount > 0) {
    return {
      state: 'DP_PAID',
      totalAmount,
      dpAmount,
      remainingAmount,
      paidPercent: totalAmount > 0 ? Math.round((dpAmount / totalAmount) * 100) : 0,
    };
  }

  return {
    state: 'UNPAID',
    totalAmount,
    dpAmount: 0,
    remainingAmount: totalAmount,
    paidPercent: 0,
  };
}
