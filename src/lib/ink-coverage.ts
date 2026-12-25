export type InkCoverageLevel = 'ringan' | 'sedang' | 'penuh';

const ML_PER_SQM_BASE: Record<InkCoverageLevel, number> = {
  ringan: 6,
  sedang: 12,
  penuh: 20,
};

export function estimateInkUsage(
  areaSqm: number,
  coverage: InkCoverageLevel,
  costPerLiterRp: number = 180_000,
  passesMultiplier: number = 1,
): { milliliters: number; estimatedCostRp: number } {
  const cleanArea = Math.max(0, areaSqm);
  const ml = cleanArea * ML_PER_SQM_BASE[coverage] * Math.max(1, passesMultiplier);
  const milliliters = Number(ml.toFixed(1));
  const estimatedCostRp = Math.round((ml / 1000) * Math.max(0, costPerLiterRp));
  return { milliliters, estimatedCostRp };
}
