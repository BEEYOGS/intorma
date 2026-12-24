/**
 * Perhitungan dieline datar kemasan box (panjang × lebar × tinggi) dalam cm.
 */
export function calculateBoxDieline(input: {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  glueFlapCm?: number;
  tuckFlapCm?: number;
}): { flatWidthCm: number; flatHeightCm: number; areaCm2: number } {
  const l = Math.max(1, input.lengthCm);
  const w = Math.max(1, input.widthCm);
  const h = Math.max(1, input.heightCm);
  const glue = Math.max(1, input.glueFlapCm ?? 1.5);
  const tuck = Math.max(1, input.tuckFlapCm ?? 2);
  const flatWidthCm = Number((2 * (l + w) + glue).toFixed(1));
  const flatHeightCm = Number((h + 2 * (w + tuck)).toFixed(1));
  return { flatWidthCm, flatHeightCm, areaCm2: Math.round(flatWidthCm * flatHeightCm) };
}
