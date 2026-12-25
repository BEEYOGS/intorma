export interface PromoSimInput {
  basePrice: number;
  costHpp: number;
  discountPercent?: number;
  discountFixed?: number;
  minMarginPercent?: number;
}

export interface PromoSimResult {
  basePrice: number;
  discountAmount: number;
  finalPrice: number;
  profitBefore: number;
  profitAfter: number;
  marginBeforePercent: number;
  marginAfterPercent: number;
  safe: boolean;
  breakEvenQtyMultiplier: number | null;
  warning: string | null;
}

export function simulatePromoMargin(input: PromoSimInput): PromoSimResult {
  const basePrice = Math.max(0, Math.round(input.basePrice || 0));
  const costHpp = Math.max(0, Math.round(input.costHpp || 0));
  const minMarginPercent = input.minMarginPercent ?? 20;

  let discountAmount = 0;
  if (input.discountPercent && input.discountPercent > 0) {
    discountAmount += Math.round((basePrice * Math.min(100, input.discountPercent)) / 100);
  }
  if (input.discountFixed && input.discountFixed > 0) {
    discountAmount += Math.round(input.discountFixed);
  }
  discountAmount = Math.min(basePrice, Math.max(0, discountAmount));

  const finalPrice = basePrice - discountAmount;
  const profitBefore = basePrice - costHpp;
  const profitAfter = finalPrice - costHpp;
  const marginBeforePercent = basePrice > 0 ? Number(((profitBefore / basePrice) * 100).toFixed(1)) : 0;
  const marginAfterPercent = finalPrice > 0 ? Number(((profitAfter / finalPrice) * 100).toFixed(1)) : 0;

  const breakEvenQtyMultiplier =
    profitBefore > 0 && profitAfter > 0 ? Number((profitBefore / profitAfter).toFixed(2)) : null;

  let warning: string | null = null;
  if (profitAfter < 0) {
    warning = 'Promo menyebabkan rugi bersih di bawah HPP.';
  } else if (marginAfterPercent < minMarginPercent) {
    warning = `Margin turun ke ${marginAfterPercent}% (di bawah batas aman ${minMarginPercent}%).`;
  }

  return {
    basePrice,
    discountAmount,
    finalPrice,
    profitBefore,
    profitAfter,
    marginBeforePercent,
    marginAfterPercent,
    safe: warning === null,
    breakEvenQtyMultiplier,
    warning,
  };
}
