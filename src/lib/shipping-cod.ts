/**
 * Kalkulator biaya layanan COD & asuransi pengiriman.
 */
export function calculateShippingCod(input: {
  goodsValue: number;
  shippingFee: number;
  codFeePercent?: number;
  withInsurance?: boolean;
}): { codFee: number; insuranceFee: number; totalCod: number } {
  const goods = Math.max(0, Math.round(Number(input.goodsValue) || 0));
  const ship = Math.max(0, Math.round(Number(input.shippingFee) || 0));
  const pct = Math.max(0, Number(input.codFeePercent ?? 3)) / 100;
  const codFee = Math.max(3000, Math.round((goods + ship) * pct));
  const insuranceFee = input.withInsurance ? Math.max(2500, Math.round(goods * 0.005)) : 0;
  return { codFee, insuranceFee, totalCod: goods + ship + codFee + insuranceFee };
}
