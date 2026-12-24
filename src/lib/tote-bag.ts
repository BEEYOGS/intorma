/**
 * Kalkulator produksi Tote Bag custom (Spunbond / Blacu / Kanvas).
 */
export type ToteMaterial = 'spunbond' | 'blacu' | 'kanvas';

const TOTE_BASE: Record<ToteMaterial, number> = {
  spunbond: 9500,
  blacu: 18500,
  kanvas: 28000,
};

export function estimateToteBag(input: {
  material: ToteMaterial;
  qty: number;
  doubleSided?: boolean;
  withZipper?: boolean;
}): { unitPrice: number; totalPrice: number } {
  const qty = Math.max(10, Math.floor(input.qty || 10));
  let base = TOTE_BASE[input.material] + 6500; // cetak DTF/sablon 1 sisi
  if (input.doubleSided) base += 5500;
  if (input.withZipper) base += 4500;
  const disc = qty >= 200 ? 0.2 : qty >= 100 ? 0.14 : qty >= 50 ? 0.08 : 0;
  const unitPrice = Math.round(base * (1 - disc));
  return { unitPrice, totalPrice: unitPrice * qty };
}
