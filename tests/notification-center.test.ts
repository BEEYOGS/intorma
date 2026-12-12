import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  categoryLabel,
  clampNotificationText,
  inQuietHours,
  isAllowedNotificationPath,
  normalizeNotificationHref,
  normalizeNotificationPreferences,
  notificationClickTarget,
  notificationDedupeKey,
  normalizeQuietHours,
  pushPreview,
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

test("kategori pengumuman mengikuti preferensi, keamanan tidak bisa dimatikan per kategori", () => {
  const prefs = DEFAULT_NOTIFICATION_PREFERENCES;
  assert.equal(shouldPush("announcement", prefs, false), true);
  assert.equal(shouldPush("announcement", { ...prefs, announcementPush: false }, false), false);
  assert.equal(shouldPush("announcement", { ...prefs, pushEnabled: false }, false), false);
  // security tetap terkirim walau pengumuman dimatikan: sinyal keselamatan akun.
  assert.equal(shouldPush("security", { ...prefs, announcementPush: false }, false), true);
  // Tapi tidak melawan sakelar global atau mute.
  assert.equal(shouldPush("security", { ...prefs, pushEnabled: false }, false), false);
  assert.equal(shouldPush("security", prefs, true), false);
});

test("pratinjau pesan mati secara default", () => {
  const prefs = DEFAULT_NOTIFICATION_PREFERENCES;
  assert.equal(prefs.showMessagePreview, false);
  assert.equal(pushPreview(prefs, { preview: "Nomor transfer 123", generic: "Pesan baru" }), "Pesan baru");
  assert.equal(
    pushPreview({ ...prefs, showMessagePreview: true }, { preview: "Nomor transfer 123", generic: "Pesan baru" }),
    "Nomor transfer 123",
  );
  // Pratinjau kosong jatuh ke teks generik, bukan notifikasi kosong.
  assert.equal(pushPreview({ ...prefs, showMessagePreview: true }, { preview: "   ", generic: "Pesan baru" }), "Pesan baru");
});

test("normalisasi preferensi dari klien hanya menerima boolean", () => {
  const all = normalizeNotificationPreferences({
    pushEnabled: false,
    chatPush: "yes",
    orderPush: 0,
    showMessagePreview: true,
    announcementPush: null,
    securityPush: false,
    recipientId: 999,
    extra: "<script>",
  });
  assert.deepEqual(all, {
    pushEnabled: false,
    chatPush: true,
    orderPush: true,
    showMessagePreview: true,
    announcementPush: true,
    securityPush: false,
    // Payload tanpa jam tenang menghasilkan jadwal tidak aktif, bukan aktif.
    quietHours: { enabled: false, start: "22:00", end: "07:00", offsetMinutes: null },
  });
  // Payload tidak lengkap tidak boleh membuka pratinjau.
  assert.equal(normalizeNotificationPreferences({}).showMessagePreview, false);
  assert.equal(normalizeNotificationPreferences(null).showMessagePreview, false);
  assert.equal(normalizeNotificationPreferences("x").pushEnabled, true);
});

test("jam tenang menghormati jendela yang melewati tengah malam", () => {
  const at = (iso: string) => new Date(iso);
  const quiet = { enabled: true, start: "22:00", end: "07:00", offsetMinutes: 420 };
  // 15:00 UTC = 22:00 WIB.
  assert.equal(inQuietHours(quiet, at("2026-12-03T15:00:00.000Z")), true);
  // 23:00 UTC = 06:00 WIB.
  assert.equal(inQuietHours(quiet, at("2026-12-03T23:00:00.000Z")), true);
  // 00:00 UTC = 07:00 WIB -> sudah di luar.
  assert.equal(inQuietHours(quiet, at("2026-12-04T00:00:00.000Z")), false);
  // 05:00 UTC = 12:00 WIB -> di luar.
  assert.equal(inQuietHours(quiet, at("2026-12-04T05:00:00.000Z")), false);
  const daytime = { enabled: true, start: "12:00", end: "14:00", offsetMinutes: 420 };
  assert.equal(inQuietHours(daytime, at("2026-12-04T06:00:00.000Z")), true);
  assert.equal(inQuietHours(daytime, at("2026-12-04T08:00:00.000Z")), false);
  // Nonaktif, rusak, atau tanpa offset tidak pernah memblokir.
  assert.equal(inQuietHours({ ...quiet, enabled: false }, at("2026-12-03T15:00:00.000Z")), false);
  assert.equal(inQuietHours({ ...quiet, start: "25:00" }, at("2026-12-03T15:00:00.000Z")), false);
  assert.equal(inQuietHours({ ...quiet, start: "10:00", end: "10:00" }, at("2026-12-03T15:00:00.000Z")), false);
  assert.equal(inQuietHours({ ...quiet, offsetMinutes: null }, at("2026-12-03T15:00:00.000Z")), false);
  assert.equal(inQuietHours(null, at("2026-12-03T15:00:00.000Z")), false);
  assert.equal(shouldPush("chat", DEFAULT_NOTIFICATION_PREFERENCES, false, quiet, at("2026-12-03T15:00:00.000Z")), false);
});

test("jam tenang dari klien dinormalisasi; data rusak tidak pernah mengaktifkan pemblokiran", () => {
  const enabled = normalizeQuietHours({ enabled: true, start: "23:30", end: "06:15", offsetMinutes: 420 });
  assert.deepEqual(enabled, { enabled: true, start: "23:30", end: "06:15", offsetMinutes: 420 });
  // Format jam tidak sah jatuh ke default, bukan diloloskan ke constraint DB.
  const broken = normalizeQuietHours({ enabled: true, start: "25:99", end: "abc", offsetMinutes: 420 });
  assert.equal(broken.start, "22:00");
  assert.equal(broken.end, "07:00");
  // Offset di luar ±14 jam tidak valid → dianggap belum diketahui.
  assert.equal(normalizeQuietHours({ enabled: true, offsetMinutes: 9999 }).offsetMinutes, null);
  assert.equal(normalizeQuietHours({ enabled: true, offsetMinutes: 1.5 }).offsetMinutes, null);
  // Tanpa offset, jam tenang tidak pernah memblokir walau enabled = true.
  const noOffset = normalizeQuietHours({ enabled: true, start: "00:00", end: "23:59", offsetMinutes: null });
  assert.equal(inQuietHours(noOffset, new Date("2026-12-03T15:00:00.000Z")), false);
  // Masukan bukan objek tetap menghasilkan struktur sah.
  assert.deepEqual(normalizeQuietHours(null), { enabled: false, start: "22:00", end: "07:00", offsetMinutes: null });
  assert.deepEqual(normalizeQuietHours("x"), { enabled: false, start: "22:00", end: "07:00", offsetMinutes: null });
});

test("jam tenang tersimpan ikut dinormalisasi lewat preferensi", () => {
  const prefs = normalizeNotificationPreferences({
    quietHours: { enabled: true, start: "21:00", end: "05:00", offsetMinutes: 420 },
  });
  assert.deepEqual(prefs.quietHours, { enabled: true, start: "21:00", end: "05:00", offsetMinutes: 420 });
  // Preferensi tanpa kanal jam tenang memakai default aman (mati).
  assert.equal(normalizeNotificationPreferences({}).quietHours?.enabled, false);
});

test("klik notifikasi hanya membuka path internal yang dikenal", () => {
  assert.equal(isAllowedNotificationPath("/akun/pesan/12"), true);
  assert.equal(isAllowedNotificationPath("/akun/notifikasi"), true);
  assert.equal(isAllowedNotificationPath("/admin/pesan/3"), true);
  assert.equal(isAllowedNotificationPath("/portal"), true);
  assert.equal(isAllowedNotificationPath("/lacak/INT-001"), true);
  assert.equal(isAllowedNotificationPath("/"), false);
  assert.equal(isAllowedNotificationPath("https://evil.test/akun/x"), false);
  assert.equal(isAllowedNotificationPath("//evil.test/akun/x"), false);
  assert.equal(isAllowedNotificationPath("/administrator"), false);
  assert.equal(isAllowedNotificationPath("/akunX"), false);
  assert.equal(notificationClickTarget("/akun/pesan/5"), "/akun/pesan/5");
  // Pelanggan jatuh ke beranda, bukan ke panel admin.
  assert.equal(notificationClickTarget("https://evil.test"), "/");
  assert.equal(notificationClickTarget("/tidak-dikenal"), "/");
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

test("label kategori aman untuk nilai lama maupun tak dikenal", () => {
  assert.equal(categoryLabel("chat"), "Pesan");
  assert.equal(categoryLabel("security"), "Keamanan");
  assert.equal(categoryLabel("kategori-lama"), "Sistem");
  assert.equal(categoryLabel(undefined), "Sistem");
});
