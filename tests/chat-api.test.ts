import assert from "node:assert/strict";
import { stripTypeScriptTypes } from "node:module";
import { readFileSync } from "node:fs";
import test from "node:test";

/**
 * Uji tingkat API untuk /api/chat. Modul rute dimuat apa adanya dan hanya batas
 * sesi (currentChatActor) yang diganti, sehingga perilaku otorisasi, status
 * HTTP, dan header cache yang diuji adalah kode produksi.
 */

type Actor = { kind: "admin" | "customer"; id: number } | null;

const ROUTE = new URL("../src/app/api/chat/route.ts", import.meta.url);

const STUBS: Record<string, Record<string, unknown>> = {
  "next/server": {
    NextResponse: {
      json(body: unknown, init?: { status?: number; headers?: Record<string, string> }) {
        return { body, status: init?.status ?? 200, headers: init?.headers ?? {} };
      },
    },
  },
  "next/cache": { revalidatePath: () => undefined },
};

const calls: Array<{ fn: string; args: unknown[] }> = [];
let actor: Actor = null;
let readResult: { ok: boolean; read: number } = { ok: true, read: 2 };
let pageResult = { messages: [{ id: 9 }], hasMore: true, nextCursor: 3 };
let presenceResult: { name: string; online: boolean; typing: boolean } | null = { name: "Budi", online: true, typing: false };
let throttled = false;

const record = (fn: string) => (...args: unknown[]) => {
  calls.push({ fn, args });
  return undefined;
};

const MODULES: Record<string, Record<string, unknown>> = {
  "@/lib/chat-command": {
    chatRateLimited: async () => {
      calls.push({ fn: "chatRateLimited", args: [] });
      return throttled;
    },
    // Bentuk asli ChatActor: { key: { kind, id }, href }. Sesi = null berarti 401.
    currentChatActor: async () =>
      actor
        ? {
            key: { kind: actor.kind, id: actor.id },
            href: actor.kind === "admin" ? "/admin/pesan" : "/akun/pesan",
          }
        : null,
    openConversation: async (...args: unknown[]) => {
      calls.push({ fn: "openConversation", args });
      return readResult;
    },
    sendChatMessage: async (...args: unknown[]) => {
      calls.push({ fn: "sendChatMessage", args });
      return { ok: true, message: { id: 1 }, duplicate: false };
    },
    chatTyping: async (...args: unknown[]) => {
      calls.push({ fn: "chatTyping", args });
      return true;
    },
  },
  "@/lib/chat-store": {
    loadMessagePage: async (...args: unknown[]) => {
      calls.push({ fn: "loadMessagePage", args });
      return pageResult;
    },
    partnerPresence: async (...args: unknown[]) => {
      calls.push({ fn: "partnerPresence", args });
      return presenceResult;
    },
  },
  "@/lib/notification-store": {
    listNotifications: async () => [],
    unreadNotificationCount: async () => 4,
    markNotificationsRead: async (...args: unknown[]) => {
      calls.push({ fn: "markNotificationsRead", args });
      return 3;
    },
  },
};

/**
 * Modul murni (tanpa I/O) dimuat apa adanya supaya uji memakai implementasi
 * asli untuk parsing cursor dan batas halaman, bukan tiruan yang bisa menyimpang.
 */
async function loadPure(path: string): Promise<Record<string, unknown>> {
  const source = stripTypeScriptTypes(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"), {
    mode: "transform",
    sourceMap: false,
  });
  const withoutImports = source.replace(/^import\s+[\s\S]*?;\s*$/gm, "");
  const encoded = Buffer.from(withoutImports).toString("base64");
  return import(`data:text/javascript;base64,${encoded}`);
}

async function loadRoute() {
  const chat = await loadPure("src/lib/chat.ts");
  const chatShared = await loadPure("src/lib/chat-shared.ts");
  MODULES["@/lib/chat"] = chat;
  MODULES["@/lib/chat-shared"] = chatShared;
  const source = stripTypeScriptTypes(readFileSync(ROUTE, "utf8"), { mode: "transform", sourceMap: false });
  const uses = [...source.matchAll(/from\s+"([^"]+)"/g)].map((match) => match[1]);
  const unique = [...new Set(uses)];
  const deps = unique.map((specifier) => {
    const stub = STUBS[specifier] ?? MODULES[specifier];
    if (!stub) throw new Error(`Tidak ada stub untuk import "${specifier}"`);
    return `const __m_${unique.indexOf(specifier)} = ${JSON.stringify(specifier)}; globalThis.__stubs[__m_${unique.indexOf(specifier)}];
const { ${Object.keys(stub).join(", ")} } = globalThis.__stubs[__m_${unique.indexOf(specifier)}];`;
  });
  // Import dihapus lalu diganti destructuring dari stub; nama yang di-import
  // dipertahankan supaya kode rute tidak berubah satu baris pun.
  const body = source.replace(/import\s+[\s\S]*?;\s*$/gm, "");
  const code = `${deps.join("\n")}\n${body}`;
  (globalThis as unknown as { __stubs: Record<string, Record<string, unknown>> }).__stubs = {
    ...STUBS,
    ...MODULES,
  };
  const encoded = Buffer.from(code).toString("base64");
  return import(`data:text/javascript;base64,${encoded}`);
}

let route: {
  GET: (request: Request) => Promise<{ status: number; body: Record<string, unknown>; headers: Record<string, string> }>;
  POST: (request: Request) => Promise<{ status: number; body: Record<string, unknown>; headers: Record<string, string> }>;
};

test.before(async () => {
  route = (await loadRoute()) as unknown as typeof route;
});

function get(query = "") {
  return route.GET(new Request(`https://app.test/api/chat${query}`));
}

function post(payload: unknown) {
  return route.POST(
    new Request("https://app.test/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof payload === "string" ? payload : JSON.stringify(payload),
    }),
  );
}

test.beforeEach(() => {
  calls.length = 0;
  actor = null;
  throttled = false;
  readResult = { ok: true, read: 2 };
  presenceResult = { name: "Budi", online: true, typing: false };
});

test("tanpa sesi selalu 401 dan tidak menyentuh database", async () => {
  for (const response of [await get(), await get("?conversation=5"), await post({ action: "read" }), await post({ action: "send" })]) {
    assert.equal(response.status, 401);
  }
  assert.equal(calls.length, 0, "tidak boleh ada query saat belum login");
});

test("respons pesan pribadi tidak boleh di-cache", async () => {
  actor = { kind: "customer", id: 1 };
  const list = await get();
  const thread = await get("?conversation=5");
  for (const response of [list, thread]) {
    assert.match(String(response.headers["Cache-Control"]), /no-store/);
  }
});

test("kuota menerapkan 429 dengan Retry-After, bukan 500", async () => {
  actor = { kind: "customer", id: 1 };
  throttled = true;
  const response = await get();
  assert.equal(response.status, 429);
  assert.equal(response.headers["Retry-After"], "10");
  assert.equal(calls.filter((call) => call.fn === "listNotifications" || call.fn === "loadMessagePage").length, 0);
  throttled = false;
});

test("polling GET tidak menulis: tanda baca hanya lewat mark=1", async () => {
  actor = { kind: "customer", id: 1 };
  await get("?conversation=5");
  assert.equal(calls.filter((call) => call.fn === "openConversation").length, 0, "polling biasa tidak boleh menandai dibaca");
  assert.equal(calls.filter((call) => call.fn === "markNotificationsRead").length, 0);

  calls.length = 0;
  const marked = await get("?conversation=5&mark=1");
  assert.equal(marked.status, 200);
  assert.equal(calls.filter((call) => call.fn === "openConversation").length, 1);
  // Membuka utas hanya menandai pesan, bukan seluruh kotak masuk notifikasi.
  // Ditegakkan untuk mode GET maupun POST agar regresi ini tidak bisa masuk lagi.
  assert.equal(calls.filter((call) => call.fn === "markNotificationsRead").length, 0);
  assert.equal(marked.body.read, 2);

  calls.length = 0;
  const posted = await post({ action: "read", conversationId: 5 });
  assert.equal(posted.status, 200);
  assert.equal(calls.filter((call) => call.fn === "openConversation").length, 1);
  assert.equal(
    calls.filter((call) => call.fn === "markNotificationsRead").length,
    0,
    "membuka utas tidak boleh mengosongkan kotak masuk notifikasi",
  );
});

test("non-anggota mendapat 404 dan tidak menerima isi percakapan", async () => {
  actor = { kind: "customer", id: 7 };
  presenceResult = null;
  const response = await get("?conversation=5");
  assert.equal(response.status, 404);
  assert.equal(response.body.messages, undefined);
  assert.equal(response.body.presence, undefined);

  readResult = { ok: false, read: 0 };
  const marked = await get("?conversation=5&mark=1");
  assert.equal(marked.status, 404);
  assert.equal(calls.filter((call) => call.fn === "markNotificationsRead").length, 0);
});

test("penanda dibaca tanpa id percakapan adalah aksi eksplisit kotak masuk", async () => {
  actor = { kind: "customer", id: 4 };
  const response = await post({ action: "read" });
  assert.equal(response.status, 200);
  assert.deepEqual(calls.find((call) => call.fn === "markNotificationsRead")?.args, ["customer", 4]);
  assert.equal(calls.filter((call) => call.fn === "openConversation").length, 0);
});

test("aksi read dengan percakapan orang lain tidak menandai apa pun", async () => {
  actor = { kind: "customer", id: 4 };
  readResult = { ok: false, read: 0 };
  const response = await post({ action: "read", conversationId: 999 });
  assert.equal(response.status, 404);
  assert.equal(calls.filter((call) => call.fn === "markNotificationsRead").length, 0);
});

test("cursor dan batas halaman diteruskan dengan tipe yang aman", async () => {
  actor = { kind: "admin", id: 2 };
  await get("?conversation=5&before=40&limit=20");
  const args = calls.find((call) => call.fn === "loadMessagePage")?.args as [number, Record<string, unknown>, Record<string, unknown>];
  assert.equal(args[0], 5);
  assert.deepEqual(args[1], { kind: "admin", id: 2 });
  assert.equal(args[2].beforeId, 40);
  assert.equal(args[2].afterId, undefined);
  assert.equal(args[2].limit, 20);

  calls.length = 0;
  // Nilai sampah tidak boleh diteruskan sebagai id (mis. injeksi atau NaN).
  await get("?conversation=5&before=1;drop&after=-3&limit=abc");
  const dirty = calls.find((call) => call.fn === "loadMessagePage")?.args as [number, unknown, Record<string, unknown>];
  assert.equal(dirty[2].beforeId, undefined);
  assert.equal(dirty[2].afterId, undefined);
  assert.equal(dirty[2].limit, 40, "batas kembali ke ukuran halaman default");
});

test("payload POST rusak atau aksi tak dikenal ditolak 400", async () => {
  actor = { kind: "customer", id: 1 };
  for (const payload of ["bukan json", "[]", "null", "{}", { action: "drop-table" }]) {
    const response = await post(payload);
    assert.equal(response.status, 400, `payload ${JSON.stringify(payload)} harus 400`);
  }
  assert.equal(calls.filter((call) => call.fn === "sendChatMessage").length, 0);
});

test("id percakapan dari klien tidak bisa berupa negatif atau terlalu besar", async () => {
  actor = { kind: "customer", id: 1 };
  const response = await post({ action: "send", conversationId: -5, body: "halo" });
  assert.equal(response.status, 200, "validasi id tetap ditangani lapisan kirim");
  const args = calls.find((call) => call.fn === "sendChatMessage")?.args[0] as { conversationId: number };
  assert.equal(args.conversationId, 0);
});
