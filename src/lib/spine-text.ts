/**
 * Validator keterbacaan teks pada punggung buku (spine).
 */
export function validateSpineText(spineWidthMm: number): {
  canPrintText: boolean;
  maxFontPt: number;
  recommendation: string;
} {
  const mm = Math.max(0, Number(spineWidthMm) || 0);
  if (mm < 5) {
    return {
      canPrintText: false,
      maxFontPt: 0,
      recommendation: 'Terlalu tipis (<5 mm). Sebaiknya biarkan punggung buku polos tanpa teks.',
    };
  }
  const usableMm = mm - 2; // margin 1mm kiri/kanan
  const maxFontPt = Math.floor(usableMm * 2.8346);
  return {
    canPrintText: true,
    maxFontPt: Math.min(maxFontPt, 72),
    recommendation: `Aman dicetak teks punggung maksimal ${Math.min(maxFontPt, 72)} pt.`,
  };
}
