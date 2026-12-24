/**
 * Kalkulator skala proporsional & aspek rasio agar desain tidak gepeng.
 */
export function scaleProportional(input: {
  sourceWidth: number;
  sourceHeight: number;
  targetWidth: number;
}): { targetHeight: number; ratioLabel: string } {
  const sw = Math.max(1, Number(input.sourceWidth) || 1);
  const sh = Math.max(1, Number(input.sourceHeight) || 1);
  const tw = Math.max(1, Number(input.targetWidth) || 1);
  const targetHeight = Number(((tw * sh) / sw).toFixed(1));
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const g = gcd(Math.round(sw), Math.round(sh)) || 1;
  return {
    targetHeight,
    ratioLabel: `${Math.round(sw) / g}:${Math.round(sh) / g}`,
  };
}
