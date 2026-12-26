/**
 * Ink coverage estimator for large-format & digital offset presses.
 */
export function estimateInkCoverageSurcharge(input: {
  areaM2: number;
  coveragePercent: number;
  baseCostPerM2: number;
}) {
  const area = Math.max(0.1, Number(input.areaM2) || 0.1);
  const cov = Math.max(5, Math.min(400, Number(input.coveragePercent) || 50));
  const base = Math.max(0, Number(input.baseCostPerM2) || 0);

  let multiplier = 1;
  let level: 'Normal' | 'Padat' | 'Ekstra Pekat' = 'Normal';
  if (cov > 240) {
    multiplier = 1.25;
    level = 'Ekstra Pekat';
  } else if (cov > 150) {
    multiplier = 1.12;
    level = 'Padat';
  }

  const baseTotal = Math.round(area * base);
  const finalTotal = Math.round(baseTotal * multiplier);
  return {
    level,
    multiplier,
    baseTotal,
    surcharge: finalTotal - baseTotal,
    finalTotal,
  };
}
