/**
 * Helper perhitungan pajak faktur / instansi pemerintah (PPN & PPh 23).
 */
export function calculateTaxInvoice(input: {
  amount: number;
  ppnRatePercent?: number;
  ppnIncluded?: boolean;
  applyPph23?: boolean;
}): {
  dpp: number;
  ppnAmount: number;
  grossTotal: number;
  pph23Amount: number;
  netPayable: number;
} {
  const raw = Math.max(0, Math.round(Number(input.amount) || 0));
  const rate = Math.max(0, Number(input.ppnRatePercent ?? 11)) / 100;
  const dpp = input.ppnIncluded ? Math.round(raw / (1 + rate)) : raw;
  const ppnAmount = Math.round(dpp * rate);
  const grossTotal = dpp + ppnAmount;
  const pph23Amount = input.applyPph23 ? Math.round(dpp * 0.02) : 0;
  return {
    dpp,
    ppnAmount,
    grossTotal,
    pph23Amount,
    netPayable: Math.max(0, grossTotal - pph23Amount),
  };
}
