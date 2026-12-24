/**
 * Kalkulator cetak Kalender Dinding & Kalender Meja.
 */
export type CalendarKind = 'dinding_spiral' | 'dinding_klem' | 'meja_spiral';

export function estimateCalendarOrder(input: {
  kind: CalendarKind;
  sheets: 3 | 4 | 6 | 7 | 12;
  qty: number;
}): { unitPrice: number; discountPercent: number; totalPrice: number; estimatedWeightKg: number } {
  const qty = Math.max(1, Math.floor(input.qty || 1));
  const basePerSheet = input.kind === 'meja_spiral' ? 3200 : 2800;
  const finishing = input.kind === 'meja_spiral' ? 12000 : input.kind === 'dinding_spiral' ? 6500 : 3500;
  const baseUnit = finishing + basePerSheet * input.sheets;
  const discountPercent = qty >= 500 ? 22 : qty >= 200 ? 15 : qty >= 100 ? 10 : qty >= 50 ? 5 : 0;
  const unitPrice = Math.round(baseUnit * (1 - discountPercent / 100));
  const gramsPerUnit = input.kind === 'meja_spiral' ? 220 + input.sheets * 18 : 60 + input.sheets * 24;
  return {
    unitPrice,
    discountPercent,
    totalPrice: unitPrice * qty,
    estimatedWeightKg: Number(((gramsPerUnit * qty) / 1000).toFixed(2)),
  };
}
