import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizePromoRows,
  normalizeRetentionRows,
  retentionRate,
} from "../src/lib/analytics";

test("promo rows are normalized, sorted and limited", () => {
  const rows = normalizePromoRows([
    { code: "hemat", orders: 2, discount: "1000", revenue: 9000 },
    { code: "BIG", orders: 5, discount: 5000, revenue: "20000" },
    { code: "", orders: 9, discount: 1, revenue: 1 },
    { code: "ZERO", orders: 0, discount: 1, revenue: 1 },
    { code: "NEG", orders: -3, discount: -1, revenue: -1 },
  ]);
  assert.deepEqual(rows, [
    { code: "BIG", orders: 5, discount: 5000, revenue: 20000 },
    { code: "HEMAT", orders: 2, discount: 1000, revenue: 9000 },
  ]);
});

test("retention rate is clamped and avoids division by zero", () => {
  assert.equal(retentionRate(1, 4), 25);
  assert.equal(retentionRate(8, 4), 100);
  assert.equal(retentionRate(-1, 4), 0);
  assert.equal(retentionRate(0, 0), 0);
});

test("retention rows reject invalid cohorts and cap retained at customers", () => {
  const rows = normalizeRetentionRows([
    { cohort: "2026-11", customers: 10, retained: 20 },
    { cohort: "2026-10", customers: 4, retained: 1 },
    { cohort: "not-a-month", customers: 3, retained: 1 },
    { cohort: "2026-09", customers: 0, retained: 0 },
  ]);
  assert.deepEqual(rows, [
    { cohort: "2026-11", customers: 10, retained: 10, rate: 100 },
    { cohort: "2026-10", customers: 4, retained: 1, rate: 25 },
  ]);
});
