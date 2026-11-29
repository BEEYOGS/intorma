import assert from "node:assert/strict";
import test from "node:test";
import {
  issueResetToken,
  passwordHint,
  verifyResetToken,
  RESET_TTL_MS,
} from "../src/lib/password-reset";

process.env.CUSTOMER_SECRET ||= "unit-test-reset-secret";

const storedHash = "aabbccdd".repeat(8) + ":" + "11".repeat(64);

test("OTP diterima hanya dengan kode, id, dan password hash yang tepat", () => {
  const { token, code, tokenHash } = issueResetToken(42, storedHash, 1_000);
  assert.match(code, /^\d{6}$/);
  assert.equal(tokenHash.length, 64);
  const result = verifyResetToken(token, storedHash, code, 1_001);
  assert.deepEqual(result, { ok: true, id: 42, tokenHash });
});

test("token rusak, kode salah, dan password yang sudah berubah ditolak", () => {
  const { token, code, tokenHash } = issueResetToken(42, storedHash, 1_000);
  assert.deepEqual(verifyResetToken(token.slice(0, -2) + "xx", storedHash, "123456", 1_001), {
    ok: false,
    reason: "invalid",
  });
  const wrongCode = code === "123456" ? "999999" : "123456";
  assert.deepEqual(verifyResetToken(token, storedHash, wrongCode, 1_001), {
    ok: false,
    reason: "code",
  });
  assert.deepEqual(verifyResetToken(token, "ff".repeat(32) + ":" + "22".repeat(64), "123456", 1_001), {
    ok: false,
    reason: "invalid",
  });
  assert.ok(tokenHash);
});

test("token kedaluwarsa tepat setelah TTL", () => {
  const { token, code } = issueResetToken(42, storedHash, 1_000);
  assert.equal(verifyResetToken(token, storedHash, code, 1_000 + RESET_TTL_MS - 1).ok, true);
  assert.deepEqual(verifyResetToken(token, storedHash, code, 1_000 + RESET_TTL_MS), {
    ok: false,
    reason: "expired",
  });
});

test("hint password tidak membocorkan hash dan stabil", () => {
  assert.equal(passwordHint(storedHash), passwordHint(storedHash));
  assert.doesNotMatch(passwordHint(storedHash), new RegExp(storedHash.slice(0, 16)));
  assert.equal(passwordHint(storedHash).length, 16);
});
