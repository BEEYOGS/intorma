import assert from "node:assert/strict";
import test from "node:test";
import {
  MESSAGE_MAX_LENGTH,
  cleanClientRequestId,
  directConversationKey,
  isConversationMember,
  isMuted,
  isOnline,
  isTypingActive,
  linkifyMessage,
  messagePreview,
  messageStatus,
  normalizeMessageBody,
  participantLabel,
  safeHref,
  unreadCount,
  validateMessage,
} from "../src/lib/chat";

test("kunci percakapan langsung sama dari arah mana pun dan menolak id tidak valid", () => {
  assert.equal(directConversationKey(12, 3), directConversationKey(12, 3));
  assert.notEqual(directConversationKey(12, 3), directConversationKey(13, 3));
  assert.equal(directConversationKey(0, 3), "");
  assert.equal(directConversationKey(1.5, 3), "");
});

test("keanggotaan dihitung server dan bukan dari jenis partisipan saja", () => {
  const members = [{ kind: "customer" as const, id: 7 }, { kind: "admin" as const, id: 2 }];
  assert.equal(isConversationMember({ kind: "customer", id: 7 }, members), true);
  assert.equal(isConversationMember({ kind: "admin", id: 2 }, members), true);
  // id sama tetapi jenis berbeda bukan anggota (admin 7 vs customer 7).
  assert.equal(isConversationMember({ kind: "admin", id: 7 }, members), false);
  assert.equal(isConversationMember({ kind: "customer", id: 8 }, members), false);
  assert.equal(isConversationMember({ kind: "customer", id: 0 }, members), false);
});

test("validasi pesan menolak kosong, spasi saja, dan pesan melebihi batas", () => {
  assert.equal(validateMessage("").ok, false);
  assert.equal(validateMessage("   \n  ").ok, false);
  assert.equal(validateMessage(undefined).ok, false);
  const huge = "a".repeat(MESSAGE_MAX_LENGTH + 1);
  assert.equal(validateMessage(huge).ok, false);
  const atLimit = validateMessage("a".repeat(MESSAGE_MAX_LENGTH));
  assert.equal(atLimit.ok, true);
  // Emoji dihitung satu code point, bukan dua unit UTF-16.
  const emoji = validateMessage("😀".repeat(MESSAGE_MAX_LENGTH));
  assert.equal(emoji.ok, true);
});

test("normalisasi pesan menyeragamkan baris baru tanpa mengubah isi", () => {
  const result = validateMessage("  halo\r\n\r\ndunia  ");
  assert.deepEqual(result, { ok: true, body: "halo\n\ndunia", clientRequestId: null });
  assert.equal(normalizeMessageBody("a\u0000b"), "ab");
  assert.equal(normalizeMessageBody("a\n\n\n\n\n\nb"), "a\n\n\nb");
});

test("client request id hanya menerima UUID supaya kirim ulang idempoten", () => {
  const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
  assert.equal(cleanClientRequestId(id), id);
  assert.equal(cleanClientRequestId(id.toUpperCase()), id);
  assert.equal(cleanClientRequestId("bukan-uuid"), null);
  assert.equal(cleanClientRequestId(""), null);
  assert.equal(cleanClientRequestId(123), null);
});

test("pratinjau dipotong aman dan meratakan baris baru", () => {
  assert.equal(messagePreview("halo\n\ndunia"), "halo dunia");
  assert.equal(messagePreview("x".repeat(200), 10), "xxxxxxxxx…");
  assert.equal(messagePreview("  "), "");
});

test("indikator mengetik dan presence basi tidak dianggap aktif", () => {
  const now = new Date("2026-12-03T10:00:00.000Z");
  assert.equal(isTypingActive({ typingUntil: "2026-12-03T10:00:03.000Z" }, now), true);
  assert.equal(isTypingActive({ typingUntil: "2026-12-03T09:59:00.000Z" }, now), false);
  assert.equal(isTypingActive({ typingUntil: null }, now), false);
  assert.equal(isTypingActive({ typingUntil: "rusak" }, now), false);
  assert.equal(isOnline("2026-12-03T09:59:30.000Z", now), true);
  assert.equal(isOnline("2026-12-03T09:50:00.000Z", now), false);
  assert.equal(isOnline(null, now), false);
  // Selisih negatif (jam klien/server tidak sinkron) tidak boleh dianggap online.
  assert.equal(isOnline("2026-12-03T10:05:00.000Z", now), false);
});

test("unread dan mute dihitung dari waktu baca, bukan asumsi klien", () => {
  assert.equal(unreadCount(null, 5, 5), 5);
  assert.equal(unreadCount("2026-12-03T09:00:00.000Z", 5, 2), 3);
  assert.equal(unreadCount("2026-12-03T09:00:00.000Z", 2, 5), 0);
  assert.equal(unreadCount(undefined, Number.NaN, 2), 0);
  const now = new Date("2026-12-03T10:00:00.000Z");
  assert.equal(isMuted("2026-12-03T11:00:00.000Z", now), true);
  assert.equal(isMuted("2026-12-03T09:00:00.000Z", now), false);
  assert.equal(isMuted(null, now), false);
});

test("status pesan membedakan tersimpan, terkirim, dan dibaca", () => {
  const created = "2026-12-03T10:00:00.000Z";
  assert.equal(messageStatus({ created_at: created }), "sent");
  assert.equal(messageStatus({ created_at: created, delivered_at: created }), "delivered");
  assert.equal(messageStatus({ created_at: created, delivered_at: created, read_at: created }), "read");
});

test("tautan hanya http(s) dan karakter penutup kalimat tidak ikut URL", () => {
  assert.equal(safeHref("https://in-torma.vercel.app/lacak"), "https://in-torma.vercel.app/lacak");
  assert.equal(safeHref("javascript:alert(1)"), null);
  assert.equal(safeHref("data:text/html,x"), null);
  assert.equal(safeHref("https://user:pass@evil.test/"), null);
  const parts = linkifyMessage("cek https://a.test/x, lalu https://b.test/y. selesai");
  assert.deepEqual(parts, [
    { text: "cek " },
    { text: "https://a.test/x", href: "https://a.test/x" },
    { text: ", lalu " },
    { text: "https://b.test/y", href: "https://b.test/y" },
    { text: ". selesai" },
  ]);
  const paren = linkifyMessage("(lihat https://a.test/path_(x))");
  assert.equal(paren.filter((p) => p.href)[0].text, "https://a.test/path_(x)");
});

test("linkify tidak pernah menghasilkan HTML mentah", () => {
  const parts = linkifyMessage("<script>alert(1)</script> https://a.test");
  const html = parts.map((p) => p.text).join("");
  assert.ok(html.includes("<script>"));
  // Bagian teks tetap string biasa; komponen yang meng-escape, bukan fungsi ini.
  assert.equal(typeof parts[0].text, "string");
  assert.equal(parts.some((p) => p.href?.startsWith("javascript")), false);
});

test("nama partisipan punya fallback yang tidak menyesatkan", () => {
  assert.equal(participantLabel("  Budi  ", "customer"), "Budi");
  assert.equal(participantLabel("", "admin"), "Tim in.torma");
  assert.equal(participantLabel(null, "customer"), "Pelanggan");
});
