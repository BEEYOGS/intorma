import assert from "node:assert/strict";
import test from "node:test";
import { deadlineToUtc, minDeadlineDate, wibToday } from "../src/lib/deadline";

test("WIB date changes at 17:00 UTC, not at UTC midnight", () => {
  assert.equal(wibToday(new Date("2026-11-28T16:59:00Z")), "2026-11-28");
  assert.equal(wibToday(new Date("2026-11-28T17:00:00Z")), "2026-11-29");
  assert.equal(wibToday(new Date("2026-11-28T17:30:00Z")), "2026-11-29");
});

test("minimum deadline adds calendar days in WIB", () => {
  assert.equal(minDeadlineDate(0, new Date("2026-11-29T03:00:00Z")), "2026-11-29");
  assert.equal(minDeadlineDate(3, new Date("2026-11-29T03:00:00Z")), "2026-12-02");
});

test("deadline time is converted from WIB to UTC", () => {
  assert.equal(
    deadlineToUtc("2026-11-30", "14:30").toISOString(),
    "2026-11-30T07:30:00.000Z",
  );
  assert.equal(
    deadlineToUtc("2026-11-30", "23:59").toISOString(),
    "2026-11-30T16:59:00.000Z",
  );
});
