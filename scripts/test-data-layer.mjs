/**
 * Uji lapisan data chat & notifikasi terhadap Postgres sungguhan (PGlite/WASM).
 * Menjalankan skema + seluruh migrasi lalu memeriksa invarian keamanan.
 *
 *   npm run test:data-layer
 *
 * Dipakai di CI supaya bug SQL (cast tipe, CTE, RLS-like checks) tertangkap
 * sebelum deploy, bukan setelah.
 */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { stripTypeScriptTypes } from "node:module";
import { PGlite } from "@electric-sql/pglite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const db = await PGlite.create();

let pass = 0;
let fail = 0;
const check = (label, ok, extra = "") => {
  if (ok) {
    pass += 1;
    console.log(`  ok   ${label}`);
  } else {
    fail += 1;
    console.error(`  FAIL ${label}${extra ? ` :: ${extra}` : ""}`);
  }
};

const files = [path.join(root, "db/schema.sql")];
for (const name of readdirSync(path.join(root, "db/migrations")).sort()) {
  if (name.endsWith(".sql") && !name.endsWith(".down.sql")) files.push(path.join(root, "db/migrations", name));
}
for (const file of files) {
  await db.exec(readFileSync(file, "utf8"));
}

// Modul aplikasi memakai alias "@/lib/*" dan helper murni; untuk uji ini keduanya
// diganti binding global yang setara supaya SQL yang dieksekusi benar-benar SQL produksi.
globalThis.sql = { query: async (text, params = []) => (await db.query(text, params)).rows };
Object.assign(globalThis, {
  MESSAGE_PAGE_SIZE: 40,
  TYPING_TTL_MS: 6000,
  directConversationKey: (customerId, adminId) =>
    Number.isInteger(customerId) && Number.isInteger(adminId) && customerId > 0 && adminId > 0
      ? `c${customerId}:a${adminId}`
      : "",
  isPositiveId: (value) => Number.isInteger(value) && value > 0,
  isTypingActive: (state, now = new Date()) => {
    const at = state.typingUntil ? new Date(state.typingUntil).getTime() : Number.NaN;
    return Number.isFinite(at) && at > now.getTime();
  },
  isOnline: (lastSeenAt, now = new Date()) => {
    const seen = lastSeenAt ? new Date(lastSeenAt).getTime() : Number.NaN;
    if (!Number.isFinite(seen)) return false;
    const delta = now.getTime() - seen;
    return delta >= 0 && delta <= 60_000;
  },
  chronological: (rows) => [...rows].sort((a, b) => a.id - b.id),
  participantLabel: (name, kind) =>
    typeof name === "string" && name.trim() ? name.trim() : kind === "admin" ? "Tim in.torma" : "Pelanggan",
  clampNotificationText: (value, max) => {
    const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
    const chars = Array.from(text);
    return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : text;
  },
  normalizeNotificationHref: (value, fallback = "/") => {
    const text = typeof value === "string" ? value.trim() : "";
    return text.startsWith("/") && !text.startsWith("//") ? text : fallback;
  },
  notificationDedupeKey: (category, entity, event) => `${category}:${entity}:${event}`,
  // Cermin dari src/lib/notification-center.ts. Harus identik dengan modul asli:
  // uji ini memakai salinan supaya SQL yang dieksekusi tetap SQL produksi.
  normalizeQuietHours: (input) => {
    const source = input && typeof input === "object" && !Array.isArray(input) ? input : {};
    const clock = (value, fallback) =>
      typeof value === "string" && /^([01]\d|2[0-3]):([0-5]\d)$/.test(value) ? value : fallback;
    const offset = source.offsetMinutes;
    return {
      enabled: source.enabled === true,
      start: clock(source.start, "22:00"),
      end: clock(source.end, "07:00"),
      offsetMinutes:
        typeof offset === "number" && Number.isInteger(offset) && Math.abs(offset) <= 840 ? offset : null,
    };
  },
  DEFAULT_NOTIFICATION_PREFERENCES: {
    pushEnabled: true,
    chatPush: true,
    orderPush: true,
    showMessagePreview: false,
    announcementPush: true,
    securityPush: true,
    quietHours: { enabled: false, start: "22:00", end: "07:00", offsetMinutes: null },
  },
});

async function loadStore(relative) {
  const source = readFileSync(path.join(root, relative), "utf8");
  const stripped = source
    .replace(/^import \{[\s\S]*?\} from "@\/lib\/[a-z-]+";\s*$/gm, "")
    .replace(/^type ParticipantKind = .*$/gm, "");
  const js = stripTypeScriptTypes(stripped, { mode: "transform", sourceMap: false });
  const url = `data:text/javascript;base64,${Buffer.from(js).toString("base64")}`;
  return import(url);
}

const store = await loadStore("src/lib/chat-store.ts");
const notifications = await loadStore("src/lib/notification-store.ts");

await db.query("insert into admin_accounts (username,label,password_hash,role,active) values ($1,$2,$3,$4,true)", ["owner", "Owner Studio", "salt:hash", "owner"]);
await db.query("insert into customers (name,wa,email,password_hash) values ($1,$2,$3,$4)", ["Budi", "62811", "b@x.id", "salt:hash"]);
await db.query("insert into customers (name,wa,email,password_hash) values ($1,$2,$3,$4)", ["Sari", "62812", "s@x.id", "salt:hash"]);

const customer1 = { kind: "customer", id: 1 };
const customer2 = { kind: "customer", id: 2 };
const admin1 = { kind: "admin", id: 1 };

console.log("chat-store");
const conversationId = await store.ensureDirectConversation(1, 1);
check("percakapan langsung bisa dibuat", conversationId === 1, String(conversationId));
check("dibuat ulang memakai baris yang sama", (await store.ensureDirectConversation(1, 1)) === conversationId);
check("tidak ada percakapan ganda", (await db.query("select count(*)::int n from conversations")).rows[0].n === 1);

console.log("keamanan keanggotaan");
check("bukan anggota tidak bisa mengirim", (await store.insertMessage({ conversationId: 1, actor: customer2, body: "x", clientRequestId: null })).reason === "not_member");
check("bukan anggota tidak lolos isMember", (await store.isMember(1, customer2)) === false);
check("bukan anggota tidak melihat pesan", (await store.loadMessages(1, customer2)).length === 0);
check("bukan anggota tidak bisa menandai dibaca", (await store.markConversationRead(1, customer2)) === 0);
check("bukan anggota tidak bisa mengetik", (await store.setTyping(1, customer2)) === false);
check("bukan anggota tidak bisa mute", (await store.setMuted(1, customer2, 60)) === false);
check("bukan anggota tidak bisa melihat lawan bicara", (await store.partnerOf(1, customer2)) === null);

console.log("pengiriman pesan");
const sent = await store.insertMessage({ conversationId: 1, actor: customer1, body: "Halo, mau tanya", clientRequestId: null });
check("anggota bisa mengirim", sent.ok === true, JSON.stringify(sent));
check("balasan admin tersimpan", (await store.insertMessage({ conversationId: 1, actor: admin1, body: "Halo Budi", clientRequestId: null })).ok === true);
const requestId = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const first = await store.insertMessage({ conversationId: 1, actor: customer1, body: "sekali", clientRequestId: requestId });
const second = await store.insertMessage({ conversationId: 1, actor: customer1, body: "sekali", clientRequestId: requestId });
check("kirim ulang idempoten", first.ok && second.ok && second.duplicate && first.message.id === second.message.id);
check("tidak ada baris ganda", (await db.query("select count(*)::int n from messages")).rows[0].n === 3);

console.log("unread & tanda dibaca");
const customerList = await store.listConversations(customer1);
check("pelanggan melihat satu percakapan", customerList.length === 1);
check("unread hanya pesan lawan bicara", customerList[0].unread === 1, String(customerList[0].unread));
const adminList = await store.listConversations(admin1);
check("admin melihat unread pesan pelanggan", adminList[0].unread === 2, String(adminList[0].unread));
check("tanda dibaca hanya menyentuh pesan lawan", (await store.markConversationRead(1, customer1)) === 1);
check("unread bersih setelah dibaca", (await store.listConversations(customer1))[0].unread === 0);

console.log("typing, presence, mute");
check("anggota bisa mengetik", (await store.setTyping(1, customer1)) === true);
check("typing tersimpan sebagai masa kedaluwarsa", (await db.query("select typing_until from conversation_participants where participant_kind = 'customer'")).rows[0].typing_until !== null);
check("mute aktif", (await store.setMuted(1, customer1, 60)) === true && (await store.conversationMuted(1, customer1)) === true);
check("unmute", (await store.setMuted(1, customer1, 0)) === true && (await store.conversationMuted(1, customer1)) === false);

console.log("notification-store");
check("notifikasi tersimpan", (await notifications.createNotification({ recipient: "customer", recipientId: 1, category: "order", title: "Pesanan diterima", body: "INT-001", href: "/lacak/abc", dedupeKey: "INT-001:created" })) === true);
check("dedupe menahan duplikat", (await notifications.createNotification({ recipient: "customer", recipientId: 1, category: "order", title: "Pesanan diterima", dedupeKey: "INT-001:created" })) === false);
check("href eksternal dinetralkan", (await notifications.createNotification({ recipient: "customer", recipientId: 1, category: "system", title: "t", href: "https://evil.test/x" })) === true);
check("href berbahaya menjadi /", (await db.query("select href from app_notifications where category = 'system'")).rows[0].href === "/");
check("judul kosong ditolak", (await notifications.createNotification({ recipient: "customer", recipientId: 1, category: "system", title: "   " })) === false);
check("unread per penerima", (await notifications.unreadNotificationCount("customer", 1)) === 2);
check("jenis penerima membedakan identitas", (await notifications.unreadNotificationCount("admin", 1)) === 0);
check("tanda dibaca hanya milik sendiri", (await notifications.markNotificationsRead("admin", 1)) === 0);
check("menandai semua dibaca", (await notifications.markNotificationsRead("customer", 1)) === 2);
check("preferensi default", (await notifications.notificationPreferences("customer", 1)).chatPush === true);
check(
  "pratinjau pesan mati secara default",
  (await notifications.notificationPreferences("customer", 1)).showMessagePreview === false,
);
const savedPrefs = {
  pushEnabled: true,
  chatPush: false,
  orderPush: true,
  showMessagePreview: true,
  announcementPush: false,
  securityPush: true,
};
await notifications.saveNotificationPreferences("customer", 1, savedPrefs);
const afterSave = await notifications.notificationPreferences("customer", 1);
check("preferensi tersimpan", afterSave.chatPush === false);
check("pratinjau ikut tersimpan", afterSave.showMessagePreview === true);
check("pengumuman ikut tersimpan", afterSave.announcementPush === false);
check("preferensi diterapkan ke baris lain tanpa menimpa", afterSave.orderPush === true);
await notifications.saveNotificationPreferences("customer", 1, {
  ...savedPrefs,
  pushEnabled: false,
  chatPush: true,
});
check("preferensi di-upsert bukan digandakan", (await db.query("select count(*)::int n from notification_preferences")).rows[0].n === 1);
check("upsert menimpa nilai lama", (await notifications.notificationPreferences("customer", 1)).pushEnabled === false);
check(
  "preferensi admin terpisah dari pelanggan",
  (await notifications.notificationPreferences("admin", 1)).showMessagePreview === false,
);

console.log("paginasi riwayat (spesifikasi §6.3)");
await store.ensureDirectConversation(2, 1);
const conv2 = (await db.query("select id from conversations where direct_key = 'c2:a1'")).rows[0].id;
for (let i = 0; i < 7; i += 1) {
  await store.insertMessage({ conversationId: conv2, actor: customer2, body: `pesan ${i}`, clientRequestId: null });
}
const newest = await store.loadMessagePage(conv2, customer2, { limit: 3 });
check("halaman terbaru berurutan kronologis", newest.messages.map((m) => m.body).join(",") === "pesan 4,pesan 5,pesan 6", newest.messages.map((m) => m.body).join(","));
check("masih ada halaman lebih lama", newest.hasMore === true);
check("kursor halaman berikutnya adalah pesan tertua", newest.nextCursor === newest.messages[0].id);
const older = await store.loadMessagePage(conv2, customer2, { limit: 3, beforeId: newest.nextCursor });
check("halaman lebih lama tidak tumpang tindih", older.messages.every((m) => m.id < newest.nextCursor));
check("halaman lebih lama berurutan kronologis", older.messages.map((m) => m.body).join(",") === "pesan 1,pesan 2,pesan 3", older.messages.map((m) => m.body).join(","));
const oldest = await store.loadMessagePage(conv2, customer2, { limit: 3, beforeId: older.messages[0].id });
check("halaman terakhir menandai tidak ada lagi", oldest.hasMore === false && oldest.nextCursor === null);
check("halaman terakhir memuat sisa pesan", oldest.messages.map((m) => m.body).join(",") === "pesan 0", oldest.messages.map((m) => m.body).join(","));
const after = await store.loadMessagePage(conv2, customer2, { afterId: newest.messages[1].id });
check("after hanya memuat pesan yang lebih baru", after.messages.map((m) => m.body).join(",") === "pesan 6", after.messages.map((m) => m.body).join(","));
check("bukan anggota tidak mendapat halaman riwayat", (await store.loadMessagePage(conv2, customer1, {})).messages.length === 0);
check("bukan anggota tidak dapat kursor walau id valid", (await store.loadMessagePage(conv2, customer1, { beforeId: newest.nextCursor })).hasMore === false);

console.log("presence & mengetik lawan bicara");
// Percakapan 1 berisi pelanggan Budi dan admin; "mengetik" dikirim oleh admin
// lalu dibaca dari sisi pelanggan, persis seperti alur sebenarnya.
await store.setTyping(1, admin1);
const typed = await store.partnerPresence(1, customer1);
check("status mengetik admin terlihat oleh pelanggan", typed !== null && typed.typing === true, JSON.stringify(typed));
check("nama lawan bicara dari data partisipan", typed !== null && typed.name.length > 0, String(typed?.name));
await store.setTyping(1, customer1);
const typedByAdmin = await store.partnerPresence(1, admin1);
check("status mengetik pelanggan terlihat oleh admin", typedByAdmin !== null && typedByAdmin.typing === true, JSON.stringify(typedByAdmin));
check("bukan anggota tidak bisa membaca presence", (await store.partnerPresence(conv2, { kind: "customer", id: 99 })) === null);

console.log("isolasi notifikasi antar penerima");
await notifications.createNotification({ recipient: "customer", recipientId: 2, category: "chat", title: "Untuk Sari" });
check("notifikasi milik penerima lain tidak terbaca", (await notifications.listNotifications("customer", 1)).every((n) => n.title !== "Untuk Sari"));
check("menandai semua dibaca pelanggan 1 tidak menyentuh pelanggan 2", (await notifications.unreadNotificationCount("customer", 2)) === 1);

console.log("baca per item, arsip, dan paginasi kotak masuk");
await notifications.createNotification({ recipient: "customer", recipientId: 2, category: "order", title: "Pesanan Sari" });
const sariList = await notifications.listNotifications("customer", 2);
check("kotak masuk urut terbaru dulu", sariList[0].title === "Pesanan Sari", sariList.map((n) => n.title).join(","));
const targetId = sariList[0].id;
// IDOR: pelanggan 1 menebak id notifikasi pelanggan 2.
check("tidak bisa menandai dibaca notifikasi orang lain", (await notifications.markNotificationsRead("customer", 1, [targetId])) === 0);
check("notifikasi orang lain tetap belum dibaca", (await notifications.unreadNotificationCount("customer", 2)) === 2);
check("tidak bisa mengarsipkan notifikasi orang lain", (await notifications.archiveNotification("customer", 1, targetId)) === false);
check("arsip orang lain tidak mengurangi daftar korban", (await notifications.listNotifications("customer", 2)).length === 2);
// Pemilik sah.
check("pemilik menandai satu notifikasi dibaca", (await notifications.markNotificationsRead("customer", 2, [targetId])) === 1);
check("tanda dibaca idempoten", (await notifications.markNotificationsRead("customer", 2, [targetId])) === 0);
check("sisa satu belum dibaca", (await notifications.unreadNotificationCount("customer", 2)) === 1);
check("pemilik mengarsipkan notifikasi", (await notifications.archiveNotification("customer", 2, targetId)) === true);
check("arsip hilang dari daftar", (await notifications.listNotifications("customer", 2)).every((n) => n.id !== targetId));
check("arsip tidak mengurangi unread yang sudah nol untuk item itu", (await notifications.unreadNotificationCount("customer", 2)) <= 1);
check("arsip ganda ditolak", (await notifications.archiveNotification("customer", 2, targetId)) === false);
check("baris tetap ada untuk audit", (await db.query("select count(*)::int n from app_notifications where id = $1", [targetId])).rows[0].n === 1);
// Paginasi kotak masuk.
for (let i = 0; i < 5; i += 1) {
  await notifications.createNotification({ recipient: "customer", recipientId: 1, category: "order", title: `Paginasi ${i}` });
}
const page1 = await notifications.listNotifications("customer", 1, 2);
check("halaman kotak masuk dibatasi", page1.length === 2);
const cursor1 = notifications.nextNotificationCursor(page1, 2);
check("kursor kotak masuk tersedia bila penuh", cursor1 === page1[1].id);
const page2 = await notifications.listNotifications("customer", 1, 2, { beforeId: cursor1 });
check("halaman berikutnya tidak tumpang tindih", page2.every((n) => n.id < cursor1));
check("halaman pendek berarti habis", notifications.nextNotificationCursor([], 2) === null);

console.log("notifikasi operasional admin (R-11)");
await db.query("insert into admin_accounts (username,label,password_hash,role,active) values ($1,$2,$3,$4,true)", ["staf", "Staf", "s:h", "staff"]);
await db.query("insert into admin_accounts (username,label,password_hash,role,active) values ($1,$2,$3,$4,false)", ["nonaktif", "Nonaktif", "s:h", "staff"]);
const activeAdmins = await notifications.activeAdminIds();
check("hanya admin aktif yang menjadi tujuan", activeAdmins.length === 2, JSON.stringify(activeAdmins));
const nonaktifId = (await db.query("select id from admin_accounts where username = 'nonaktif'")).rows[0].id;
check("admin nonaktif tidak ikut", !activeAdmins.includes(nonaktifId));
const beforeOrder = await notifications.unreadNotificationCount("admin", 1);
const madeOrder = await notifications.notifyAdmins({ category: "order", title: "Pesanan baru", body: "INT-001 masuk", href: "/admin", dedupeKey: "order:INT-001:created" });
check("pesanan baru tercatat untuk setiap admin aktif", madeOrder === 2, String(madeOrder));
check("kotak masuk admin bertambah", (await notifications.unreadNotificationCount("admin", 1)) === beforeOrder + 1);
check("admin nonaktif tidak menerima notifikasi", (await notifications.unreadNotificationCount("admin", nonaktifId)) === 0);
check("kunci dedupe sama per admin", (await db.query("select count(distinct dedupe_key)::int n from app_notifications where recipient_kind = 'admin' and dedupe_key is not null and title = 'Pesanan baru'")).rows[0].n === 1);
const repeat = await notifications.notifyAdmins({ category: "order", title: "Pesanan baru", body: "INT-001 masuk", href: "/admin", dedupeKey: "order:INT-001:created" });
check("webhook/form diulang tidak menggandakan", repeat === 0, String(repeat));
const madePayment = await notifications.notifyAdmins({ category: "payment", title: "Pembayaran terverifikasi", body: "INT-001 lunas", href: "/admin/pembayaran", dedupeKey: "payment:INT-001:evt-1" });
check("pembayaran tercatat untuk admin", madePayment === 2, String(madePayment));
check("href pembayaran menuju halaman internal", (await notifications.listNotifications("admin", 1)).some((n) => n.href === "/admin/pembayaran"));

console.log("jam tenang (R-13)");
const quietPrefs = {
  pushEnabled: true,
  chatPush: true,
  orderPush: true,
  showMessagePreview: false,
  announcementPush: true,
  securityPush: true,
  quietHours: { enabled: true, start: "21:30", end: "06:00", offsetMinutes: 420 },
};
await notifications.saveNotificationPreferences("customer", 1, quietPrefs);
const quietSaved = (await notifications.notificationPreferences("customer", 1)).quietHours;
check("jam tenang tersimpan", quietSaved.enabled === true);
check("jam mulai tersimpan", quietSaved.start === "21:30", String(quietSaved.start));
check("jam selesai tersimpan", quietSaved.end === "06:00", String(quietSaved.end));
check("offset zona waktu tersimpan", quietSaved.offsetMinutes === 420, String(quietSaved.offsetMinutes));
check("helper quietHoursFor sejalan", (await notifications.quietHoursFor("customer", 1)).enabled === true);
// Nilai rusak dari klien tidak boleh melanggar constraint: dinormalisasi lebih dulu.
await notifications.saveNotificationPreferences("customer", 1, {
  ...quietPrefs,
  quietHours: { enabled: true, start: "99:99", end: "abc", offsetMinutes: 99999 },
});
const repaired = (await notifications.notificationPreferences("customer", 1)).quietHours;
check("jam rusak dinormalkan, bukan error", repaired.start === "22:00" && repaired.end === "07:00", JSON.stringify(repaired));
check("offset di luar batas dibuang", repaired.offsetMinutes === null, String(repaired.offsetMinutes));
// Constraint tetap menjaga jalur tulis lain (SQL langsung).
let rejected = false;
try {
  await db.query("update notification_preferences set quiet_start = '25:00' where recipient_id = 1");
} catch {
  rejected = true;
}
check("constraint database menolak jam tidak sah", rejected === true);
// Mematikan jam tenang menyimpan sakelar tanpa menghapus jadwalnya.
await notifications.saveNotificationPreferences("customer", 1, quietPrefs);
await notifications.saveNotificationPreferences("customer", 1, {
  ...quietPrefs,
  quietHours: { ...quietPrefs.quietHours, enabled: false },
});
const off = (await notifications.notificationPreferences("customer", 1)).quietHours;
check("jam tenang bisa dimatikan tanpa kehilangan jadwal", off.enabled === false && off.start === "21:30");

// Jendela deploy: kode baru lebih dulu aktif sebelum migrasi dijalankan.
// Simulasi ini memastikan halaman tidak error 500 pada skema lama.
console.log("skema pra-migrasi (jendela deploy)");
{
  const oldDb = await PGlite.create();
  await oldDb.exec(readFileSync(path.join(root, "db/schema.sql"), "utf8"));
  // Skema "sebelum rilis ini": migrasi <= 2026-12-03 saja. `app_notifications`
  // baru ada sejak migrasi 2026-12-03, jadi tanpa itu tabelnya tidak ada.
  for (const name of readdirSync(path.join(root, "db/migrations")).sort()) {
    if (!name.endsWith(".sql") || name.endsWith(".down.sql")) continue;
    // Bandingkan tanggal saja: "2026-12-03-x.sql" > "2026-12-03" bernilai true
    // bila dibandingkan utuh, sehingga migrasi 2026-12-03 ikut terlewat.
    if (name.slice(0, 10) > "2026-12-03") continue;
    await oldDb.exec(readFileSync(path.join(root, "db/migrations", name), "utf8"));
  }
  const previousSql = globalThis.sql;
  globalThis.sql = { query: async (text, params = []) => (await oldDb.query(text, params)).rows };
  const oldNotifications = await loadStore("src/lib/notification-store.ts");
  try {
    await oldDb.query(
      "insert into admin_accounts (username,label,password_hash,role,active) values ($1,$2,$3,$4,true)",
      ["owner", "Owner", "salt:hash", "owner"],
    );
    const missing = await oldDb.query(
      "select count(*)::int n from information_schema.columns where table_name = 'app_notifications' and column_name = 'archived_at'",
    );
    check("skema lama memang tanpa kolom arsip", missing.rows[0].n === 0);
    await oldDb.query(
      "insert into app_notifications (recipient_kind,recipient_id,category,title,body) values ('admin',1,'order','Lama','isi')",
    );
    check("kotak masuk tetap terbaca tanpa migrasi", (await oldNotifications.listNotifications("admin", 1, 10)).length === 1);
    check("hitungan unread tetap jalan tanpa migrasi", (await oldNotifications.unreadNotificationCount("admin", 1)) === 1);
    check("menandai dibaca tetap jalan", (await oldNotifications.markNotificationsRead("admin", 1)) === 1);
    check("arsip tidak melempar error, hanya tidak tersedia", (await oldNotifications.archiveNotification("admin", 1, 1)) === false);
    check("preferensi jatuh ke default aman", (await oldNotifications.notificationPreferences("admin", 1)).showMessagePreview === false);
    const made = await oldNotifications.notifyAdmins({ category: "order", title: "Baru", body: "b", href: "/admin" });
    check("notifikasi admin tetap tercatat tanpa migrasi", made === 1, String(made));
  } finally {
    globalThis.sql = previousSql;
    await oldDb.close();
  }
}

console.log(`\n== ${pass} lulus, ${fail} gagal ==`);
if (fail > 0) process.exitCode = 1;
