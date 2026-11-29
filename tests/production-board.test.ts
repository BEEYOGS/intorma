import assert from "node:assert/strict";
import test from "node:test";
import {
  boardColumnShift,
  boardDueDate,
  boardGroups,
  boardSla,
  filterBoardOrders,
  serializeBoardOrder,
  type BoardOrder,
} from "../src/lib/board";

const now = new Date("2026-11-29T04:00:00.000Z"); // 11:00 WIB

function order(patch: Partial<BoardOrder> = {}): BoardOrder {
  return {
    id: 1,
    code: "INT-291126001",
    name: "Studio A",
    status: "menunggu",
    price: 250000,
    paid: false,
    service: "Logo",
    deadline_at: null,
    deadline: "2026-11-30",
    created_at: "2026-11-28T04:00:00.000Z",
    ...patch,
  };
}

test("deadline lama memakai akhir hari WIB, deadline_at UTC lebih diutamakan", () => {
  assert.equal(boardDueDate(order())?.toISOString(), "2026-11-30T16:59:00.000Z");
  assert.equal(
    boardDueDate(order({ deadline_at: "2026-12-01T02:00:00.000Z", deadline: "2026-11-30" }))?.toISOString(),
    "2026-12-01T02:00:00.000Z",
  );
  assert.equal(boardDueDate(order({ deadline: null })), null);
});

test("SLA mengklasifikasikan overdue, soon, on-track, dan tanpa deadline", () => {
  assert.equal(boardSla(order({ deadline_at: "2026-11-29T03:00:00.000Z" }), now), "overdue");
  assert.equal(boardSla(order({ deadline_at: "2026-11-29T09:00:00.000Z" }), now), "soon");
  assert.equal(boardSla(order({ deadline_at: "2026-11-29T12:00:00.000Z" }), now), "on-track");
  assert.equal(boardSla(order({ deadline: null }), now), "none");
});

test("filter board menggabungkan pencarian, SLA, dan pembayaran", () => {
  const orders = [
    order({ id: 1, code: "INT-A", name: "Rina", service: "Kemasan", deadline_at: "2026-11-29T03:00:00Z" }),
    order({ id: 2, code: "INT-B", name: "Budi", service: "Logo", paid: true, deadline_at: "2026-11-29T12:00:00Z" }),
    order({ id: 3, code: "INT-C", name: "Sari", service: "Poster", price: null, deadline: null }),
  ];
  assert.deepEqual(
    filterBoardOrders(orders, { query: "RINA" }, now).map((item) => item.id),
    [1],
  );
  assert.deepEqual(
    filterBoardOrders(orders, { query: "logo" }, now).map((item) => item.id),
    [2],
  );
  assert.deepEqual(filterBoardOrders(orders, { sla: "overdue" }, now).map((item) => item.id), [1]);
  assert.deepEqual(filterBoardOrders(orders, { sla: "none" }, now).map((item) => item.id), [3]);
  assert.deepEqual(filterBoardOrders(orders, { payment: "paid" }, now).map((item) => item.id), [2]);
  assert.deepEqual(filterBoardOrders(orders, { payment: "unpaid" }, now).map((item) => item.id), [1]);
  assert.deepEqual(filterBoardOrders(orders, { payment: "tbd" }, now).map((item) => item.id), [3]);
});

test("grup board selalu memuat lima kolom dan status asing masuk menunggu", () => {
  const groups = boardGroups([
    order({ status: "dikerjakan" }),
    order({ id: 2, status: "tidak-dikenal" }),
  ]);
  assert.deepEqual(Object.keys(groups), ["menunggu", "dikerjakan", "revisi", "selesai", "batal"]);
  assert.equal(groups.menunggu.length, 1);
  assert.equal(groups.dikerjakan.length, 1);
});

test("serialisasi baris DB mengubah Date menjadi string sebelum masuk client", () => {
  const row = serializeBoardOrder({
    id: "7",
    code: "INT-291126007",
    name: "Studio B",
    status: "dikerjakan",
    price: "300000",
    paid: false,
    service: "Banner",
    deadline_at: new Date("2026-12-01T02:00:00.000Z"),
    deadline: new Date("2026-12-01T00:00:00.000Z"),
    created_at: new Date("2026-11-29T00:00:00.000Z"),
  });
  assert.equal(row.deadline_at, "2026-12-01T02:00:00.000Z");
  assert.equal(row.deadline, "2026-12-01");
  assert.equal(row.created_at, "2026-11-29T00:00:00.000Z");
  assert.equal(row.price, 300000);
  assert.equal(row.paid, false);
});

test("navigasi keyboard berhenti di kolom pertama dan terakhir", () => {
  assert.equal(boardColumnShift("menunggu", -1), "menunggu");
  assert.equal(boardColumnShift("menunggu", 1), "dikerjakan");
  assert.equal(boardColumnShift("batal", 1), "batal");
  assert.equal(boardColumnShift("batal", -1), "selesai");
});
