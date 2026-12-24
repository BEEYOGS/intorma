/**
 * Perencana titik mata ayam (eyelet) spanduk / baliho agar jarak simetris.
 */
export function planBannerEyelets(input: {
  widthCm: number;
  heightCm: number;
  maxSpacingCm?: number;
}): {
  topCount: number;
  bottomCount: number;
  sideCountEach: number;
  totalEyelets: number;
  spacingHorizontalCm: number;
} {
  const w = Math.max(20, input.widthCm);
  const h = Math.max(20, input.heightCm);
  const maxStep = Math.max(20, input.maxSpacingCm ?? 80);

  const segmentsH = Math.max(1, Math.ceil(w / maxStep));
  const topCount = segmentsH + 1;
  const bottomCount = topCount;
  const sideCountEach = h > maxStep ? Math.max(0, Math.ceil(h / maxStep) - 1) : 0;
  const totalEyelets = topCount + bottomCount + sideCountEach * 2;
  return {
    topCount,
    bottomCount,
    sideCountEach,
    totalEyelets,
    spacingHorizontalCm: Number((w / segmentsH).toFixed(1)),
  };
}
