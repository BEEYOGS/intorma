/**
 * Panduan ukuran font minimal (cm) berdasarkan jarak baca spanduk/baliho.
 */
export function recommendedBannerFontCm(viewingDistanceMeters: number): {
  minHeadingCm: number;
  idealHeadingCm: number;
  minBodyCm: number;
} {
  const d = Math.max(1, Number(viewingDistanceMeters) || 1);
  return {
    minHeadingCm: Number((d * 2.5).toFixed(1)),
    idealHeadingCm: Number((d * 4.5).toFixed(1)),
    minBodyCm: Number((d * 1.5).toFixed(1)),
  };
}
