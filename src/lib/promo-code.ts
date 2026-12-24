/**
 * Evaluator diskon kode voucher promo (persentase atau nominal tetap).
 */
export interface PromoRule {
  code: string;
  kind: 'percent' | 'fixed';
  value: number;
  minOrder: number;
  maxDiscount?: number;
}

export function applyPromoRule(subtotal: number, rule: PromoRule): {
  eligible: boolean;
  discount: number;
  finalTotal: number;
  reason?: string;
} {
  const clean = Math.max(0, Math.round(Number(subtotal) || 0));
  if (clean < rule.minOrder) {
    return {
      eligible: false,
      discount: 0,
      finalTotal: clean,
      reason: `Minimal belanja Rp${rule.minOrder.toLocaleString('id-ID')}.`,
    };
  }
  let discount = rule.kind === 'percent' ? Math.round((clean * rule.value) / 100) : Math.round(rule.value);
  if (rule.maxDiscount != null && rule.maxDiscount > 0) {
    discount = Math.min(discount, Math.round(rule.maxDiscount));
  }
  discount = Math.min(discount, clean);
  return { eligible: true, discount, finalTotal: clean - discount };
}
