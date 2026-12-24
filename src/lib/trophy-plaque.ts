/**
 * Kalkulator Plakat Akrilik / Kayu / Resin & Box Bludru.
 */
export type PlaqueMaterial = 'akrilik_8mm' | 'kayu_grafir' | 'resin_custom';

const PLAQUE_BASE: Record<PlaqueMaterial, number> = {
  akrilik_8mm: 135000,
  kayu_grafir: 165000,
  resin_custom: 210000,
};

export function estimatePlaqueOrder(input: {
  material: PlaqueMaterial;
  qty: number;
  withVelvetBox?: boolean;
}): { unitPrice: number; totalPrice: number } {
  const qty = Math.max(1, Math.floor(input.qty || 1));
  const base = PLAQUE_BASE[input.material] + (input.withVelvetBox ? 45000 : 0);
  const disc = qty >= 50 ? 0.18 : qty >= 20 ? 0.12 : qty >= 10 ? 0.06 : 0;
  const unitPrice = Math.round(base * (1 - disc));
  return { unitPrice, totalPrice: unitPrice * qty };
}
