import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { allowedStatuses, canTransition, STATUSES } from "../src/lib/status";
import { SITE_URL, trustedUploadOrigin } from "../src/lib/site";

function source(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const actions = source("src/app/actions.ts");
const reviews = source("src/app/api/reviews/route.ts");
const outbox = source("src/app/api/wa/outbox/route.ts");
const initUpload = source("src/app/api/drive/init-upload/route.ts");
const finalizeUpload = source("src/app/api/drive/finalize-upload/route.ts");
const wa = source("src/lib/wa.ts");

test("order status transitions are defined in one place", () => {
  assert.equal(canTransition("menunggu", "dikerjakan"), true);
  assert.equal(canTransition("menunggu", "selesai"), false);
  assert.equal(canTransition("batal", "selesai"), false);
  assert.equal(canTransition("selesai", "batal"), false);
  assert.equal(canTransition("dikerjakan", "revisi"), true);
  assert.equal(canTransition("revisi", "dikerjakan"), true);
  assert.equal(canTransition("dikerjakan", "dikerjakan"), true);
  assert.equal(canTransition("batal", "tidak-ada"), false);
  assert.deepEqual(allowedStatuses("menunggu"), ["menunggu", "dikerjakan", "batal"]);
  assert.deepEqual(allowedStatuses("batal"), ["batal", "menunggu"]);
  assert.deepEqual(allowedStatuses("basi"), STATUSES);
});

test("every order mutation validates the transition on the server", () => {
  const uses = actions.match(/canTransition\(/g) ?? [];
  // updateOrder + quickUpdateOrder + bulkUpdateOrders
  assert.ok(uses.length >= 3, `expected server-side checks, got ${uses.length}`);
  assert.match(actions, /Transisi \$\{prev\.status\} → \$\{status\} tidak diizinkan/);
  assert.match(actions, /hasStatus && !canTransition\(from, status\)/);
  assert.match(actions, /if \(hasStatus && before\.get\(code\) !== status\)/);
  assert.match(source("src/components/ProductionBoard.tsx"), /canTransition\(from, next\)/);
  assert.match(source("src/components/OrderEditor.tsx"), /allowedStatuses\(order\.status\)/);
});

test("admin pages use permission guards, not login-only guards", () => {
  const pages = [
    "src/app/admin/page.tsx",
    "src/app/admin/akun/page.tsx",
    "src/app/admin/analitik/page.tsx",
    "src/app/admin/audit/page.tsx",
    "src/app/admin/layanan/page.tsx",
    "src/app/admin/notifikasi/page.tsx",
    "src/app/admin/pelanggan/page.tsx",
    "src/app/admin/pengaturan/page.tsx",
    "src/app/admin/promo/page.tsx",
    "src/app/admin/ulasan/page.tsx",
  ];
  for (const page of pages) {
    const text = source(page);
    assert.doesNotMatch(text, /isAdmin\(\)/, `${page} must not be login-only`);
    assert.match(text, /requireAdminPermission\(TAB_PERMISSIONS\./, page);
  }
  assert.match(source("src/lib/admin-tabs.ts"), /export const TAB_PERMISSIONS/);
});

test("reviews require a completed, owned order and serialize duplicates", () => {
  assert.match(reviews, /if \(!code\)[\s\S]*?Ulasan hanya bisa dikirim/);
  assert.match(reviews, /order\.status !== "selesai"/);
  assert.match(reviews, /hasOrderAccess\(order, cleanAccessToken\(data\.accessToken\)\)/);
  assert.doesNotMatch(reviews, /nameInput/);
  assert.match(reviews, /pg_advisory_xact_lock\(hashtext\(\$1\)\)/);
  assert.match(reviews, /where not exists \(select 1 from reviews where order_id = \$1\)/);
  assert.match(reviews, /const name = \(order\.name \|\| customer\?\.name/);
});

test("upload size and origin are enforced on the server", () => {
  const rules = source("src/lib/upload-rules.ts");
  assert.match(rules, /APP_UPLOAD_MAX_BYTES = 200 \* 1024 \* 1024/);
  assert.match(initUpload, /fileSize > APP_UPLOAD_MAX_BYTES/);
  assert.match(finalizeUpload, /actualSize > APP_UPLOAD_MAX_BYTES/);
  assert.match(initUpload, /trustedUploadOrigin\(req\.headers\.get\("origin"\)\)/);
  assert.equal(trustedUploadOrigin("https://evil.example"), new URL(SITE_URL).origin);
  assert.equal(
    trustedUploadOrigin("https://intorma-psi.vercel.app"),
    "https://intorma-psi.vercel.app",
  );
});

test("WhatsApp outbox claims work atomically and reports only claimable rows", () => {
  assert.match(outbox, /for update skip locked/);
  assert.match(outbox, /status = 'sending', attempts = w\.attempts \+ 1/);
  assert.match(outbox, /status in \('pending', 'sending'\)/);
  assert.match(outbox, /update wa_outbox[\s\S]*?status = 'pending', next_attempt_at = now\(\)/);
  assert.match(wa, /if \(!claimed\) return true;/);
  assert.match(wa, /finishOutbox\(key, true\)/);
  assert.match(actions, /`order-created:\$\{order\.code\}:customer`/);
  assert.match(actions, /`order-status:\$\{statusEventId\}`/);
});

test("promo claim and order insert share one atomic statement", () => {
  assert.match(actions, /with claimed as \([\s\S]*?update promo_codes[\s\S]*?inserted as \([\s\S]*?insert into orders/);
  assert.match(actions, /from priced[\s\S]*?on conflict \(code\) do nothing/);
  assert.match(actions, /left join inserted i on true/);
  assert.match(actions, /if \(promoCodeForClaim && !row\?\.promo_code\)/);
  assert.doesNotMatch(actions, /promoClaimed/);
  assert.doesNotMatch(actions, /calculatePromoDiscount/);
});

test("private pages are noindex and tracking has a canonical URL", () => {
  for (const page of ["src/app/masuk/page.tsx", "src/app/portal/page.tsx", "src/app/portal/files/page.tsx"]) {
    assert.match(source(page), /robots: \{ index: false, follow: false \}/, page);
  }
  assert.match(source("src/app/lacak/page.tsx"), /canonical: "\/lacak"/);
  assert.match(actions, /actionRate\("start_payment", 20\)/);
});

test("reorder reminders can be disabled from the settings page", () => {
  const settings = source("src/app/admin/pengaturan/page.tsx");
  const cron = source("src/app/api/cron/reminders/route.ts");
  assert.match(settings, /reorder_enabled/);
  assert.match(settings, /name="reorderForm" value="1"/);
  assert.match(settings, /name="reorder"/);
  assert.match(actions, /f\.get\("reorderForm"\) === "1"/);
  assert.match(actions, /values \('reorder_enabled'/);
  assert.match(actions, /reorder \}, guard\.actor\.username/);
  assert.match(cron, /key = 'reorder_enabled'/);
  assert.match(cron, /reorderEnabled/);
});
