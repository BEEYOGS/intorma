import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/** Kontrak pusat notifikasi: penerima selalu dari sesi, href selalu internal. */

test("aksi notifikasi admin mengambil penerima dari sesi, bukan dari klien", () => {
  const source = read("src/app/notification-actions.ts");
  assert.match(source, /^"use server";/);
  assert.match(source, /const admin = await currentAdmin\(\)/);
  assert.match(source, /saveNotificationPreferences\("admin", Number\(admin\.id\)/);
  assert.match(source, /markNotificationsRead\("admin", Number\(admin\.id\)/);
  // Tidak boleh ada jalur di mana id penerima datang dari argumen fungsi.
  assert.doesNotMatch(source, /recipientId\s*=\s*(input|prefs|ids|args)/);
  assert.doesNotMatch(source, /formData\.get\(/);
});

test("pusat notifikasi menahan akses dan tidak diindeks mesin pencari", () => {
  for (const page of ["src/app/admin/notifikasi/page.tsx", "src/app/admin/notifikasi/wa/page.tsx"]) {
    const source = read(page);
    assert.match(source, /requireAdminPermission\(TAB_PERMISSIONS\.notifications\)/, `${page} memakai izin salah`);
    assert.match(source, /redirect\("\/admin\/login"\)/, `${page} tidak mengalihkan`);
    assert.match(source, /robots: \{ index: false/, `${page} harus noindex`);
  }
});

test("antrean WhatsApp tetap tersedia di rute sendiri", () => {
  const hub = read("src/app/admin/notifikasi/page.tsx");
  const wa = read("src/app/admin/notifikasi/wa/page.tsx");
  assert.match(hub, /href="\/admin\/notifikasi\/wa"/);
  assert.match(wa, /href="\/admin\/notifikasi"/);
  assert.match(wa, /summarizeOutbox/);
});

test("daftar notifikasi tidak memasang HTML mentah", () => {
  const source = read("src/components/UnreadNotificationList.tsx");
  assert.doesNotMatch(source, /dangerouslySetInnerHTML/);
  assert.match(source, /href=\{item\.href\}/);
});

test("animasi chat menghormati prefers-reduced-motion", () => {
  const thread = read("src/components/ChatThread.tsx");
  assert.match(thread, /prefers-reduced-motion: reduce/);
  assert.match(thread, /smooth && !reduce \? "smooth" : "auto"/);
});

test("utas memuat riwayat di server dan tidak memotong tinggi topbar yang tidak ada", () => {
  const customer = read("src/app/akun/pesan/[id]/page.tsx");
  // Riwayat selalu diambil di server dengan keanggotaan pelaku (bukan id URL).
  assert.match(customer, /loadMessagePage\(conversationId, actor/);
  assert.match(customer, /initialMessages=\{page\.messages\}/);
  // Paginasi riwayat lama diteruskan ke klien, bukan dipotong diam-diam.
  assert.match(customer, /initialHasMore=\{page\.hasMore\}/);
  assert.match(customer, /initialCursor=\{page\.nextCursor\}/);
  assert.match(customer, /hasTopBar=\{false\}/);
});
