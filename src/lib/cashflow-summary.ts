export interface CashflowSummary {
  paidIncome: number;
  pendingReceivables: number;
  expenses: number;
  netCash: number;
  cashMarginPercent: number;
}

export function computeCashflowSummary(input: {
  paidIncome: number;
  pendingReceivables: number;
  expenses: number;
}): CashflowSummary {
  const paidIncome = Math.max(0, Math.round(input.paidIncome || 0));
  const pendingReceivables = Math.max(0, Math.round(input.pendingReceivables || 0));
  const expenses = Math.max(0, Math.round(input.expenses || 0));
  const netCash = paidIncome - expenses;
  const cashMarginPercent = paidIncome > 0 ? Number(((netCash / paidIncome) * 100).toFixed(1)) : 0;
  return { paidIncome, pendingReceivables, expenses, netCash, cashMarginPercent };
}
