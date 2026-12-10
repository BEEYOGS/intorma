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
  DEFAULT_NOTIFICATION_PREFERENCES: { pushEnabled: true, chatPush: true, orderPush: true },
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
await notifications.saveNotificationPreferences("customer", 1, { pushEnabled: true, chatPush: false, orderPush: true });
check("preferensi tersimpan", (await notifications.notificationPreferences("customer", 1)).chatPush === false);
await notifications.saveNotificationPreferences("customer", 1, { pushEnabled: false, chatPush: true, orderPush: true });
check("preferensi di-upsert bukan digandakan", (await db.query("select count(*)::int n from notification_preferences")).rows[0].n === 1);

console.log(`\n== ${pass} lulus, ${fail} gagal ==`);
if (fail > 0) process.exitCode = 1;
