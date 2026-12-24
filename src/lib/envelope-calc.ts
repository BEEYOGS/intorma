/**
 * Kalkulator cetak Amplop & Kop Surat kantor per box (isi 100 pcs).
 */
export type EnvelopeSize = 'dl' | 'kabinet' | 'a5' | 'a4_kop';

const BOX_PRICE: Record<EnvelopeSize, number> = {
  dl: 65000,
  kabinet: 78000,
  a5: 95000,
  a4_kop: 110000, // per 100 lembar HVS 100gsm cetak warna
};

export function estimateEnvelopeOrder(input: {
  size: EnvelopeSize;
  boxes: number;
  withWindowOrSeal?: boolean;
}): { totalPcs: number; discountPercent: number; pricePerBox: number; totalPrice: number } {
  const boxes = Math.max(1, Math.floor(input.boxes || 1));
  const addOn = input.withWindowOrSeal ? 12000 : 0;
  const baseBox = BOX_PRICE[input.size] + addOn;
  const discountPercent = boxes >= 20 ? 18 : boxes >= 10 ? 12 : boxes >= 5 ? 6 : 0;
  const pricePerBox = Math.round(baseBox * (1 - discountPercent / 100));
  return {
    totalPcs: boxes * 100,
    discountPercent,
    pricePerBox,
    totalPrice: pricePerBox * boxes,
  };
}
