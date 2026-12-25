export type DownPaymentPercent = 30 | 50 | 70 | 100;

export interface InstallmentPlan {
  total: number;
  dpPercent: DownPaymentPercent;
  dpAmount: number;
  remainingAmount: number;
  isFullPayment: boolean;
  note: string;
}

export function calculateInstallmentPlan(
  total: number,
  dpPercent: DownPaymentPercent,
): InstallmentPlan {
  const cleanTotal = Math.max(0, Math.round(total || 0));
  const dpAmount = dpPercent === 100 ? cleanTotal : Math.round((cleanTotal * dpPercent) / 100);
  const remainingAmount = Math.max(0, cleanTotal - dpAmount);
  const isFullPayment = remainingAmount === 0;

  return {
    total: cleanTotal,
    dpPercent,
    dpAmount,
    remainingAmount,
    isFullPayment,
    note: isFullPayment
      ? 'Lunas di awal — pesanan langsung diprioritaskan hingga selesai.'
      : `Bayar DP ${dpPercent}% untuk mulai produksi, sisa ${remainingAmount > 0 ? 'dilunasi sebelum pengambilan/pengiriman' : '0'}.`,
  };
}

export function remainingAfterPayments(total: number, payments: number[]): number {
  const cleanTotal = Math.max(0, Math.round(total || 0));
  const paid = payments.reduce((sum, p) => sum + Math.max(0, Math.round(p || 0)), 0);
  return Math.max(0, cleanTotal - paid);
}
