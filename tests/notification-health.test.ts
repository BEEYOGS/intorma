import assert from "node:assert/strict";
import test from "node:test";
import { isRetryable, maskRecipient, summarizeOutbox } from "../src/lib/notification-health";

test("nomor tujuan disamarkan kecuali empat digit terakhir", () => {
  assert.equal(maskRecipient("0812-3456-7890"), "••••7890");
  assert.equal(maskRecipient("123"), "••••");
});

test("hanya antrean pending dan failed yang bisa diulang", () => {
  assert.equal(isRetryable("pending"), true);
  assert.equal(isRetryable("failed"), true);
  assert.equal(isRetryable("sent"), false);
});

test("ringkasan menghitung overdue berdasarkan waktu yang diberikan", () => {
  const now = Date.parse("2026-11-29T10:00:00Z");
  const rows = [
    { status: "pending", next_attempt_at: "2026-11-29T09:00:00Z" },
    { status: "pending", next_attempt_at: "2026-11-29T11:00:00Z" },
    { status: "failed", next_attempt_at: null },
    { status: "sent", next_attempt_at: "2026-11-29T08:00:00Z" },
  ];
  assert.deepEqual(summarizeOutbox(rows, now), {
    pending: 2,
    failed: 1,
    sent: 1,
    overdue: 1,
  });
});
