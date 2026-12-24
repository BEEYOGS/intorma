/**
 * Kalkulator cetak Brosur / Flyer (A5 / A4).
 */
export function estimateBrochure(input: {
  size: 'a5' | 'a4';
  qty: number;
  doubleSided?: boolean;
  fold?: 'none' | 'bi_fold' | 'tri_fold';
}): { unitPrice: number; foldFee: number; totalPrice: number } {
  const qty = Math.max(50, Math.floor(input.qty || 50));
  const base = input.size === 'a4' ? (input.doubleSided ? 1800 : 1200) : input.doubleSided ? 1050 : 700;
  const disc = qty >= 1000 ? 0.35 : qty >= 500 ? 0.25 : qty >= 250 ? 0.15 : 0;
  const unitPrice = Math.round(base * (1 - disc));
  const foldFee = input.fold === 'tri_fold' ? qty * 250 : input.fold === 'bi_fold' ? qty * 150 : 0;
  return { unitPrice, foldFee, totalPrice: unitPrice * qty + foldFee };
}
