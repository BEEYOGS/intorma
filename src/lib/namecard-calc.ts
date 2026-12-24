/**
 * Kalkulator cetak Kartu Nama per box (isi 100 pcs).
 */
export function estimateNameCard(input: {
  boxes: number;
  doubleSided?: boolean;
  paper?: 'art_carton_260' | 'linen_bw';
  withLamination?: boolean;
  roundedCorner?: boolean;
}): { totalPcs: number; pricePerBox: number; totalPrice: number } {
  const boxes = Math.max(1, Math.floor(input.boxes || 1));
  let base = input.paper === 'linen_bw' ? 42000 : 30000;
  if (input.doubleSided) base += 12000;
  if (input.withLamination) base += 10000;
  if (input.roundedCorner) base += 8000;
  const disc = boxes >= 20 ? 0.2 : boxes >= 10 ? 0.12 : boxes >= 5 ? 0.06 : 0;
  const pricePerBox = Math.round(base * (1 - disc));
  return {
    totalPcs: boxes * 100,
    pricePerBox,
    totalPrice: pricePerBox * boxes,
  };
}
