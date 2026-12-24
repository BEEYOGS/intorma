/**
 * Kalkulator total luas cetak (m²) multi-item dengan aturan minimum billing per item.
 */
export function sumPrintAreas(
  items: Array<{ widthCm: number; heightCm: number; qty: number }>,
  minM2Each = 1,
): { totalActualM2: number; totalBillableM2: number } {
  let actual = 0;
  let billable = 0;
  for (const item of items) {
    const qty = Math.max(1, Math.floor(item.qty || 1));
    const each = (Math.max(0, item.widthCm) / 100) * (Math.max(0, item.heightCm) / 100);
    actual += each * qty;
    billable += Math.max(minM2Each, each) * qty;
  }
  return {
    totalActualM2: Number(actual.toFixed(2)),
    totalBillableM2: Number(billable.toFixed(2)),
  };
}
