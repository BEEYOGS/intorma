export interface VendorScoreInput {
  onTimePercent: number;
  qualityPercent: number;
  priceCompetitivenessPercent: number;
}

export function scoreVendor(input: VendorScoreInput): { score: number; grade: 'A' | 'B' | 'C' | 'D' } {
  const clamp = (v: number) => Math.min(100, Math.max(0, v));
  const score = Math.round(
    clamp(input.onTimePercent) * 0.4 +
      clamp(input.qualityPercent) * 0.4 +
      clamp(input.priceCompetitivenessPercent) * 0.2,
  );
  const grade = score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 55 ? 'C' : 'D';
  return { score, grade };
}
