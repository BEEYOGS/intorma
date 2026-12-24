/**
 * Helper rekonsiliasi tutup kasir harian studio.
 */
export function reconcileDailyCash(input: {
  openingCash: number;
  cashIn: number;
  nonCashIn: number;
  expenses: number;
  countedCash: number;
}): {
  expectedCash: number;
  variance: number;
  totalRevenue: number;
  status: 'PAS' | 'LEBIH' | 'KURANG';
} {
  const expectedCash = Math.round(input.openingCash + input.cashIn - input.expenses);
  const variance = Math.round(input.countedCash - expectedCash);
  const totalRevenue = Math.round(input.cashIn + input.nonCashIn);
  const status = variance === 0 ? 'PAS' : variance > 0 ? 'LEBIH' : 'KURANG';
  return { expectedCash, variance, totalRevenue, status };
}
