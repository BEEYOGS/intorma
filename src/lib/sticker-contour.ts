/**
 * Estimator waktu & biaya mesin cutting contour stiker.
 */
export type CutComplexity = 'kotak' | 'bulat' | 'custom';

const SEC_PER_PCS: Record<CutComplexity, number> = {
  kotak: 2.5,
  bulat: 4,
  custom: 7.5,
};

const FEE_PER_SHEET: Record<CutComplexity, number> = {
  kotak: 3000,
  bulat: 4000,
  custom: 6000,
};

export function estimateStickerContour(input: {
  qty: number;
  sheets: number;
  complexity: CutComplexity;
}): { estimatedMinutes: number; cuttingFee: number } {
  const qty = Math.max(1, Math.floor(input.qty || 1));
  const sheets = Math.max(1, Math.floor(input.sheets || 1));
  return {
    estimatedMinutes: Math.max(1, Math.ceil((qty * SEC_PER_PCS[input.complexity]) / 60)),
    cuttingFee: sheets * FEE_PER_SHEET[input.complexity],
  };
}
