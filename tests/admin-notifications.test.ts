import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { stripTypeScriptTypes } from "node:module";

/**
 * Notifikasi operasional admin (R-11/R-12).
 *
 * `dispatchAdminNotification` dimuat dengan `activeAdminIds`, `notifyAdmins`,
 * `notificationPreferences`, dan pengiriman push diganti tiruan. Yang diuji:
 * preferensi per akun benar-benar dihormati, pratinjau tidak bocor saat
 * dimatikan, dan kegagalan notifikasi TIDAK PERNAH sampai ke jalur
 * pesanan/pembayaran.
 */

type Prefs = {
  pushEnabled: boolean;
  chatPush: boolean;
  orderPush: boolean;
  showMessagePreview: boolean;
  announcementPush: boolean;
  securityPush: boolean;
  quietHours?: { enabled: boolean; start: string; end: string; offsetMinutes: number | null } | null;
};

const basePrefs: Prefs = {
  pushEnabled: true,
  chatPush: true,
  orderPush: true,
  showMessagePreview: false,
  announcementPush: true,
  securityPush: true,
};

let adminIds: number[] = [1, 2];
let prefsById = new Map<number, Prefs>();
let sent: Array<{ to: string; title: string; body: string; url: string }> = [];
/** Id admin yang sengaja dibuat gagal saat mengambil langganan push. */
let failFor = new Set<number>();
let inbox: Array<Record<string, unknown>> = [];
let failLookup = false;

const MODULES: Record<string, Record<string, unknown>> = {
  "@/lib/db": { sql: { query: async () => [] } },
  "@/lib/push-validation": { validVapidConfiguration: () => true },
  "@/lib/notification-center": {
    notificationClickTarget: (value: unknown) => {
      const text = typeof value === "string" ? value : "";
      return text.startsWith("/") && !text.startsWith("//") ? text : "/";
    },
    pushPreview: (prefs: Prefs, detail: { preview: string; generic: string }) =>
      prefs.showMessagePreview ? detail.preview.trim() || detail.generic : detail.generic,
    // Meniru src/lib/notification-center.ts: jam tenang memblokir push biasa.
    shouldPush: (
      category: string,
      prefs: Prefs,
      muted: boolean,
      quiet?: { enabled: boolean; start: string; end: string; offsetMinutes: number | null } | null,
    ) => {
      if (muted || !prefs.pushEnabled) return false;
      const inQuiet = Boolean(quiet?.enabled && quiet.offsetMinutes !== null);
      if (category !== "security" && inQuiet) return false;
      return category === "order" || category === "payment" ? prefs.orderPush : false;
    },
  },
  "@/lib/notification-store": {
    activeAdminIds: async () => {
      if (failLookup) throw new Error("db down");
      return adminIds;
    },
    notificationPreferences: async (kind: string, id: number) =>
      prefsById.get(id) ?? { ...basePrefs },
    notifyAdmins: async (input: Record<string, unknown>) => {
      inbox.push(input);
      return adminIds.length;
    },
  },
};

/**
 * Stub per modul. `web-push` menangkap `sendNotification` supaya `deliverPush`
 * yang asli tetap dieksekusi (termasuk logika pembersihan langganan mati),
 * tanpa ada permintaan jaringan sungguhan.
 */
function stubsFor(spec: string): Record<string, unknown> {
  if (spec === "web-push") {
    return {
      setVapidDetails: () => undefined,
      sendNotification: async (
        subscription: { endpoint?: string } | undefined,
        payload: string,
      ) => {
        const parsed = JSON.parse(payload) as { title: string; body: string; url: string };
        sent.push({
          to: String(subscription?.endpoint ?? ""),
          title: parsed.title,
          body: parsed.body,
          url: parsed.url,
        });
        return { statusCode: 201 };
      },
    };
  }
  return MODULES[spec];
}

async function loadPush() {
  const source = stripTypeScriptTypes(
    readFileSync(new URL("../src/lib/push-notifications.ts", import.meta.url), "utf8"),
    { mode: "transform", sourceMap: false },
  );
  // Kirim ke layanan push tidak boleh terjadi di test: `web-push` diganti deng.
  const withoutImports = source.replace(/^import\s+[\s\S]*?;\s*$/gm, "");
  const uses = [...source.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
  const unique = [...new Set(uses)];
  const deps = unique
    .map((spec, index) => {
      if (spec !== "web-push" && !MODULES[spec]) throw new Error(`Tidak ada stub untuk "${spec}"`);
      const names = Object.keys(stubsFor(spec)).join(", ");
      return `globalThis.__stubs[${JSON.stringify(spec)}] = globalThis.__all[${index}];\nconst { ${names} } = globalThis.__all[${index}];`;
    })
    .join("\n");
  // Substitusi hanya pada dua batas I/O: ketersediaan konfigurasi VAPID dan
  // daftar langganan perangkat. `pushToRecipient` dan `deliverPush` tetap asli.
  const patched = withoutImports
    .replace(/^export function webPushConfigured\(\)[^{]*\{[\s\S]*?\n\}/m, "function webPushConfigured() { return true; }")
    .replace(
      /^export async function pushSubscriptionsFor\([\s\S]*?\n\}/m,
      // Modul data-URL tidak melihat variabel test, jadi ambil lewat globalThis.
      `async function pushSubscriptionsFor(owner) {
         if (globalThis.__failFor.has(owner.id)) throw new Error("langganan gagal dimuat");
         return [{ id: 1, endpoint: "https://fcm.googleapis.com/fcm/send/admin-" + owner.id, p256dh: "a", auth: "b" }];
       }`,
    );
  const code = `${deps}\n${patched}`;
  (globalThis as unknown as Record<string, unknown>).__all = unique.map((spec) => stubsFor(spec));
  (globalThis as unknown as Record<string, unknown>).__stubs = {};
  // Satu instance saja: reset test memakai .clear() agar binding tidak putus.
  (globalThis as unknown as Record<string, unknown>).__failFor = failFor;
  return (await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`)) as {
    dispatchAdminNotification: (input: Record<string, unknown>) => Promise<void>;
  };
}

let dispatch: (input: Record<string, unknown>) => Promise<void>;

test.before(async () => {
  // `webPushConfigured()` membaca env; set agar jalur push benar-benar jalan.
  process.env.VAPID_PUBLIC_KEY ??= "B".repeat(87);
  process.env.VAPID_PRIVATE_KEY ??= "C".repeat(43);
  process.env.VAPID_SUBJECT ??= "mailto:test@example.com";
  const mod = await loadPush();
  dispatch = mod.dispatchAdminNotification;
});

test.beforeEach(() => {
  adminIds = [1, 2];
  prefsById = new Map();
  sent = [];
  failFor.clear();
  inbox = [];
  failLookup = false;
});

test("pesanan baru masuk kotak masuk setiap admin aktif", async () => {
  await dispatch({
    category: "order",
    title: "Pesanan baru",
    preview: "Pesanan INT-1 masuk.",
    genericBody: "Ada pesanan baru yang perlu ditinjau.",
    href: "/admin",
    dedupeKey: "order:INT-1:created",
  });
  assert.equal(inbox.length, 1, "notifyAdmins dipanggil sekali untuk semua admin");
  assert.equal(inbox[0].category, "order");
  assert.equal(inbox[0].dedupeKey, "order:INT-1:created");
});

test("pratinjau tidak bocor bila admin tidak mengizinkannya", async () => {
  prefsById.set(1, { ...basePrefs, showMessagePreview: false });
  await dispatch({
    category: "payment",
    title: "Pembayaran terverifikasi",
    preview: "Pembayaran INT-9 sebesar Rp 250.000 sudah diterima.",
    genericBody: "Pembayaran masuk. Buka admin untuk melihat pesanan.",
    href: "/admin/pembayaran",
  });
  // Dua admin aktif, keduanya belum mengizinkan pratinjau.
  assert.equal(sent.length, 2);
  for (const item of sent) {
    assert.equal(item.body, "Pembayaran masuk. Buka admin untuk melihat pesanan.");
    assert.doesNotMatch(item.body, /250\.000/, "nominal tidak boleh muncul saat pratinjau mati");
  }
});

test("admin yang mengaktifkan pratinjau menerima rincian", async () => {
  prefsById.set(1, { ...basePrefs, showMessagePreview: true });
  await dispatch({
    category: "payment",
    title: "Pembayaran terverifikasi",
    preview: "Pembayaran INT-9 sebesar Rp 250.000 sudah diterima.",
    genericBody: "Pembayaran masuk.",
    href: "/admin/pembayaran",
  });
  // Hanya admin 1 yang mengaktifkan pratinjau; admin 2 tetap generik.
  assert.equal(sent.length, 2);
  const withDetail = sent.filter((item) => /250\.000/.test(item.body));
  assert.equal(withDetail.length, 1, "hanya admin yang menyetujui pratinjau menerima rincian");
  assert.match(withDetail[0].to, /admin-1$/, "yang menerima rincian adalah admin 1");
});

test("preferensi per akun dihormati: yang mematikan tidak menerima push", async () => {
  prefsById.set(1, { ...basePrefs, pushEnabled: false });
  prefsById.set(2, { ...basePrefs, orderPush: false });
  await dispatch({ category: "order", title: "Pesanan baru", preview: "p", genericBody: "g", href: "/admin" });
  assert.equal(sent.length, 0, "kedua admin mematikan notifikasi kategori ini");
  assert.equal(inbox.length, 1, "kotak masuk tetap terisi walau push dimatikan");
});

test("jam tenang menahan push tetapi kotak masuk tetap terisi", async () => {
  const quiet = { enabled: true, start: "00:00", end: "23:59", offsetMinutes: 420 };
  prefsById.set(1, { ...basePrefs, quietHours: quiet });
  await dispatch({
    category: "order",
    title: "Pesanan baru",
    preview: "p",
    genericBody: "g",
    href: "/admin",
  });
  // Admin 1 berada dalam jam tenang; admin 2 tidak mengaturnya.
  assert.equal(sent.length, 1, "hanya admin di luar jam tenang yang menerima push");
  assert.match(sent[0].to, /admin-2$/, "yang menerima push adalah admin tanpa jam tenang");
  assert.equal(inbox.length, 1, "notifikasi tetap tercatat di kotak masuk");

  // Bila semua admin memasang jam tenang, tidak ada push sama sekali.
  sent = [];
  prefsById.set(2, { ...basePrefs, quietHours: quiet });
  await dispatch({ category: "order", title: "Pesanan baru", preview: "p", genericBody: "g", href: "/admin" });
  assert.equal(sent.length, 0, "tanpa pengecualian, jam tenang menahan semua push");
});

test("kegagalan push satu admin tidak membungkam admin lain", async () => {
  // Admin 1 gagal saat mengambil langganan; admin 2 harus tetap menerima push.
  failFor.add(1);
  await dispatch({ category: "order", title: "Pesanan baru", preview: "p", genericBody: "g", href: "/admin" });
  failFor.clear();
  assert.equal(sent.length, 1, "admin 2 tetap menerima push");
  assert.match(sent[0].to, /admin-2$/);
});

test("siaran lama ke semua perangkat sudah tidak ada", () => {
  const source = readFileSync(new URL("../src/lib/push-notifications.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /export async function sendAdminPush/, "jalur siaran tanpa preferensi harus hilang");
  assert.match(source, /export async function dispatchAdminNotification/);
});

test("tujuan klik selalu path internal yang dikenal", async () => {  await dispatch({
    category: "order",
    title: "Pesanan baru",
    preview: "p",
    genericBody: "g",
    href: "https://evil.test/steal",
  });
  assert.ok(sent.length >= 1);
  for (const item of sent) assert.equal(item.url, "/", "url asing harus jatuh ke beranda");
});

test("kegagalan database tidak melempar ke jalur pesanan/pembayaran", async () => {
  failLookup = true;
  await assert.doesNotReject(
    dispatch({ category: "payment", title: "x", preview: "p", genericBody: "g", href: "/admin/pembayaran" }),
    "dispatchAdminNotification tidak boleh melempar error",
  );
  assert.equal(sent.length, 0);
});

test("tanpa admin aktif tidak ada yang dikirim", async () => {
  adminIds = [];
  await dispatch({ category: "order", title: "x", preview: "p", genericBody: "g", href: "/admin" });
  assert.equal(inbox.length, 0);
  assert.equal(sent.length, 0);
});

test("jalur pesanan & pembayaran memakai dispatch, bukan siaran lama", () => {
  for (const file of ["src/app/actions.ts", "src/lib/payment-settle.ts"]) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    assert.match(source, /dispatchAdminNotification\(/, `${file} belum memakai dispatch`);
    assert.doesNotMatch(source, /sendAdminPush\(/, `${file} masih memakai siaran lama`);
  }
  // Pesanan baru tidak boleh menggandakan notifikasi saat form diulang.
  const actions = readFileSync(new URL("../src/app/actions.ts", import.meta.url), "utf8");
  assert.match(actions, /dedupeKey: `order:\$\{order\.code\}:created`/);
});
