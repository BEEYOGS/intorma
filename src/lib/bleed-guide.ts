/**
 * Kalkulator Bleed & Safe Area file siap cetak (mm & cm).
 */
export function calculateBleedGuide(input: {
  trimWidthCm: number;
  trimHeightCm: number;
  bleedMm?: number;
  safeMm?: number;
}): {
  canvasWidthCm: number;
  canvasHeightCm: number;
  safeWidthCm: number;
  safeHeightCm: number;
  bleedMm: number;
  safeMm: number;
} {
  const w = Math.max(1, Number(input.trimWidthCm) || 1);
  const h = Math.max(1, Number(input.trimHeightCm) || 1);
  const bleedMm = Math.max(0, Number(input.bleedMm ?? 3));
  const safeMm = Math.max(0, Number(input.safeMm ?? 5));
  const bleedCm = bleedMm / 10;
  const safeCm = safeMm / 10;

  return {
    canvasWidthCm: Number((w + bleedCm * 2).toFixed(2)),
    canvasHeightCm: Number((h + bleedCm * 2).toFixed(2)),
    safeWidthCm: Number(Math.max(0.5, w - safeCm * 2).toFixed(2)),
    safeHeightCm: Number(Math.max(0.5, h - safeCm * 2).toFixed(2)),
    bleedMm,
    safeMm,
  };
}
