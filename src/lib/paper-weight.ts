/**
 * Kalkulator berat kertas (kg) berdasarkan ukuran cm, GSM, dan jumlah lembar.
 */
export function calculatePaperWeightKg(input: {
  widthCm: number;
  heightCm: number;
  gsm: number;
  sheets: number;
}): number {
  const areaM2 = (Math.max(0, input.widthCm) / 100) * (Math.max(0, input.heightCm) / 100);
  const totalGrams = areaM2 * Math.max(0, input.gsm) * Math.max(0, input.sheets);
  return Number((totalGrams / 1000).toFixed(2));
}
