/**
 * Pemeriksa arah serat kertas (grain direction) untuk lipatan & cover buku anti-retak.
 */
export function checkPaperGrain(input: {
  sheetWidthCm: number;
  sheetHeightCm: number;
  grainAxis: 'width' | 'height';
  foldAxis: 'width' | 'height';
}): { aligned: boolean; advice: string } {
  const aligned = input.grainAxis === input.foldAxis;
  return {
    aligned,
    advice: aligned
      ? 'Sejajar serat — hasil lipatan rapi dan tidak mudah retak.'
      : 'Melawan serat — disarankan scoring/creasing terlebih dahulu agar tinta tidak pecah.',
  };
}
