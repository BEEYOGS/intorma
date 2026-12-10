import axe from "axe-core";
import { JSDOM } from "jsdom";

/**
 * Audit aksesibilitas ringan terhadap HTML yang sudah dirender server.
 * Jalankan terhadap server lokal/staging yang datanya tersedia:
 *   BASE_URL=http://127.0.0.1:3000 npm run test:a11y
 * Tidak pernah menulis ke database dan tidak mengirim WhatsApp.
 */
const base = (process.env.BASE_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const publicPaths = ["/", "/katalog", "/order", "/faq", "/masuk", "/lupa-password", "/kalkulator", "/contact"];
const adminPaths = [
  "/admin",
  "/admin?view=board",
  "/admin/analitik",
  "/admin/notifikasi",
  "/admin/notifikasi/wa",
  "/admin/pesan",
  "/admin/audit",
  "/admin/pembayaran",
  "/admin/dev",
];
const customerPaths = ["/portal", "/portal/files", "/akun/pesan", "/akun/notifikasi", "/lacak/INT-290526001"];
const adminCookie = process.env.A11Y_ADMIN_COOKIE || "";
const customerCookie = process.env.A11Y_CUSTOMER_COOKIE || "";
// Cookie hanya dikirim ke halaman yang memang terautentikasi. Memakainya pada
// /masuk akan memicu redirect ke /portal dan menggagalkan audit publik.
const targets = [
  ...publicPaths.map((path) => ({ path })),
  ...(adminCookie
    ? adminPaths.map((path) => ({ path, cookie: `int_admin=${adminCookie}` }))
    : []),
  ...(customerCookie
    ? customerPaths.map((path) => ({ path, cookie: `int_customer=${customerCookie}` }))
    : []),
];

let failed = false;
for (const { path, cookie } of targets) {
  const response = await fetch(`${base}${path}`, {
    cache: "no-store",
    headers: cookie ? { cookie } : {},
  });
  const html = await response.text();
  const wanted = new URL(`${base}${path}`);
  const finalUrl = new URL(response.url);
  const redirected =
    finalUrl.pathname !== wanted.pathname || (wanted.search && finalUrl.search !== wanted.search);
  if (!response.ok || (cookie && redirected)) {
    console.error(`FAIL ${path}: HTTP ${response.status} (final ${finalUrl.pathname}${finalUrl.search})`);
    failed = true;
    continue;
  }

  const dom = new JSDOM(html, { url: `${base}${path}`, runScripts: "outside-only" });
  dom.window.eval(axe.source);
  const results = await dom.window.axe.run(dom.window.document, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    // jsdom tidak punya layout/computed color, jadi kontras diuji manual.
    rules: { "color-contrast": { enabled: false } },
  });
  const blocking = results.violations.filter((item) => ["critical", "serious"].includes(item.impact));
  if (blocking.length) {
    failed = true;
    console.error(`FAIL ${path}: ${blocking.length} pelanggaran serius/kritis`);
    for (const item of blocking) {
      console.error(`  ${item.id} (${item.impact}): ${item.help}`);
      for (const node of item.nodes.slice(0, 3)) console.error(`    ${node.target.join(" ")}`);
    }
  } else {
    console.log(`PASS ${path}: ${results.violations.length} pelanggaran minor`);
  }
  dom.window.close();
}

if (failed) {
  console.error("Accessibility check gagal.");
  process.exit(1);
}
console.log(`Accessibility check lulus untuk ${targets.length} halaman.`);
