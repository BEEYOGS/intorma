/**
 * Kalkulator cetak foto studio & bingkai minimalis (2R–24R).
 */
export type PhotoSize = '2R' | '3R' | '4R' | '5R' | '10R' | '12R' | '16R' | '20R';

const PHOTO_PRICE: Record<PhotoSize, number> = {
  '2R': 2500,
  '3R': 3500,
  '4R': 4500,
  '5R': 7500,
  '10R': 22000,
  '12R': 35000,
  '16R': 65000,
  '20R': 95000,
};

const FRAME_PRICE: Record<PhotoSize, number> = {
  '2R': 15000,
  '3R': 20000,
  '4R': 25000,
  '5R': 35000,
  '10R': 65000,
  '12R': 95000,
  '16R': 145000,
  '20R': 210000,
};

export function estimatePhotoPrint(input: {
  size: PhotoSize;
  qty: number;
  withFrame?: boolean;
  withCanvasLam?: boolean;
}): { unitPrice: number; totalPrice: number } {
  const qty = Math.max(1, Math.floor(input.qty || 1));
  let base = PHOTO_PRICE[input.size];
  if (input.withCanvasLam) base += Math.round(base * 0.35);
  if (input.withFrame) base += FRAME_PRICE[input.size];
  const disc = qty >= 50 ? 0.15 : qty >= 20 ? 0.08 : 0;
  const unitPrice = Math.round(base * (1 - disc));
  return { unitPrice, totalPrice: unitPrice * qty };
}
