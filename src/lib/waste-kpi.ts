/**
 * Kalkulator KPI efisiensi produksi & tingkat cetak ulang (waste/reprint rate).
 */
export function evaluateWasteKpi(input: {
  totalJobs: number;
  reprintJobs: number;
}): { wasteRatePercent: number; efficiencyPercent: number; grade: 'A' | 'B' | 'C' | 'D' } {
  const total = Math.max(0, Math.floor(input.totalJobs || 0));
  if (total === 0) return { wasteRatePercent: 0, efficiencyPercent: 100, grade: 'A' };
  const reprints = Math.max(0, Math.min(total, Math.floor(input.reprintJobs || 0)));
  const wasteRatePercent = Number(((reprints / total) * 100).toFixed(1));
  const efficiencyPercent = Number((100 - wasteRatePercent).toFixed(1));
  const grade =
    wasteRatePercent <= 2 ? 'A' : wasteRatePercent <= 5 ? 'B' : wasteRatePercent <= 10 ? 'C' : 'D';
  return { wasteRatePercent, efficiencyPercent, grade };
}
