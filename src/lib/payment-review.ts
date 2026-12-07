export const PAYMENT_REVERSAL_REVIEW_ACTION = "payment_reversal_review";
export const PAYMENT_REVERSAL_RESOLVED_ACTION = "payment_reversal_resolved";

/** Keputusan yang diizinkan saat meninjau notifikasi pembalikan pembayaran. */
export const PAYMENT_REVIEW_DECISIONS = ["keep_paid", "refund_needed"] as const;
export type PaymentReviewDecision = (typeof PAYMENT_REVIEW_DECISIONS)[number];

export function isPaymentReviewDecision(value: unknown): value is PaymentReviewDecision {
  return typeof value === "string" && (PAYMENT_REVIEW_DECISIONS as readonly string[]).includes(value);
}

export function paymentReviewDecisionLabel(decision: string | null | undefined): string {
  if (decision === "keep_paid") return "Tetap lunas";
  if (decision === "refund_needed") return "Perlu refund";
  return decision || "—";
}
