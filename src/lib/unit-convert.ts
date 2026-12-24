/**
 * Konverter satuan desain & cetak (cm, mm, m, inch, px @ DPI).
 */
export function convertFromCm(cmValue: number, dpi = 300): {
  cm: number;
  mm: number;
  m: number;
  inch: number;
  px: number;
} {
  const cm = Math.max(0, Number(cmValue) || 0);
  const safeDpi = Math.max(1, Number(dpi) || 300);
  const inch = cm / 2.54;
  return {
    cm: Number(cm.toFixed(2)),
    mm: Number((cm * 10).toFixed(1)),
    m: Number((cm / 100).toFixed(3)),
    inch: Number(inch.toFixed(2)),
    px: Math.round(inch * safeDpi),
  };
}
