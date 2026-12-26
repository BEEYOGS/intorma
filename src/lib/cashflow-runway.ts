/**
 * Kalkulator Cashflow Runway & Cadangan Kas Studio (bulan bertahan).
 */
export function computeCashflowRunway(input: {
  cashReserve: number;
  monthlyBurn: number;
  expectedMonthlyRevenue: number;
}): { netMonthlyBurn: number; runwayMonths: number | null; status: 'AMAN' | 'WASPADA' | 'KRITIS' } {
  const reserve = Math.max(0, Number(input.cashReserve) || 0);
  const burn = Math.max(0, Number(input.monthlyBurn) || 0);
  const rev = Math.max(0, Number(input.expectedMonthlyRevenue) || 0);
  const netMonthlyBurn = Math.round(burn - rev);
  if (netMonthlyBurn <= 0) {
    return { netMonthlyBurn, runwayMonths: null, status: 'AMAN' };
  }
  const runwayMonths = Number((reserve / netMonthlyBurn).toFixed(1));
  const status = runwayMonths >= 6 ? 'AMAN' : runwayMonths >= 3 ? 'WASPADA' : 'KRITIS';
  return { netMonthlyBurn, runwayMonths, status };
}
