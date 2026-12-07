import assert from "node:assert/strict";
import test from "node:test";
import {
  MidtransChargeError,
  midtransConfiguration,
  paymentFailureMessage,
} from "../src/lib/payment";

test("production Server Key selects live mode when the mode flag is omitted", () => {
  assert.deepEqual(
    midtransConfiguration("Mid-server-live-key", undefined),
    {
      enabled: true,
      environment: "production",
      keyEnvironment: "production",
      mismatch: false,
    },
  );
});

test("sandbox Server Key keeps sandbox mode when the mode flag is omitted", () => {
  const config = midtransConfiguration("SB-Mid-server-test-key", undefined);
  assert.equal(config.environment, "sandbox");
  assert.equal(config.mismatch, false);
});

test("explicit sandbox mode rejects a production Server Key before charging", () => {
  const config = midtransConfiguration("Mid-server-live-key", "0");
  assert.equal(config.environment, "sandbox");
  assert.equal(config.mismatch, true);
  assert.match(paymentFailureMessage(new MidtransChargeError("configuration")), /Server Key production/);
});

test("sandbox keys are rejected in explicitly selected production mode", () => {
  const config = midtransConfiguration("SB-Mid-server-test-key", "1");
  assert.equal(config.environment, "production");
  assert.equal(config.mismatch, true);
});

test("Midtrans authentication failures give a safe actionable message", () => {
  const message = paymentFailureMessage(new MidtransChargeError("authentication", 401));
  assert.match(message, /Kunci Midtrans ditolak/);
  assert.doesNotMatch(message, /live-key|401/);
});

test("unknown transport failures do not expose raw server errors", () => {
  const message = paymentFailureMessage(new Error("secret upstream detail"));
  assert.match(message, /Gagal menghubungi Midtrans/);
  assert.doesNotMatch(message, /secret upstream detail/);
});
