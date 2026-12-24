/**
 * Kalkulator ukuran potong bahan spanduk termasuk lipatan tepi (hem) atau selongsong pipa.
 */
export function calculateBannerCutSize(input: {
  finishWidthCm: number;
  finishHeightCm: number;
  hemCm?: number;
  polePocketTopBottom?: boolean;
}): {
  cutWidthCm: number;
  cutHeightCm: number;
  cutAreaM2: number;
} {
  const w = Math.max(20, Number(input.finishWidthCm) || 20);
  const h = Math.max(20, Number(input.finishHeightCm) || 20);
  const hem = Math.max(0, Number(input.hemCm ?? 4));
  const extraY = input.polePocketTopBottom ? 10 : hem;
  const cutWidthCm = Number((w + hem * 2).toFixed(1));
  const cutHeightCm = Number((h + extraY * 2).toFixed(1));
  return {
    cutWidthCm,
    cutHeightCm,
    cutAreaM2: Number(((cutWidthCm / 100) * (cutHeightCm / 100)).toFixed(2)),
  };
}
