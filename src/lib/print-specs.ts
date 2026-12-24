/**
 * Kalkulasi teknis pra-cetak (pure functions tanpa I/O):
 * - Konversi ukuran cm -> px pada DPI tertentu
 * - Rekomendasi DPI berdasarkan jarak pandang
 * - Hitung kanvas total termasuk bleed / bangsi
 * - Estimasi berat paket kertas berdasarkan GSM & jumlah lembar
 */
const CM_PER_INCH = 2.54;

export function cmToPixels(cm: number, dpi: number): number {
  if (!Number.isFinite(cm) || cm <= 0 || !Number.isFinite(dpi) || dpi <= 0) return 0;
  return Math.round((cm / CM_PER_INCH) * dpi);
}

export function recommendedDpiByDistance(distanceMeters: number): number {
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 0.5) return 300;
  if (distanceMeters <= 1.5) return 200;
  if (distanceMeters <= 3) return 150;
  if (distanceMeters <= 6) return 100;
  return 72;
}

export function computeBleedCanvas(input: {
  widthCm: number;
  heightCm: number;
  bleedCm: number;
}): { finalWidthCm: number; finalHeightCm: number; canvasWidthCm: number; canvasHeightCm: number } {
  const widthCm = Math.max(0, Number(input.widthCm) || 0);
  const heightCm = Math.max(0, Number(input.heightCm) || 0);
  const bleedCm = Math.max(0, Number(input.bleedCm) || 0);
  return {
    finalWidthCm: Number(widthCm.toFixed(2)),
    finalHeightCm: Number(heightCm.toFixed(2)),
    canvasWidthCm: Number((widthCm + bleedCm * 2).toFixed(2)),
    canvasHeightCm: Number((heightCm + bleedCm * 2).toFixed(2)),
  };
}

export function estimatePaperWeightGrams(input: {
  widthCm: number;
  heightCm: number;
  gsm: number;
  sheets: number;
}): number {
  const areaM2 = (Math.max(0, input.widthCm) / 100) * (Math.max(0, input.heightCm) / 100);
  return Math.round(areaM2 * Math.max(0, input.gsm) * Math.max(0, Math.floor(input.sheets)));
}
