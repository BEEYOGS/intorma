/**
 * Evaluator kelayakan file cetak (Preflight DPI & Bleed check).
 */
export type PreflightGrade = 'SIAP_CETAK' | 'CUKUP' | 'BURAM';

export function evaluatePrintPreflight(input: {
  pixelWidth: number;
  pixelHeight: number;
  targetWidthCm: number;
  targetHeightCm: number;
  usage: 'indoor_a3' | 'outdoor_banner';
}): {
  dpiX: number;
  dpiY: number;
  effectiveDpi: number;
  grade: PreflightGrade;
  recommendedPxWidth: number;
  recommendedPxHeight: number;
  advice: string;
} {
  const pw = Math.max(1, Number(input.pixelWidth) || 1);
  const ph = Math.max(1, Number(input.pixelHeight) || 1);
  const twIn = Math.max(0.5, Number(input.targetWidthCm) || 1) / 2.54;
  const thIn = Math.max(0.5, Number(input.targetHeightCm) || 1) / 2.54;

  const dpiX = Math.round(pw / twIn);
  const dpiY = Math.round(ph / thIn);
  const effectiveDpi = Math.min(dpiX, dpiY);

  const ideal = input.usage === 'indoor_a3' ? 300 : 100;
  const minOk = input.usage === 'indoor_a3' ? 150 : 60;

  let grade: PreflightGrade = 'BURAM';
  let advice = `Resolusi terlalu rendah (${effectiveDpi} DPI). Disarankan minimal ${minOk} DPI agar tidak pecah.`;
  if (effectiveDpi >= ideal) {
    grade = 'SIAP_CETAK';
    advice = `Mantap! File sangat tajam (${effectiveDpi} DPI) dan siap naik cetak.`;
  } else if (effectiveDpi >= minOk) {
    grade = 'CUKUP';
    advice = `Cukup layak cetak (${effectiveDpi} DPI). Untuk ketajaman maksimal gunakan ${ideal} DPI.`;
  }

  return {
    dpiX,
    dpiY,
    effectiveDpi,
    grade,
    recommendedPxWidth: Math.round(twIn * ideal),
    recommendedPxHeight: Math.round(thIn * ideal),
    advice,
  };
}
