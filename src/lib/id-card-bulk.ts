/**
 * Kalkulator ID Card PVC / Member Card / E-Money custom.
 */
export function estimateIdCardBulk(input: {
  qty: number;
  doubleSided?: boolean;
  withHolder?: boolean;
  withQrSerial?: boolean;
}): { unitPrice: number; totalPrice: number } {
  const qty = Math.max(1, Math.floor(input.qty || 1));
  let base = 8500;
  if (input.doubleSided) base += 2500;
  if (input.withHolder) base += 4000;
  if (input.withQrSerial) base += 1500;
  const disc = qty >= 200 ? 0.22 : qty >= 100 ? 0.15 : qty >= 50 ? 0.1 : qty >= 20 ? 0.05 : 0;
  const unitPrice = Math.round(base * (1 - disc));
  return { unitPrice, totalPrice: unitPrice * qty };
}
