/**
 * Kalkulator Pin Peniti, Gantungan Kunci Akrilik, & Coaster custom.
 */
export type MerchItem = 'pin_44' | 'pin_58' | 'ganci_akrilik' | 'coaster';

const MERCH_BASE: Record<MerchItem, number> = {
  pin_44: 4500,
  pin_58: 5500,
  ganci_akrilik: 12000,
  coaster: 14000,
};

export function estimatePinKeychain(input: {
  item: MerchItem;
  qty: number;
  doubleSided?: boolean;
}): { unitPrice: number; totalPrice: number } {
  const qty = Math.max(10, Math.floor(input.qty || 10));
  const base = MERCH_BASE[input.item] + (input.doubleSided ? 3000 : 0);
  const disc = qty >= 500 ? 0.25 : qty >= 200 ? 0.16 : qty >= 100 ? 0.1 : qty >= 50 ? 0.05 : 0;
  const unitPrice = Math.round(base * (1 - disc));
  return { unitPrice, totalPrice: unitPrice * qty };
}
