export interface BannerLayoutInput {
  widthCm: number;
  heightCm: number;
  spacingCm?: number;
  gsm?: number;
  includeSleeve?: boolean;
}

export interface BannerLayoutResult {
  areaSqm: number;
  perimeterCm: number;
  eyeletCount: number;
  topBottomCount: number;
  sideCount: number;
  sleeveLengthCm: number;
  estimatedWeightGrams: number;
}

export function calculateBannerLayout(input: BannerLayoutInput): BannerLayoutResult {
  const widthCm = Math.max(10, input.widthCm);
  const heightCm = Math.max(10, input.heightCm);
  const spacingCm = Math.max(25, input.spacingCm ?? 50);
  const gsm = Math.max(200, input.gsm ?? 340);

  const areaSqm = Number(((widthCm * heightCm) / 10_000).toFixed(2));
  const perimeterCm = Math.round(2 * (widthCm + heightCm));

  const topBottomCols = Math.max(2, Math.floor(widthCm / spacingCm) + 1);
  const sideInnerRows = Math.max(0, Math.floor(heightCm / spacingCm) - 1);
  const topBottomCount = topBottomCols * 2;
  const sideCount = sideInnerRows * 2;
  const eyeletCount = topBottomCount + sideCount;

  const sleeveLengthCm = input.includeSleeve ? Math.round(widthCm * 2) : 0;
  const estimatedWeightGrams = Math.round(areaSqm * gsm + eyeletCount * 2.5);

  return {
    areaSqm,
    perimeterCm,
    eyeletCount,
    topBottomCount,
    sideCount,
    sleeveLengthCm,
    estimatedWeightGrams,
  };
}
