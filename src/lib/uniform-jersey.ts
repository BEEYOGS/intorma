/**
 * Kalkulator Jersey Full Print Sublimasi & Seragam Tim.
 */
export function estimateJerseyOrder(input: {
  qty: number;
  includePants?: boolean;
  longSleeve?: boolean;
  collarPolo?: boolean;
}): { unitPrice: number; discountPercent: number; totalPrice: number } {
  const qty = Math.max(1, Math.floor(input.qty || 1));
  let base = 115000;
  if (input.includePants) base += 45000;
  if (input.longSleeve) base += 20000;
  if (input.collarPolo) base += 15000;
  const discountPercent = qty >= 50 ? 18 : qty >= 24 ? 12 : qty >= 12 ? 6 : 0;
  const unitPrice = Math.round(base * (1 - discountPercent / 100));
  return { unitPrice, discountPercent, totalPrice: unitPrice * qty };
}
