/**
 * Kalkulator produksi Paper Bag custom (Kraft / Ivory).
 */
export type PaperBagMaterial = 'kraft_coklat' | 'ivory_230';

export function estimatePaperBag(input: {
  material: PaperBagMaterial;
  qty: number;
  size: 'kecil' | 'sedang' | 'besar';
  withRibbonHandle?: boolean;
}): { unitPrice: number; pondFee: number; totalPrice: number } {
  const qty = Math.max(50, Math.floor(input.qty || 50));
  const sizeBase = input.size === 'besar' ? 6500 : input.size === 'sedang' ? 4800 : 3500;
  const matAdd = input.material === 'ivory_230' ? 2800 : 0;
  const ribbonAdd = input.withRibbonHandle ? 1000 : 0;
  const rawUnit = sizeBase + matAdd + ribbonAdd;
  const discount = qty >= 500 ? 0.2 : qty >= 250 ? 0.12 : qty >= 100 ? 0.06 : 0;
  const unitPrice = Math.round(rawUnit * (1 - discount));
  const pondFee = 75000;
  return { unitPrice, pondFee, totalPrice: unitPrice * qty + pondFee };
}
