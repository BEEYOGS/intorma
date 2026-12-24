/**
 * Kalkulator sabuk kemasan / sleeve box makanan & minuman.
 */
export function estimatePackagingSleeve(input: {
  lengthCm: number;
  widthCm: number;
  qty: number;
  material?: 'art_paper_150' | 'art_carton_230';
}): { unitPrice: number; totalPrice: number } {
  const area = Math.max(10, Number(input.lengthCm) * Number(input.widthCm));
  const qty = Math.max(50, Math.floor(input.qty || 50));
  const rate = input.material === 'art_carton_230' ? 9 : 6.5;
  const rawUnit = Math.max(500, Math.round(area * rate));
  const disc = qty >= 1000 ? 0.25 : qty >= 500 ? 0.15 : qty >= 200 ? 0.08 : 0;
  const unitPrice = Math.round(rawUnit * (1 - disc));
  return { unitPrice, totalPrice: unitPrice * qty };
}
