/**
 * Analyzer rasio biaya operasional bulanan vs omzet studio.
 */
export function analyzeExpenseRatio(input: {
  revenue: number;
  materialCost: number;
  payrollCost: number;
  overheadCost: number;
}): {
  totalExpense: number;
  netProfit: number;
  netMarginPercent: number;
  health: 'SEHAT' | 'WASPADA' | 'DEFISIT';
} {
  const rev = Math.max(0, Math.round(input.revenue || 0));
  const totalExpense = Math.round(
    Math.max(0, input.materialCost || 0) +
      Math.max(0, input.payrollCost || 0) +
      Math.max(0, input.overheadCost || 0),
  );
  const netProfit = rev - totalExpense;
  const netMarginPercent = rev > 0 ? Number(((netProfit / rev) * 100).toFixed(1)) : 0;
  const health = netProfit < 0 ? 'DEFISIT' : netMarginPercent < 15 ? 'WASPADA' : 'SEHAT';
  return { totalExpense, netProfit, netMarginPercent, health };
}
