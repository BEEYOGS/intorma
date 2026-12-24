/**
 * Kalkulator paket Standing Banner (X-Banner, Y-Banner, Roll-Up, Tripod).
 */
export type StandType = 'x_banner' | 'y_banner' | 'roll_up_60' | 'roll_up_80' | 'tripod';
export type BannerPrintMedia = 'flexi_280' | 'flexi_340' | 'albatros_luster';

const FRAME_PRICE: Record<StandType, number> = {
  x_banner: 35000,
  y_banner: 55000,
  roll_up_60: 145000,
  roll_up_80: 195000,
  tripod: 120000,
};

const PRINT_PRICE: Record<StandType, Record<BannerPrintMedia, number>> = {
  x_banner: { flexi_280: 35000, flexi_340: 45000, albatros_luster: 75000 },
  y_banner: { flexi_280: 35000, flexi_340: 45000, albatros_luster: 75000 },
  roll_up_60: { flexi_280: 40000, flexi_340: 50000, albatros_luster: 85000 },
  roll_up_80: { flexi_280: 55000, flexi_340: 68000, albatros_luster: 115000 },
  tripod: { flexi_280: 35000, flexi_340: 45000, albatros_luster: 75000 },
};

export function estimateStandingBanner(input: {
  type: StandType;
  media: BannerPrintMedia;
  qty: number;
  printOnly?: boolean;
}): { unitPrice: number; discountPercent: number; totalPrice: number } {
  const qty = Math.max(1, Math.floor(input.qty || 1));
  const frame = input.printOnly ? 0 : FRAME_PRICE[input.type];
  const baseUnit = frame + PRINT_PRICE[input.type][input.media];
  const discountPercent = qty >= 20 ? 15 : qty >= 10 ? 10 : qty >= 5 ? 5 : 0;
  const unitPrice = Math.round(baseUnit * (1 - discountPercent / 100));
  return { unitPrice, discountPercent, totalPrice: unitPrice * qty };
}
