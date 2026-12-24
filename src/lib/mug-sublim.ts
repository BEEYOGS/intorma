/**
 * Kalkulator produksi batch Mug / Tumbler Sublimasi.
 */
export interface MugBatchResult {
  qty: number;
  sublimSheetsA4: number;
  boxesNeeded: number;
  pressMinutesTotal: number;
  unitPrice: number;
  totalPrice: number;
}

export function estimateMugBatch(input: {
  qty: number;
  withIndividualBox?: boolean;
  pressMinutesEach?: number;
}): MugBatchResult {
  const qty = Math.max(1, Math.floor(input.qty || 1));
  const unitPrice = qty >= 100 ? 18000 : qty >= 50 ? 20000 : qty >= 24 ? 22500 : 25000;
  const boxFee = input.withIndividualBox ? 2500 : 0;
  const sublimSheetsA4 = Math.ceil(qty / 3); // 3 desain mug per lembar A4
  const pressMinutesEach = Math.max(2, input.pressMinutesEach ?? 3.5);
  const pressMinutesTotal = Math.round(qty * pressMinutesEach);
  const effectiveUnit = unitPrice + boxFee;

  return {
    qty,
    sublimSheetsA4,
    boxesNeeded: input.withIndividualBox ? qty : Math.ceil(qty / 36), // karton isi 36 jika curah
    pressMinutesTotal,
    unitPrice: effectiveUnit,
    totalPrice: effectiveUnit * qty,
  };
}
