/**
 * Kalkulator Sablon Kaos Manual (Rubber, Plastisol, Discharge).
 */
export type InkType = 'rubber' | 'plastisol' | 'discharge';

const BASE_GARMENT = 45000;
const INK_PER_COLOR: Record<InkType, number> = {
  rubber: 4500,
  plastisol: 6500,
  discharge: 7500,
};

export function estimateScreenPrint(input: {
  qty: number;
  colors: number;
  inkType: InkType;
  includeShirt?: boolean;
  isA3?: boolean;
}): {
  screenSetupCost: number;
  unitPrintCost: number;
  unitTotal: number;
  grandTotal: number;
} {
  const qty = Math.max(1, Math.floor(input.qty || 1));
  const colors = Math.max(1, Math.min(8, Math.floor(input.colors || 1)));
  const screenSetupCost = colors * 35000; // biaya afdruk screen
  const sizeMult = input.isA3 ? 1.25 : 1;
  const unitPrintCost = Math.round(colors * INK_PER_COLOR[input.inkType] * sizeMult);
  const shirt = input.includeShirt === false ? 0 : BASE_GARMENT;
  const unitTotal = shirt + unitPrintCost;
  const grandTotal = unitTotal * qty + screenSetupCost;
  return { screenSetupCost, unitPrintCost, unitTotal, grandTotal };
}
