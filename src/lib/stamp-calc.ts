/**
 * Kalkulator harga Stempel Flash otomatis / Stempel Kayu.
 */
export type StampType = 'flash' | 'kayu';

export function estimateStampCost(input: {
  widthMm: number;
  heightMm: number;
  type: StampType;
  colors?: number;
  qty?: number;
}): { sizeTier: string; unitPrice: number; totalPrice: number } {
  const maxDim = Math.max(Number(input.widthMm) || 10, Number(input.heightMm) || 10);
  const colors = Math.max(1, Math.min(3, Math.floor(input.colors ?? 1)));
  const qty = Math.max(1, Math.floor(input.qty ?? 1));

  let sizeTier = 'Kecil (≤35mm)';
  let base = input.type === 'flash' ? 65000 : 35000;
  if (maxDim > 55) {
    sizeTier = 'Jumbo (>55mm)';
    base = input.type === 'flash' ? 115000 : 65000;
  } else if (maxDim > 35) {
    sizeTier = 'Standar (36–55mm)';
    base = input.type === 'flash' ? 85000 : 45000;
  }

  const extraColorFee = input.type === 'flash' ? (colors - 1) * 20000 : 0;
  const unitPrice = base + extraColorFee;
  return { sizeTier, unitPrice, totalPrice: unitPrice * qty };
}
