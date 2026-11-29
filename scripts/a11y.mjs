import axe from "axe-core";
import { JSDOM } from "jsdom";

/**
 * Audit aksesibilitas ringan terhadap HTML yang sudah dirender server.
 * Jalankan terhadap server lokal/staging yang datanya tersedia:
 *   BASE_URL=http://127.0.0.1:3000 npm run test:a11y
 * Tidak pernah menulis ke database dan tidak mengirim WhatsApp.
 */
const base = (process.env.BASE_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const paths = ["/", "/katalog", "/order", "/faq", "/masuk", "/lupa-password", "/kalkulator", "/contact"];

let failed = false;
for (const path of paths) {
  const response = await fetch(`${base}${path}`, { cache: "no-store" });
  const html = await response.text();
  if (!response.ok) {
    console.error(`FAIL ${path}: HTTP ${response.status}`);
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
console.log(`Accessibility check lulus untuk ${paths.length} halaman.`);
