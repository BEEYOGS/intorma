import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/**
 * Kontrak halaman chat. Kalau salah satu jaminan ini hilang, keanggotaan
 * percakapan atau identitas pemakai bisa bocor lewat URL atau form.
 */

const PERSONAL_PAGES = [
  "src/app/akun/pesan/page.tsx",
  "src/app/akun/pesan/[id]/page.tsx",
  "src/app/akun/notifikasi/page.tsx",
  "src/app/admin/pesan/page.tsx",
  "src/app/admin/pesan/[id]/page.tsx",
];

test("setiap halaman chat menahan akses tanpa sesi", () => {
  for (const page of PERSONAL_PAGES) {
    assert.ok(existsSync(new URL(`../${page}`, import.meta.url)), `halaman hilang: ${page}`);
    const source = read(page);
    assert.match(source, /redirect\("\/(masuk|admin\/login)"\)/, `${page} tidak mengalihkan pengguna tanpa sesi`);
    assert.match(source, /export const dynamic = "force-dynamic"/, `${page} harus dinamis`);
    assert.match(source, /robots: \{ index: false/, `${page} harus noindex`);
  }
});

test("id percakapan dari URL selalu diverifikasi keanggotaannya", () => {
  for (const page of ["src/app/akun/pesan/[id]/page.tsx", "src/app/admin/pesan/[id]/page.tsx"]) {
    const source = read(page);
    assert.match(source, /isMember\(conversationId,/, `${page} tidak memeriksa keanggotaan`);
    assert.match(source, /Number\.isInteger\(conversationId\)/, `${page} tidak memvalidasi id`);
  }
});

test("server action chat tidak menerima identitas dari klien", () => {
  const source = read("src/app/chat-actions.ts");
  assert.match(source, /^"use server";/);
  // Satu-satunya id dari klien adalah id pelanggan untuk admin yang sudah lolos izin.
  const fromForm = source.match(/formData\.get\("(\w+)"\)/g) ?? [];
  assert.deepEqual(fromForm, ['formData.get("customerId")', 'formData.get("conversationId")', 'formData.get("body")']);
  assert.match(source, /requireAdminPermission\(/);
  assert.match(source, /await getCustomer\(\)/);
});

test("tab admin pesan memakai izin yang sama dengan penjaga halamannya", () => {
  const tabs = read("src/lib/admin-tabs.ts");
  assert.match(tabs, /messages: "orders\.update"/);
  for (const page of ["src/app/admin/pesan/page.tsx", "src/app/admin/pesan/[id]/page.tsx"]) {
    assert.match(read(page), /requireAdminPermission\(TAB_PERMISSIONS\.messages\)/, `${page} memakai izin berbeda`);
  }
});

test("pesan yang ditampilkan selalu di-escape dan tautannya aman", () => {
  const thread = read("src/components/ChatThread.tsx");
  // React meng-escape teks; yang dilarang adalah memasang HTML mentah.
  assert.doesNotMatch(thread, /dangerouslySetInnerHTML/);
  assert.match(thread, /rel="noopener noreferrer nofollow"/);
  assert.match(thread, /linkifyMessage\(message\.body\)/);
  assert.match(thread, /maxLength=\{MESSAGE_MAX_LENGTH\}/);
});

test("polling chat berhenti saat tab tidak terlihat", () => {
  const thread = read("src/components/ChatThread.tsx");
  assert.match(thread, /document\.visibilityState !== "visible"/);
  assert.match(thread, /POLL_IDLE_MS/);
});
