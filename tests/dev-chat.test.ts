import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const page = source("src/app/admin/dev/page.tsx");
const consoleUI = source("src/components/DevConsole.tsx");
const route = source("src/app/api/admin/opencode/route.ts");
const quickCheckRoute = source("src/app/api/dev-agent/actions/quick-check/route.ts");

test("intorma.dev is a guarded real gateway, not a mock chat", () => {
  assert.match(page, /requireAdminPermission\("dev\.console"\)/);
  assert.match(route, /requireAdminPermission\("dev\.console"\)/);
  assert.match(route, /view === "status" \? "admin_opencode_status" : `admin_opencode_\$\{view\}`/);
  assert.match(route, /view === "status" \? 20 : 30/);
  assert.match(route, /view === "sessions"/);
  assert.match(route, /view === "messages"/);
  assert.match(route, /sessionSummaries\(upstream\.data\)/);
  assert.match(route, /chatMessages\(upstream\.data\)/);
  assert.match(route, /sessionTitle\(prompt\)/);
  assert.doesNotMatch(route, /mock|dummy|fake/i);
});

test("the chat UI loads sessions, history, and one shared composer", () => {
  assert.match(consoleUI, /view=sessions/);
  assert.match(consoleUI, /view=messages&sessionID=/);
  assert.match(consoleUI, /role: "assistant"/);
  assert.match(consoleUI, /messageID/);
  assert.match(consoleUI, /Baru/);
  assert.match(consoleUI, /Enter untuk kirim, Shift\+Enter untuk baris baru/);
  assert.match(consoleUI, /Jangan kirim password, token, atau connection string/);
  assert.doesNotMatch(consoleUI, /mock|dummy|contoh respons/i);
});

test("the supplied logo is the only intorma.dev reading", () => {
  assert.match(page, /<h1[\s\S]*?<picture\b/);
  assert.match(page, /alt="intorma\.dev"/);
  assert.doesNotMatch(page, />intorma\.dev</);
});

test("quick connection checks stay owner-only, rate-limited, and private", () => {
  assert.match(quickCheckRoute, /requireAdminPermission\("dev\.console"\)/);
  assert.match(quickCheckRoute, /guardRate\("dev_agent_quick_check", 8, 60_000\)/);
  assert.match(quickCheckRoute, /"Cache-Control": "private, no-store"/);
  assert.match(quickCheckRoute, /waDiagnostics\(\)/);
  assert.match(consoleUI, /function parseHealth\(value: unknown\): HealthMap/);
  assert.match(consoleUI, /Hasil pemeriksaan koneksi tidak lengkap/);
  assert.doesNotMatch(consoleUI, /process\.env/);
});
