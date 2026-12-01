import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ADMIN_GROUPS, adminTabs, groupedAdminTabs, primaryAdminTabKeys } from "../src/lib/admin-tabs";

function source(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const shell = source("src/components/AdminShell.tsx");
const bottomNav = source("src/components/AdminBottomNav.tsx");
const groupsUI = source("src/components/AdminNavGroups.tsx");
const adminMenu = source("src/components/AdminMenu.tsx");
const topBar = source("src/components/TopBar.tsx");
const siteMenu = source("src/components/MobileNav.tsx");
const devPage = source("src/app/admin/dev/page.tsx");
const devConsole = source("src/components/DevConsole.tsx");

test("all twelve admin destinations are grouped without losing any route", () => {
  const grouped = groupedAdminTabs(adminTabs);
  const keys = grouped.flatMap((group) => group.tabs.map((tab) => tab.key));
  assert.equal(grouped.length, ADMIN_GROUPS.length);
  assert.equal(keys.length, adminTabs.length);
  assert.equal(new Set(keys).size, adminTabs.length);
  assert.equal(primaryAdminTabKeys.length, 4);
  assert.ok(grouped.some((group) => group.tabs.some((tab) => tab.key === "dev")));
});

test("admin navigation uses one grouped menu on every device", () => {
  assert.doesNotMatch(shell, /overflow-x-auto/);
  assert.match(shell, /primaryAdminTabKeys/);
  assert.match(shell, /<AdminMenu tabs=\{tabs\} active=\{active\} \/>/);
  assert.match(adminMenu, /<AdminNavGroups/);
  assert.match(adminMenu, /aria-controls=\{PANEL_ID\}/);
  assert.match(bottomNav, /<AdminNavGroups/);
  assert.match(bottomNav, />Menu</);
  assert.match(bottomNav, /grid-cols-5/);
  assert.match(groupsUI, /groupedAdminTabs\(tabs\)/);
  assert.match(groupsUI, /aria-labelledby=/);
});

test("storefront keeps four primary links and one secondary menu", () => {
  assert.match(topBar, /hidden items-center gap-1 md:flex/);
  assert.match(topBar, /<MobileNav loggedIn=\{Boolean\(customer\)\} isAdmin=\{isAdmin\} \/>/);
  assert.doesNotMatch(topBar, /InstallNavButton|WhatsAppLink|logoutCustomer/);
  assert.doesNotMatch(siteMenu, /sm:hidden/);
  assert.match(siteMenu, /Hitung cetak/);
  assert.match(siteMenu, /isAdmin = false/);
  for (const label of ["Jelajahi", "Akun", "Bantuan", "Admin"]) {
    assert.match(siteMenu, new RegExp(label));
  }
});

test("owner console nav entry uses the supplied logo instead of an icon and text", () => {
  const logo = source("src/components/DevLogo.tsx");
  assert.match(logo, /\/brand\/intorma-dev-white\.svg/);
  assert.match(logo, /\/brand\/intorma-dev-black\.svg/);
  assert.match(logo, /alt="intorma\.dev"/);
  assert.match(groupsUI, /tab\.key === "dev"/);
  assert.match(groupsUI, /<DevLogo \/>/);
  assert.match(bottomNav, /<DevLogo className="block max-w-full" \/>/);
  assert.doesNotMatch(groupsUI, /sr-only.*tab\.label/);
});

test("intorma.dev shows a server-computed connection map without new DB work", () => {
  assert.match(devConsole, /id="koneksi"/);
  assert.match(devPage, /driveEnabled\(\)/);
  assert.match(devPage, /waConfigured\(\)/);
  assert.match(devPage, /readOpencodeConfig\(\)\.configured/);
  assert.match(devPage, /BEEYOGS\/intorma/);
  assert.match(devPage, /\{configuredCount\}\/\{contexts\.length\} (dikonfigurasi|terkonfigurasi)/);
  assert.doesNotMatch(devPage, /\bsql\b|db\.query|executeQuery/);
  assert.match(devConsole, /fetch\("\/api\/dev-agent\/actions\/quick-check"/);
  assert.match(devConsole, /Cek semua koneksi/);
  assert.match(devConsole, /"Terkonfigurasi"/);
  assert.match(devConsole, /Settings2 aria-hidden/);
  assert.match(devConsole, /aria-label=\{configuredUntested \? label : undefined\}/);
  assert.match(devConsole, /"Online"/);
  assert.match(devConsole, /const connectionSummary = healthCheckedAt/);
  assert.match(devConsole, /label="Model siap" value=\{availableCount\}/);
  assert.doesNotMatch(devConsole, /connectedContexts|terhubung\} : "Perlu diatur"/);
  assert.match(devConsole, /href="#koneksi"/);
  assert.doesNotMatch(devConsole, /process\.env/);
  assert.doesNotMatch(devConsole, /hidden border-t border-line pt-3 lg:block/);
});
