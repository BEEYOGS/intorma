/**
 * Smart Quote Engine — pipeline harga terpadu end-to-end:
 * Base -> Diskon Grosir -> Finishing -> Prioritas/Kilat -> Promo -> PPN/PPh23 -> DP Split.
 */
import { applyBulkDiscount } from './bulk-discount';
import { estimateFinishingCost, type FinishingSelection } from './finishing-cost';
import { calculateRushSurcharge, type PriorityTier } from './rush-surcharge';
import { applyPromoRule, type PromoRule } from './promo-code';
import { calculateTaxInvoice } from './tax-invoice';
import { calculateDpSplit, type DpPercent } from './dp-split';
import { roundPrettyPrice } from './price-tier';

export interface SmartQuoteInput {
  unitPrice: number;
  qty: number;
  widthCm: number;
  heightCm: number;
  finishing?: FinishingSelection;
  priority: PriorityTier;
  promo?: PromoRule | null;
  includePpn?: boolean;
  ppnRatePercent?: number;
  applyPph23?: boolean;
  dpPercent?: DpPercent;
}

export interface SmartQuoteOutput {
  baseSubtotal: number;
  bulkDiscountPercent: number;
  bulkSavings: number;
  finishingTotal: number;
  rushSurcharge: number;
  promoDiscount: number;
  preTaxTotal: number;
  dpp: number;
  ppnAmount: number;
  pph23Amount: number;
  grandTotal: number;
  dpAmount: number;
  remainingAmount: number;
}

export function computeSmartQuote(input: SmartQuoteInput): SmartQuoteOutput {
  const bulk = applyBulkDiscount(input.unitPrice, input.qty);
  const finish = estimateFinishingCost({
    widthCm: input.widthCm,
    heightCm: input.heightCm,
    qty: input.qty,
    options: input.finishing ?? {},
  });
  const subtotalWithFinish = bulk.total + finish.total;
  const rush = calculateRushSurcharge(subtotalWithFinish, input.priority);
  const promoRes = input.promo
    ? applyPromoRule(rush.totalWithRush, input.promo)
    : { eligible: false, discount: 0, finalTotal: rush.totalWithRush };

  const preTaxTotal = roundPrettyPrice(promoRes.finalTotal, 500);
  const tax = input.includePpn
    ? calculateTaxInvoice({
        amount: preTaxTotal,
        ppnRatePercent: input.ppnRatePercent ?? 11,
        ppnIncluded: false,
        applyPph23: input.applyPph23,
      })
    : { dpp: preTaxTotal, ppnAmount: 0, grossTotal: preTaxTotal, pph23Amount: 0, netPayable: preTaxTotal };

  const dp = calculateDpSplit(tax.netPayable, input.dpPercent ?? 50);

  return {
    baseSubtotal: Math.round(input.unitPrice) * Math.max(1, Math.floor(input.qty || 1)),
    bulkDiscountPercent: bulk.discountPercent,
    bulkSavings: bulk.savings,
    finishingTotal: finish.total,
    rushSurcharge: rush.surcharge,
    promoDiscount: promoRes.discount,
    preTaxTotal,
    dpp: tax.dpp,
    ppnAmount: tax.ppnAmount,
    pph23Amount: tax.pph23Amount,
    grandTotal: tax.netPayable,
    dpAmount: dp.dpAmount,
    remainingAmount: dp.remainingAmount,
  };
}
