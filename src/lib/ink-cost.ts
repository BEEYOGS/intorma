/**
 * Estimator konsumsi tinta (mL) dan biaya tinta per m² cetak digital.
 */
export function estimateInkCost(input: {
  areaM2: number;
  coveragePercent: number;
  mlPerM2AtFull?: number;
  costPerMl?: number;
}): { mlUsed: number; totalCost: number } {
  const area = Math.max(0, Number(input.areaM2) || 0);
  const cov = Math.max(0, Math.min(400, Number(input.coveragePercent) || 0)) / 100;
  const baseMl = Math.max(1, input.mlPerM2AtFull ?? 18);
  const costMl = Math.max(0, input.costPerMl ?? 350);
  const mlUsed = Number((area * cov * baseMl).toFixed(1));
  return { mlUsed, totalCost: Math.round(mlUsed * costMl) };
}
