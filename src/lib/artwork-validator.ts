export type ArtworkQuality = 'tajam' | 'cukup' | 'kurang' | 'buram';

export interface ArtworkCheckInput {
  pixelWidth: number;
  pixelHeight: number;
  printWidthCm: number;
  printHeightCm: number;
  isLargeFormat?: boolean;
}

export interface ArtworkCheckResult {
  dpiX: number;
  dpiY: number;
  effectiveDpi: number;
  quality: ArtworkQuality;
  aspectMismatchPercent: number;
  readyToPrint: boolean;
  warnings: string[];
}

export function validateArtworkResolution(input: ArtworkCheckInput): ArtworkCheckResult {
  const wIn = Math.max(0.1, input.printWidthCm / 2.54);
  const hIn = Math.max(0.1, input.printHeightCm / 2.54);
  const dpiX = Math.round(Math.max(0, input.pixelWidth) / wIn);
  const dpiY = Math.round(Math.max(0, input.pixelHeight) / hIn);
  const effectiveDpi = Math.min(dpiX, dpiY);

  const imgRatio = input.pixelHeight > 0 ? input.pixelWidth / input.pixelHeight : 1;
  const printRatio = input.printHeightCm > 0 ? input.printWidthCm / input.printHeightCm : 1;
  const aspectMismatchPercent = Number(
    (Math.abs(imgRatio - printRatio) / Math.max(0.01, printRatio) * 100).toFixed(1),
  );

  const minGood = input.isLargeFormat ? 72 : 150;
  const minSharp = input.isLargeFormat ? 100 : 300;

  let quality: ArtworkQuality = 'buram';
  if (effectiveDpi >= minSharp) quality = 'tajam';
  else if (effectiveDpi >= minGood) quality = 'cukup';
  else if (effectiveDpi >= Math.floor(minGood * 0.6)) quality = 'kurang';

  const warnings: string[] = [];
  if (effectiveDpi < minGood) {
    warnings.push(`Resolusi efektif ${effectiveDpi} DPI terlalu rendah (disarankan minimal ${minGood} DPI).`);
  }
  if (aspectMismatchPercent > 8) {
    warnings.push(`Rasio gambar berbeda ${aspectMismatchPercent}% dari ukuran cetak; berisiko terpotong atau gepeng.`);
  }

  return {
    dpiX,
    dpiY,
    effectiveDpi,
    quality,
    aspectMismatchPercent,
    readyToPrint: effectiveDpi >= minGood && aspectMismatchPercent <= 15,
    warnings,
  };
}
