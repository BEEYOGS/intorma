import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  clampNotificationText,
  normalizeNotificationHref,
  notificationDedupeKey,
  shouldPush,
  unreadAnnouncement,
  unreadBadge,
} from "../src/lib/notification-center";

test("push chat dan pesanan mengikuti preferensi; muted selalu menang", () => {
  const prefs = DEFAULT_NOTIFICATION_PREFERENCES;
  assert.equal(shouldPush("chat", prefs, false), true);
  assert.equal(shouldPush("order", prefs, false), true);
  assert.equal(shouldPush("chat", prefs, true), false);
  assert.equal(shouldPush("chat", { ...prefs, chatPush: false }, false), false);
  assert.equal(shouldPush("payment", { ...prefs, orderPush: false }, false), false);
  assert.equal(shouldPush("chat", { ...prefs, pushEnabled: false }, false), false);
  assert.equal(shouldPush("review", prefs, false), false);
  assert.equal(shouldPush("system", prefs, false), false);
});

test("tujuan notifikasi selalu path internal", () => {
  assert.equal(normalizeNotificationHref("/admin/pesan"), "/admin/pesan");
  assert.equal(normalizeNotificationHref("https://evil.test"), "/");
  assert.equal(normalizeNotificationHref("//evil.test/x"), "/");
  assert.equal(normalizeNotificationHref("/\\evil.test"), "/");
  assert.equal(normalizeNotificationHref("javascript:alert(1)"), "/");
  assert.equal(normalizeNotificationHref(""), "/");
  assert.equal(normalizeNotificationHref(null, "/admin"), "/admin");
  assert.equal(normalizeNotificationHref("/a\u0000b"), "/");
  assert.equal(normalizeNotificationHref("/" + "a".repeat(600)), "/");
});

test("teks notifikasi dipotong sesuai kotak sistem", () => {
  assert.equal(clampNotificationText("  a \n b  ", 20), "a b");
  assert.equal(clampNotificationText("abcdef", 4), "abc…");
  assert.equal(clampNotificationText(null, 4), "");
});

test("kunci dedupe stabil dan menolak entity kosong", () => {
  assert.equal(notificationDedupeKey("order", "INT-001", "created"), "order:int-001:created");
  assert.equal(notificationDedupeKey("order", "INT-001", "created"), notificationDedupeKey("order", "INT-001", "created"));
  assert.equal(notificationDedupeKey("order", "  ", "created"), null);
  assert.equal(notificationDedupeKey("order", "INT-001", "  "), null);
  assert.equal(notificationDedupeKey("aneh" as never, "INT-001", "created"), "system:int-001:created");
});

test("badge unread dibatasi dan tidak membacakan nol", () => {
  assert.equal(unreadBadge(0), "");
  assert.equal(unreadBadge(-4), "");
  assert.equal(unreadBadge(7), "7");
  assert.equal(unreadBadge(150), "99+");
  assert.equal(unreadAnnouncement(0), "");
  assert.equal(unreadAnnouncement(3), "3 notifikasi belum dibaca");
  assert.equal(unreadAnnouncement(2, "pesan"), "2 pesan belum dibaca");
});
