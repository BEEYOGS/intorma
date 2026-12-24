/**
 * Kalkulator Target Omzet & BEP (Break-Even Point) bulanan studio.
 */
export function calculateStudioBep(input: {
  monthlyFixedCost: number;
  avgOrderValue: number;
  grossMarginPercent: number;
  workingDays?: number;
}): {
  profitPerOrder: number;
  bepOrdersMonthly: number;
  bepRevenueMonthly: number;
  ordersPerDayNeeded: number;
} {
  const fixed = Math.max(0, Number(input.monthlyFixedCost) || 0);
  const aov = Math.max(1000, Number(input.avgOrderValue) || 1000);
  const margin = Math.max(0.05, Math.min(0.95, (Number(input.grossMarginPercent) || 35) / 100));
  const days = Math.max(1, Math.floor(input.workingDays ?? 26));

  const profitPerOrder = Math.round(aov * margin);
  const bepOrdersMonthly = Math.ceil(fixed / Math.max(1, profitPerOrder));
  const bepRevenueMonthly = bepOrdersMonthly * aov;
  const ordersPerDayNeeded = Number((bepOrdersMonthly / days).toFixed(1));

  return { profitPerOrder, bepOrdersMonthly, bepRevenueMonthly, ordersPerDayNeeded };
}
