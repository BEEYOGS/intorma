import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const page = source("src/app/admin/dev/page.tsx");
const consoleUI = source("src/components/DevConsole.tsx");
const route = source("src/app/api/admin/opencode/route.ts");
const gateway = source("src/lib/opencode-gateway.ts");
const globalStyles = source("src/app/globals.css");

test("dev gateway exposes allowlisted read views and keeps POST dispatch", () => {
  assert.match(route, /requireAdminPermission\("dev\.console"\)/);
  assert.match(route, /"agents"/);
  assert.match(route, /"providers"/);
  assert.match(route, /"plugins"/);
  assert.match(route, /"location"/);
  assert.match(route, /"stats"/);
  assert.match(route, /"server"/);
  assert.match(route, /\/api\/agent/);
  assert.match(route, /\/api\/provider/);
  assert.match(route, /\/api\/plugin/);
  assert.match(route, /\/api\/location/);
  assert.match(route, /\/api\/experimental\/session\/stats/);
  assert.match(route, /export async function POST/);
  assert.match(route, /validateDispatchInput\(body\)/);
  assert.match(route, /chatMessages\(upstream\.data\)/);
  assert.match(route, /sessionSummaries\(upstream\.data\)/);
  assert.doesNotMatch(route, /res\.text\(\)|upstream\.body|raw body/i);
});

test("dev gateway normalizes read data and avoids raw upstream forwarding or DB chat writes", () => {
  assert.match(route, /agentSummaries\(upstream\.data\)/);
  assert.match(route, /providerSummaries\(upstream\.data\)/);
  assert.match(route, /pluginSummaries\(upstream\.data\)/);
  assert.match(route, /locationSummary\(upstream\.data\)/);
  assert.match(route, /statsSummary\(upstream\.data\)/);
  assert.match(route, /serverSummary\(upstream\.data\)/);
  assert.match(gateway, /export function agentSummaries/);
  assert.match(gateway, /export function providerSummaries/);
  assert.match(gateway, /export function pluginSummaries/);
  assert.match(gateway, /export function locationSummary/);
  assert.match(gateway, /export function statsSummary/);
  assert.match(gateway, /export function serverSummary/);
  assert.match(gateway, /tidak ada path workspace absolut|path lokal, config, dan error mentah dibuang|key, base URL, dan opsi rahasia dibuang/);
  assert.doesNotMatch(route, /prisma|INSERT INTO|UPDATE .*SET|createMany|upsert\(|db\./i);
  assert.doesNotMatch(route, /prompt:\s*prompt|text:\s*prompt|reply:\s*snapshot\.text/i);
  // Audit metadata only, no chat content persisted.
  assert.match(route, /promptChars:\s*auditPromptChars/);
  assert.doesNotMatch(route, /promptChars:\s*prompt\.length,\s*prompt/);
});

test("dev console has accessible tabs, wordmark, official logo asset, and no mock data", () => {
  assert.match(page, /requireAdminPermission\("dev\.console"\)/);
  assert.match(page, /<DevConsole cards=\{contexts\} \/>/);
  assert.doesNotMatch(consoleUI, /function DevLogo\(\)/);
  assert.doesNotMatch(consoleUI, /intorma\.dev/);
  assert.match(page, /alt="intorma\.dev"/);
  assert.match(page, /\/brand\/agent-logo\.png/);
  assert.match(consoleUI, /\/brand\/opencode\.svg/);
  assert.match(consoleUI, /Official OpenCode logo asset fetched from https:\/\/opencode\.ai\/brand\/files\/opencode-logo-dark\.svg/);
  assert.match(consoleUI, /role="tablist"/);
  assert.match(consoleUI, /role="tab"/);
  assert.match(consoleUI, /role="tabpanel"/);
  assert.match(consoleUI, /aria-controls=/);
  assert.match(consoleUI, /aria-labelledby=/);
  assert.match(consoleUI, /ArrowRight|ArrowLeft|Home|End/);
  assert.match(consoleUI, /Ringkasan/);
  assert.match(consoleUI, /Sesi/);
  assert.match(consoleUI, /Agen\/Model/);
  assert.match(consoleUI, /Percakapan/);
  assert.match(consoleUI, /Setup dibutuhkan|Gateway belum siap/);
  assert.match(consoleUI, /min-h-12/);
  assert.match(consoleUI, /text-base/); // 16px input
  assert.match(consoleUI, /safe-area-inset-bottom/);
  assert.doesNotMatch(consoleUI, /mock|dummy|fake|contoh data|lorem ipsum/i);
});

test("dev workspace opens on conversation and hides scrollbar visuals only within the console", () => {
  assert.match(consoleUI, /useState<TabID>\("percakapan"\)/);
  assert.match(consoleUI, /className="dev-console /);
  assert.match(consoleUI, /md:grid-cols-\[13rem_minmax\(0,1fr\)\]/);
  assert.match(consoleUI, /placeholder="Cari sesi"/);
  assert.match(consoleUI, /aria-label=\{copied \? "Kode tersalin" : "Salin kode"\}/);
  assert.match(consoleUI, /\/brand\/agent-bot\.png/);
  assert.match(consoleUI, /aspectRatio: "1811 \/ 1182"/);
  assert.match(consoleUI, /backgroundColor: "var\(--accent\)"/);
  assert.match(consoleUI, /maskSize: "contain"/);
  assert.doesNotMatch(consoleUI, /drop-shadow-\[0_0_24px|bg-accent\/\[0\.08\] blur-2xl/);
  assert.match(consoleUI, /Hey, Can I Help You Today\?/);
  assert.match(consoleUI, /overflow-y-auto/);
  assert.match(consoleUI, /aria-label="Riwayat percakapan"/);
  assert.match(globalStyles, /\.dev-console,\s*\.dev-console \*/);
  assert.match(globalStyles, /html:has\(\.dev-console\)/);
  assert.match(globalStyles, /\.dev-console::\-webkit-scrollbar,\s*\.dev-console \*::\-webkit-scrollbar\s*\{\s*display:\s*none;/);
});

test("integration map uses local brand logos with accessible names", () => {
  const logos = [
    ["GitHub", "public/brand/integrations/github.svg"],
    ["Vercel", "public/brand/integrations/vercel.svg"],
    ["Neon", "public/brand/integrations/neon.svg"],
    ["Google Drive", "public/brand/integrations/google-drive.svg"],
    ["WhatsApp", "public/brand/integrations/whatsapp.svg"],
  ] as const;
  assert.match(consoleUI, /const INTEGRATION_LOGOS: Record<DevContextCard\["key"\], string>/);
  assert.match(consoleUI, /alt=\{context\.title\}/);
  assert.match(consoleUI, /opencode: "\/brand\/opencode\.svg"/);
  assert.doesNotMatch(consoleUI, /<span className="text-sm font-semibold text-\[var\(--text\)\]">\{context\.title\}<\/span>/);
  for (const [name, path] of logos) {
    assert.match(source(path), new RegExp(`<title>${name}<\\/title>`));
  }
});

test("dev console keeps real session/message behavior and owner-only boundaries", () => {
  assert.match(consoleUI, /view=status/);
  assert.match(consoleUI, /view=sessions/);
  assert.match(consoleUI, /view=messages&sessionID=/);
  assert.match(consoleUI, /method: "POST"/);
  assert.match(consoleUI, /messageID/);
  assert.match(consoleUI, /sessionID/);
  assert.match(route, /status:\s*503/);
  assert.match(route, /NOT_CONFIGURED/);
  assert.doesNotMatch(consoleUI, /DATABASE_URL|OPENCODE_GATEWAY_PASSWORD|OPENCODE_SERVER_PASSWORD|OPENCODE_PAIRING_TOKEN|Authorization:\s*Bearer/);
});

test("dev console command palette is keyboard-accessible and never sends prompts implicitly", () => {
  assert.match(consoleUI, /aria-keyshortcuts="Control\+K Meta\+K"/);
  assert.match(consoleUI, /\(event\.metaKey \|\| event\.ctrlKey\).*event\.key\.toLowerCase\(\) === "k"/);
  assert.match(consoleUI, /dialog\.showModal\(\)/);
  assert.match(consoleUI, /onCancel=\{\(event\) => \{\s*event\.preventDefault\(\);\s*setCommandOpen\(false\);/);
  assert.match(consoleUI, /command\.title[\s\S]*toLocaleLowerCase\("id-ID"\)[\s\S]*commandQuery\.trim\(\)/);
  assert.match(consoleUI, /Tidak ada perintah yang cocok/);
  assert.match(consoleUI, /usePreset\(command\.action\.prompt\)/);
  assert.match(consoleUI, /Prompt hanya disiapkan; tidak dikirim sebelum Anda menekan Kirim\./);
  assert.match(consoleUI, /Periksa semua koneksi/);
  assert.match(consoleUI, /Buka daftar sesi/);
  assert.match(consoleUI, /Buka agen dan model/);
  assert.doesNotMatch(consoleUI, /command\.action\.prompt[\s\S]{0,160}void send\(\)/);
});
