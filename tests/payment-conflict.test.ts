import assert from "node:assert/strict";
import test from "node:test";
import {
  gatewayPaymentsToResolveOnManualPaid,
  keepPaymentPendingAfterFailure,
} from "../src/lib/payment-conflict";

test("hanya tagihan gateway aktif yang dibatalkan saat paid manual", () => {
  const result = gatewayPaymentsToResolveOnManualPaid([
    { id: 1, status: "pending", order_id_used: "INT-010926001-abc" },
    { id: 2, status: "challenge", order_id_used: null },
    { id: 3, status: "paid", order_id_used: "INT-010926002-def" },
    { id: 4, status: "failed", order_id_used: "INT-010926003-ghi" },
  ]);
  assert.deepEqual(result, [
    { paymentId: 1, orderIdUsed: "INT-010926001-abc", action: "cancel_and_fail" },
    { paymentId: 2, orderIdUsed: null, action: "cancel_and_fail" },
  ]);
});

test("tagihan gateway yang tidak aktif dibiarkan", () => {
  assert.deepEqual(
    gatewayPaymentsToResolveOnManualPaid([{ id: 9, status: "expire", order_id_used: null }]),
    [],
  );
});

test("reversal review menjaga baris pembayaran tetap pending", () => {
  assert.equal(keepPaymentPendingAfterFailure("reversal_review"), true);
  assert.equal(keepPaymentPendingAfterFailure("not_settled"), false);
  assert.equal(keepPaymentPendingAfterFailure(undefined), false);
});
