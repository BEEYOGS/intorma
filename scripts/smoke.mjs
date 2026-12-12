/**
 * Smoke test non-destruktif terhadap instance yang sedang berjalan.
 *
 *   BASE_URL=https://... node scripts/smoke.mjs
 *
 * Beberapa endpoint bergantung pada database (rate limiter gagal-tertutup
 * mengembalikan 503 tanpa DB). Supaya gerbang ini jujur, status database
 * dideteksi lewat /api/health lebih dulu:
 *
 *  - DB hidup  → semua cek wajib sesuai harapan.
 *  - DB mati   → cek bertanda `needsDb` dilaporkan SKIP (bukan PASS palsu,
 *                bukan FAIL palsu), dan hasil akhirnya "tidak lengkap" dengan
 *                exit code 2 agar CI bisa membedakannya dari kegagalan nyata.
 */

const base = (process.env.BASE_URL || "https://in-torma.vercel.app").replace(/\/$/, "");

const checks = [
  // Health melaporkan 503 saat DB mati; itu diagnosis, bukan regresi. Cek ini
  // tetap wajib di environment ber-DB.
  { name: "health", path: "/api/health", expect: 200, needsDb: true },
  { name: "robots", path: "/robots.txt", expect: 200 },
  { name: "sitemap", path: "/sitemap.xml", expect: 200 },
  { name: "home", path: "/", expect: 200 },
  { name: "upload legacy", path: "/api/upload?code=INT-TEST", method: "POST", expect: 410 },
  { name: "webhook GET", path: "/api/wa/webhook", expect: 403 },
  { name: "cron reminders", path: "/api/cron/reminders", expect: [401, 503] },
  // Cek di bawah memerlukan database untuk membedakan 401/400 dari 503.
  { name: "invalid code", path: "/api/lacak/INVALID/status", expect: 400, needsDb: true },
  { name: "wa secret path", path: "/api/wa/webhook/invalidsecret", method: "POST", expect: 401, needsDb: true },
  { name: "wa outbox private", path: "/api/wa/outbox", expect: 401, needsDb: true },
  { name: "db migrate private", path: "/api/db/migrate", method: "POST", expect: 401, needsDb: true },
  { name: "upload token retired", path: "/api/upload/token", expect: 410 },
  { name: "dev console private", path: "/admin/dev", expect: [307, 401], redirect: "manual" },
  { name: "dev gateway GET private", path: "/api/admin/opencode", expect: 401 },
  { name: "dev gateway POST private", path: "/api/admin/opencode", method: "POST", expect: 401 },
];

/** Deteksi status DB tanpa menggagalkan suite bila /api/health tidak tersedia. */
async function databaseUp() {
  try {
    const response = await fetch(`${base}/api/health`, { cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    return { known: true, up: body?.db === "up" };
  } catch {
    return { known: false, up: false };
  }
}

const db = await databaseUp();
if (db.known) {
  console.log(`Database: ${db.up ? "up" : "DOWN — cek bergantung DB akan dilewati"}\n`);
} else {
  console.log("Database: status tidak diketahui (/api/health tidak terjangkau)\n");
}

let failed = 0;
let skipped = 0;
for (const check of checks) {
  if (check.needsDb && db.known && !db.up) {
    skipped += 1;
    console.log(
      `SKIP ${check.name}: butuh database (health melaporkan DB down; rate limiter gagal-tertutup → 503)`,
    );
    continue;
  }
  try {
    const response = await fetch(base + check.path, {
      method: check.method || "GET",
      cache: "no-store",
      ...(check.redirect ? { redirect: check.redirect } : {}),
    });
    const expected = Array.isArray(check.expect) ? check.expect : [check.expect];
    const ok = expected.includes(response.status);
    if (!ok) failed += 1;
    console.log(
      `${ok ? "PASS" : "FAIL"} ${check.name}: ${response.status} (expected ${expected.join("/")})`,
    );
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${check.name}: ${String(error).slice(0, 80)}`);
  }
}

console.log("");
if (failed > 0) {
  console.error(`Smoke test gagal: ${failed} check.`);
  process.exit(1);
}
if (skipped > 0) {
  // Exit 2 = tidak ada kegagalan, tetapi cakupan tidak lengkap. CI bisa
  // memperlakukannya berbeda dari kegagalan nyata (exit 1).
  console.warn(`Smoke test tidak lengkap: ${skipped} check dilewati karena database tidak tersedia.`);
  process.exit(2);
}
console.log("Smoke test OK.");
