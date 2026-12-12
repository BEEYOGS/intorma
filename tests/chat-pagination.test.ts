import assert from "node:assert/strict";
import test from "node:test";
import {
  MESSAGE_PAGE_SIZE,
  chronological,
  hasOlderPage,
  parseMessageCursor,
} from "../src/lib/chat";
import {
  CHAT_RATE_LIMITS,
  chatRateKey,
  type ChatRateAction,
} from "../src/lib/chat-shared";

/** Spesifikasi §16.1: pengujian parsing kursor dan kebijakan batas chat. */

test("kursor riwayat menerima satu arah dan mengabaikan nilai aneh", () => {
  assert.deepEqual(parseMessageCursor({ after: "12" }), { id: 12, direction: "newer" });
  assert.deepEqual(parseMessageCursor({ after: 12 }), { id: 12, direction: "newer" });
  assert.deepEqual(parseMessageCursor({ before: "40" }), { id: 40, direction: "older" });
  assert.deepEqual(parseMessageCursor({ before: 40 }), { id: 40, direction: "older" });
  assert.equal(parseMessageCursor({}), null);
  assert.equal(parseMessageCursor({ before: null, after: undefined }), null);
});

test("kursor riwayat menolak id tidak valid", () => {
  for (const bad of ["0", "-1", "1.5", "abc", "0x10", "1e5", "  ", "", "1 OR 1=1", "99999999999999999"]) {
    assert.equal(parseMessageCursor({ after: bad }), null, `after=${bad} harus ditolak`);
    assert.equal(parseMessageCursor({ before: bad }), null, `before=${bad} harus ditolak`);
  }
  assert.equal(parseMessageCursor({ after: {} as never }), null);
  assert.equal(parseMessageCursor({ after: [] as never }), null);
});

test("after menang atas before supaya polling tidak melompat ke riwayat lama", () => {
  assert.deepEqual(parseMessageCursor({ after: "50", before: "10" }), { id: 50, direction: "newer" });
  // after tidak valid -> jatuh ke before, bukan berhenti diam-diam.
  assert.deepEqual(parseMessageCursor({ after: "x", before: "10" }), { id: 10, direction: "older" });
});

test("halaman riwayat dirender kronologis dan mendeteksi sisa halaman lama", () => {
  const rows = [{ id: 3 }, { id: 2 }, { id: 1 }];
  assert.deepEqual(chronological(rows).map((row) => row.id), [1, 2, 3]);
  // Server mengambil limit + 1 baris untuk tahu apakah masih ada halaman lama.
  assert.equal(hasOlderPage(MESSAGE_PAGE_SIZE + 1, MESSAGE_PAGE_SIZE), true);
  assert.equal(hasOlderPage(MESSAGE_PAGE_SIZE, MESSAGE_PAGE_SIZE), false);
  assert.equal(hasOlderPage(0, MESSAGE_PAGE_SIZE), false);
  assert.equal(hasOlderPage(Number.NaN, MESSAGE_PAGE_SIZE), false);
});

test("batas chat per pelaku, bukan per jenis akun atau IP", () => {
  const actions: ChatRateAction[] = ["send", "read", "typing", "poll"];
  for (const action of actions) {
    assert.ok(CHAT_RATE_LIMITS[action].limit > 0, `${action} harus punya batas`);
    assert.ok(CHAT_RATE_LIMITS[action].windowMs >= 1000, `${action} harus punya jendela`);
  }
  // Kirim harus lebih ketat daripada polling.
  assert.ok(CHAT_RATE_LIMITS.send.limit < CHAT_RATE_LIMITS.poll.limit);

  const a = chatRateKey("send", { kind: "customer", id: 7 });
  const b = chatRateKey("send", { kind: "customer", id: 8 });
  const admin7 = chatRateKey("send", { kind: "admin", id: 7 });
  assert.notEqual(a, b, "pelanggan berbeda tidak boleh berbagi kuota");
  assert.notEqual(a, admin7, "admin 7 dan pelanggan 7 adalah dua identitas");
  assert.equal(a, chatRateKey("send", { kind: "customer", id: 7 }), "kunci harus stabil");
  assert.equal(chatRateKey("typing", { kind: "customer", id: 7 }) !== a, true, "aksi berbeda punya kuota sendiri");
});

test("kunci batas tidak menerima jenis atau id aneh", () => {
  assert.equal(chatRateKey("send", { kind: "customer", id: 1.5 }), "chat_send:customer:0");
  assert.equal(chatRateKey("send", { kind: "customer", id: -3 }), "chat_send:customer:0");
  assert.equal(chatRateKey("send", { kind: "admin", id: 0 }), "chat_send:admin:0");
  // Jenis selain admin dinormalkan ke customer supaya kunci tidak bisa diakali.
  const odd = chatRateKey("send", { kind: "adm;n", id: 2 });
  assert.equal(odd.includes(";"), false);
  assert.equal(odd, "chat_send:customer:2");
});
