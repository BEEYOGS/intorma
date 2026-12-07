import assert from "node:assert/strict";
import test from "node:test";
import {
  isPaymentReviewDecision,
  paymentReviewDecisionLabel,
  PAYMENT_REVIEW_DECISIONS,
} from "../src/lib/payment-review";

test("hanya keputusan yang dikenal yang diterima", () => {
  assert.deepEqual(PAYMENT_REVIEW_DECISIONS, ["keep_paid", "refund_needed"]);
  assert.equal(isPaymentReviewDecision("keep_paid"), true);
  assert.equal(isPaymentReviewDecision("refund_needed"), true);
  assert.equal(isPaymentReviewDecision("REFUND_NEEDED"), false);
  assert.equal(isPaymentReviewDecision("mark_unpaid"), false);
  assert.equal(isPaymentReviewDecision(undefined), false);
});

test("label keputusan aman untuk ditampilkan", () => {
  assert.equal(paymentReviewDecisionLabel("keep_paid"), "Tetap lunas");
  assert.equal(paymentReviewDecisionLabel("refund_needed"), "Perlu refund");
  assert.equal(paymentReviewDecisionLabel(null), "—");
  assert.equal(paymentReviewDecisionLabel("<script>"), "<script>");
});
