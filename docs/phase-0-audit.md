# Phase 0 — Audit & Architecture Baseline

Status: **complete** (audit + baseline). Phase 1 hardening modules through the interactive
operations kanban are deployed and verified at `intorma-v39`; scheduled encrypted backups and a
restore drill passed Web CI on both branches. Promo-impact and cohort-retention BI sections are
deployed and verified at `intorma-v40` with green Web CI and smoke 12/12. Guarded migration
rollback records passed Web CI on both branches; the F-04 baseline has 7 applied migrations,
0 drift, and 7 matching down files. The admin WhatsApp outbox dashboard is deployed and verified
at `intorma-v41` with smoke 12/12. Strict CSP remains report-only because Vercel Production strips
the CSP request header needed for framework nonce injection.
Current module: a GSAP-based motion system with SplitText hero reveal, drawn SVG and MotionPath
orbit, pointer parallax, scroll reveals/stagger, server-data counters, ScrollTo anchors, magnetic
pointer feedback, and Flip panel transitions in the guarded console (Phase 2g, cache `intorma-v54`;
typecheck, 170 unit tests, build, and local browser motion/a11y checks green). Previous module:
design-package awareness with server-validated acknowledgment, a guarded OpenCode owner console
with more read-only gateway views, and installer/PWA icons from the supplied logo
(Phase 2e/2f, commit `c34290d`, Web CI 46441299913/46441308788 green on both branches, production
cache `intorma-v53`, canonical `in-torma.vercel.app`, smoke 15/15, a11y 8/8; typecheck, 139 unit tests,
build, and local browser package callout/console tab checks green). Earlier module: a first-visit age confirmation
(40-year threshold) with a monochrome comfort view (Phase 2d, commit `4cc7158`, Web CI
46433147364/46433155782 green, production cache `intorma-v52`, canonical `in-torma.vercel.app`,
smoke 15/15, a11y 8/8). Earlier module: one Drive-folder destination for
uploaded and linked print files, Arial with a single type ladder, and semantic status colors (Phase 2c,
commit `daa12f6`, Web CI 46430838876/46430846589 green on both branches, production cache
`intorma-v51`). Stable order inspection (Phase 2b, commit `034c067`, Web CI
46428137955/46428145400 green on both branches, production cache `intorma-v50`, canonical
`in-torma.vercel.app`, smoke 15/15, a11y 8/8) is deployed and verified.
Phase 2a (`aa62836`) is deployed and verified with
`intorma-v49`, Web CI 46426220456/46426227446 green on both branches, smoke 15/15 and a11y 8/8.
Phase 1z (`500947c`) is deployed and verified with `intorma-v47`, Web CI 46423637751/46423645886
green on both branches, smoke 15/15 and a11y 8/8. Phase 1y (`35bdc6e`) is deployed and verified with
`intorma-v46`, Web CI green on both branches, smoke 15/15. Phase 1x (`a704ae3`) is deployed and verified with
`intorma-v45`, Web CI green on both branches, smoke 15/15. Phase 1w (`373b51c`/`43e8d27`) is deployed and
verified with `intorma-v44`, Web CI green on both branches, smoke 15/15. Phase 1v is deployed and
verified with `intorma-v43`, browser-checked fixed nav/action bar, Web CI green on both branches,
smoke 15/15.
Date: 2026-11-30
Branch: `intorma-new-ui`
Production: `https://in-torma.vercel.app`

This document is the working reference for the full-stack build-out. It records what
exists, what was verified, what is risky, and the order in which the platform will be
changed. It does not authorize destructive database work.

---

## 1. Executive summary

The application is a working production storefront + operations tool, not a prototype.
The core money paths are already server-authoritative: prices are recalculated on the
server, promo quotas are claimed atomically, Midtrans webhooks are signature-checked,
uploads are streamed directly to Google Drive, and order details require an access token,
an owner session, or an admin session.

The most urgent issue found in Phase 0 was **public exposure of customer identity on the
homepage**: the “Pesanan terbaru” table rendered the last six order codes and full customer
names to anonymous visitors. This was confirmed against production HTML. It is fixed in
this phase by replacing the public feed with service/status/date only.

The next structural gaps are not cosmetic:

1. Admin roles existed in the database but were only enforced for account management;
   a server-side permission matrix is now implemented and tested.
2. Customer sessions cannot be revoked and there is no password change/reset flow.
3. Schema changes are ad-hoc (`schema.sql` + one-off scripts); there is no versioned
   migration runner or rollback path.
4. Critical logic now has unit coverage for pricing, codes, deadlines, and permissions;
   payment settlement, promo math, and DB integration tests are still pending.
5. Input fields now have server-side maximum lengths.

No database migration, seed, destructive script, or secret rotation was performed in
Phase 0.

---

## 2. Architecture map

### 2.1 Runtime and rendering

| Layer | Implementation |
| --- | --- |
| Framework | Next.js 15 App Router, React 19, TypeScript |
| Styling | Tailwind 3 + CSS custom properties in `src/app/globals.css` |
| Server logic | Server Components, Server Actions (`src/app/actions.ts`), Route Handlers (`src/app/api/**`) |
| Edge | `src/middleware.ts` for admin cookie signature check and order-code path validation |
| Data access | Raw SQL via `@neondatabase/serverless` (`src/lib/db.ts`), no ORM |
| PDF/QR | `pdfkit` + `qrcode` (nota PDF, QRIS rendering) |
| PWA | `public/sw.js`, `public/manifest.webmanifest`, install prompt component |
| Native | Capacitor Android wrapper; Tauri desktop wrapper; both load production URL |

### 2.2 Pages (27)

Public: `/`, `/katalog`, `/kalkulator`, `/order`, `/lacak`, `/lacak/[kode]`, `/faq`,
`/contact`, `/privacy`, `/terms`, `/download`, `/install`, `/masuk`.
Customer: `/portal`, `/portal/files`, `/nota/[kode]`, `/bayar/[kode]`.
Admin: `/admin`, `/admin/login`, `/admin/analitik`, `/admin/audit`, `/admin/akun`,
`/admin/layanan`, `/admin/pelanggan`, `/admin/pengaturan`, `/admin/promo`, `/admin/ulasan`.
Internal: `/dashboard` (admin-only operational view).

### 2.3 API routes (21)

- Payments: `POST /api/payment/webhook`, `GET /api/payment/status`.
- Orders: `GET /api/lacak/[kode]/status`, `GET /api/nota/[kode]/pdf`.
- Uploads/files: `POST /api/upload` (retired, 410), `GET /api/upload/token` (retired, 410),
  `GET /api/upload/[code]`, `POST /api/drive/init-upload`,
  `POST /api/drive/finalize-upload`, `GET /api/files/zip`.
- Admin: `GET /api/admin/export/orders`, `GET /api/admin/search`.
- Messaging: `POST /api/wa/webhook`, `POST /api/wa/webhook/[secret]`,
  `GET/POST /api/wa/outbox`, `POST /api/wa/test-gateway`.
- Ops: `GET /api/health`, `POST /api/cron/reminders`, `POST /api/db/migrate`.
- Commerce: `POST /api/promo/validate`, `GET/POST /api/reviews`.

### 2.4 Data model (Neon Postgres)

Core: `services`, `service_option_groups`, `service_options`, `orders`, `order_events`,
`order_files`, `payments`, `promo_codes`.
Identity: `customers`, `admin_accounts`, `auth_rate_limits`.
Operations: `app_settings`, `wa_outbox`, `audit_log`, `order_code_counters`, `uploads`,
`reviews`.

Key relationships:

- `orders.service_id → services.id` (nullable; `service_label` preserves history).
- `orders.customer_id → customers.id` (`on delete set null`).
- `order_events.order_id → orders.id` (`on delete cascade`).
- `payments.order_id → orders.id`; one active pending Midtrans payment per order.
- `uploads.order_id → orders.id` (`on delete set null`); Drive ID is unique.
- `order_files.order_id → orders.id`; metadata only, bytes live in Drive.

Order codes use `INT-DDMMYY###` via `order_code_counters`; legacy `INT-XXXXXX` remains
valid in `src/lib/codes.ts` and the Edge middleware.

### 2.5 Authentication and authorization

- **Admin:** DB account (`admin_accounts`) with scrypt hash, role (`owner`/`operator`),
  `active`, `token_version`. HMAC-signed cookie (`int_admin`) contains id, version, expiry,
  nonce. Edge verifies signature/expiry; Node re-checks account + `token_version`.
  Logout increments `token_version`. Env password fallback is disabled by
  `ADMIN_PASSWORD_ENABLED=0`.
- **Customer:** `customers` table with scrypt hash; HMAC cookie (`int_customer`) with
  30-day expiry. No server-side session table or token version.
- **Order access:** random `orders.access_token`; `hasOrderAccess()` accepts a valid token,
  an admin session, or the owning customer session. Order codes alone are not proof of
  ownership.

### 2.6 Payments

- Manual transfer recorded in `payments` (`provider = 'manual'`), synchronized with
  `orders.paid` through `syncManualPayment()`.
- Midtrans Core API QRIS/VA, deterministic `order_id_used`, idempotent charge reuse,
  webhook signature verification, status polling, amount comparison against the payment
  snapshot, and `finalizePaid()` side effects.
- Settlement is idempotent; retries repair missing payment rows and do not double-send
  WhatsApp messages.

### 2.7 Storage and uploads

- Browser creates a Google Drive resumable session through `/api/drive/init-upload`,
  uploads chunks directly to Google, then finalizes through `/api/drive/finalize-upload`.
- `finalize-upload` verifies the file exists in the configured folder before inserting
  metadata into `uploads`.
- `/api/upload/[code]` streams from Drive with Range support and checks order/upload
  ownership.
- Legacy `/api/upload` and `/api/upload/token` return 410.

### 2.8 Messaging

- Active provider: Fonnte. Optional: OpenWA and Meta Cloud API.
- Outbound messages are written to `wa_outbox` with idempotency keys; direct send is
  attempted first unless queue-only is configured.
- Cron `/api/cron/reminders` (Vercel, 02:00 UTC = 09:00 WIB) sends deadline reminders and
  admin digest; protected by `CRON_SECRET`.
- Inbound webhooks validate path secret and/or HMAC depending on provider.

### 2.9 Deployment and operations

- Vercel for the web app; Neon for Postgres; GitHub Actions for native installers.
- `vercel.json` schedules the reminder cron.
- `scripts/smoke.mjs` checks production status codes.
- `scripts/test-integrations.ts` performs live Drive/WA checks.
- `scripts/backup-db.mjs` exists but is manual.

---

## 3. Verified baseline

Run on 2026-11-29 against the current working tree:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit --incremental false` | PASS |
| `npm run test:unit` | PASS — 26/26 |
| `npm run build` | PASS — 27 routes generated |
| `npm run test:smoke` | PASS — 12/12 |
| Production `/` | 200 |
| Production `sw.js` cache | `intorma-v29` |
| Git working tree before audit | clean |

Smoke coverage: health, robots, sitemap, home, retired upload, WA webhook GET rejection,
cron auth, invalid order code, WA secret path, WA outbox privacy, DB migrate privacy,
retired upload token.

Production homepage inspection confirmed the public activity table exposed a real order
code and customer name. The exact values are intentionally not reproduced here.

---

## 4. Findings

Severity reflects production impact and likelihood, not effort.

### F-01 — Public homepage exposed customer names and order codes (Critical) — FIXED

- **Evidence:** server-rendered `/` contained the last six `orders.code` and `orders.name`
  values in the “Pesanan terbaru” table.
- **Impact:** anonymous visitors could harvest customer names, order codes, status, and
  dates. Order codes are also the lookup key for support flows.
- **Fix:** public feed now selects only `service_label`, `status`, and `created_at`.
  Customer name and code are no longer rendered. Admin/dashboard views keep the full data.
  The public `/api/reviews` response also no longer includes `order_code`.
- **Verification:** local production build rendered 0 order codes and 0 customer names on
  `/`; `tsc` and `npm run build` pass. After deployment, production `/` rendered 0 order
  codes and 0 customer names, `sw.js` served `intorma-v30`, and `GET /api/reviews`
  returned no `order_code` field.
- **Follow-up:** audit any other public query that selects customer-identifying columns.

### F-02 — Admin role not enforced outside account management (High) — FIXED

- **Evidence:** `isAdmin()` gated order, service, promo, and settings mutations. Role was
  checked only in the three admin-account actions.
- **Impact:** an `operator` account could change prices, mark orders paid, edit services,
  create promos, and change settings — the same powers as `owner`.
- **Fix:** added `src/lib/permissions.ts` with an explicit role → permission matrix and
  `requireAdminPermission()` in `src/lib/auth.ts`. All admin mutations and sensitive API
  routes now check a permission server-side. Owner/super-admin keeps every permission;
  legacy `operator` keeps day-to-day operational permissions but cannot manage accounts,
  change payment settings, delete orders, or delete services. New roles (admin, CS,
  designer, production, finance) are supported and assignable by the owner in `/admin/akun`.
  Unknown roles fail closed. Navigation is filtered by permission, but enforcement remains
  server-side.
- **Verification:** 5 new permission unit tests (21/21 total), typecheck, build, smoke.
- **Phase:** 1.

### F-03 — Customer sessions irrevocable; no password change (High) — FIXED

- **Evidence:** `int_customer` was a stateless three-part HMAC cookie valid for 30 days with
  no server-side revocation, password-change action, or reset flow.
- **Impact:** a stolen cookie stayed valid until expiry; a compromised password could not be
  rotated by the customer.
- **Fix:** added idempotent `customers.token_version int not null default 0` via
  `db/migrations/2026-11-29-customer-session-version.sql` and `npm run db:customer-sessions`.
  New cookies carry the version in the signed payload; `getCustomer()` requires the cookie
  version to match the database. Legacy three-part cookies are treated as version 0 and keep
  working until the account is revoked, so existing sessions are not forcibly logged out.
  `/portal` now has a rate-limited password-change form and a “keluar dari semua perangkat”
  action; both require the current password, increment `token_version`, clear the current
  cookie, write an audit row, and redirect to `/masuk` with a status message.
- **Verification:** migration applied to Neon with row count unchanged (1 -> 1); 5 new
  session-token tests (26/26 total), typecheck, build.
- **Remaining:** password reset delivery is deliberately not enabled until the email/WhatsApp
  channel decision is made.
- **Phase:** 1d.

### F-04 — No versioned migration runner or rollback path (High) — TOOLING READY

- **Evidence:** `db/schema.sql` is idempotent DDL plus `ALTER TABLE` statements; one-off
  scripts (`scripts/migrate-*.mjs`) apply additional changes. There is no migration table,
  ordering, checksum, or down migration.
- **Fix:** `src/lib/migrations.ts` computes version/checksum and parses statements
  (`-- STATEMENT` marker or `$$`-aware semicolon split). `scripts/db-migrate.mjs` provides
  `status`, `plan`, `dry-run`, `verify`, `apply --all|--to <version> --confirm-backup`,
  `baseline`, `rollback-plan --version <version>`, and
  `rollback --version <version> --confirm-backup`. Apply/baseline/rollback are Neon-only,
  record `schema_migrations` + `audit_log` in one transaction, and fail closed on checksum drift.
  `POST /api/db/migrate` is now status-only.
- **Baseline:** a logical backup (21 tables, 287 rows, checksum recorded) was taken first, then
  `npm run db:migrate:baseline -- --all --confirm-backup` was run with explicit approval. Status
  and verify now report 7 applied / 0 pending / 0 drift. No historical SQL was re-executed.
- **Rollback records:** each of the 7 baseline migrations now has a matching `*.down.sql` with
  explicit destructive-operation comments. Rollback is limited to the latest successfully
  applied version, requires `--confirm-backup`, and is documented in `docs/backup-restore.md`.
- **Remaining:** perform a dry rollback against a disposable Neon branch only after explicit
  approval and a fresh backup; never roll back production directly.
- **Phase:** 1.

### F-05 — No automated tests for critical logic (High) — PARTIALLY FIXED

- **Evidence:** only `test:smoke` (HTTP status codes) and `test:integrations` (live
  Drive/WA) existed. No unit tests for pricing, promo math, code generation, auth token
  parsing, or payment settlement.
- **Impact:** regressions in money/auth logic are caught only in production.
- **Fix (Phase 1b/1c/1d):** `npm run test:unit` now has 26 `node:test` cases covering the
  pricing engine, option math, minimum/rounding rules, code normalization/validation, WIB
  deadline conversion, the admin permission matrix, and customer session token parsing
  including legacy cookies. `code-format.ts` and `customer-session.ts` were split out so
  those tests do not import the database client.
- **Remaining:** promo discount math and DB-backed order/settlement integration tests.
- **Phase:** 1.

### F-06 — Order inputs lack server-side maximum lengths (Medium) — FIXED

- **Evidence:** `createOrder` checked minimum name/brief lengths and URL shape, but not
  maximum lengths for `name`, `brief`, `ref`, or `file`.
- **Impact:** oversized payloads could bloat rows/logs and stress WhatsApp/PDF rendering.
- **Fix:** caps added for name (80), brief (2,000), ref URL (500), file URL (1,000),
  promo (32), selection payload (20,000), and upload-code list (2,000).
- **Phase:** 1.

### F-07 — Legacy `files` attachment path accepted unowned Drive IDs (Medium) — FIXED

- **Evidence:** `createOrder` parsed `values.files` (`driveId|name|size|mime`) and called
  `attachOrderFiles()`. The current form submits `uploadCodes`, not `files`.
  `attachOrderFiles()` verified the Drive file exists but did not bind it to an `uploads`
  row owned by the current session.
- **Impact:** the path was unused by the UI but still callable with crafted FormData. A
  known Drive file ID in the inbox could be attached to another order. IDs are random and
  hard to guess, so likelihood was low.
- **Fix:** removed the `files` field parsing, `attachOrderFiles()`, and its private Drive
  helpers. Order attachments now only use verified `uploads` rows through `uploadCodes`.
- **Phase:** 1.

### F-08 — Public reviews API returns order codes (Low)

- **Evidence:** `GET /api/reviews` selects `o.code as order_code`.
- **Impact:** approved reviews publicly associate a reviewer name with an order code.
  The homepage review query does not use this endpoint, so removal is low-risk.
- **Recommendation:** drop `order_code` from the public response; keep it in
  `/admin/ulasan`.
- **Phase:** 1.

### F-09 — Audit actor is usually generic “admin” (Medium) — FIXED

- **Evidence:** `audit()` defaults `actor = "admin"`. Order, service, promo, and payment
  calls did not pass `currentAdmin().username`.
- **Fix:** `src/lib/audit.ts` exports `AUDIT_ACTORS` (`system:auth`, `system:midtrans`,
  `system:cron`, `anonymous`) and `customerActor(id)`. Every call site now passes an
  explicit 5th argument: admins use `guard.actor.username`, customers use `customer:<id>`,
  webhooks/cron/auth use system actors. `createOrder` labels admin-created orders with the
  real username. Admin reviews, public review submission, cron runs, and CSV export are
  now audited with the correct actor, so `/admin/audit` search by actor works.
- **Phase:** 1.

### F-10 — Payment reversal reason mismatch; no reconciliation queue (Medium) — FIXED

- **Evidence:** `settleMidtransPayment()` returned `reason: "reversal_review"` for a
  post-payment failure notification, while `/api/payment/status` checked
  `settled.reason !== "reversed"`.
- **Fix:** `SettlementReason`/`SettlementResult` are now typed, the polling path uses
  `keepPaymentPendingAfterFailure()` and explicitly preserves reversal reviews, and
  `settleMidtransPayment()` no longer marks a pending row failed when the order is already
  paid. All settlement audits use `system:midtrans`.
- **Queue:** `/admin/pembayaran` (finance permission) lists unresolved reversal audits with live
  order/payment status, links to the order editor, and records one of two decisions
  (`keep_paid` or `refund_needed`) as `payment_reversal_resolved`. Decisions never flip `paid`
  silently; the advisory lock + conditional insert make closure idempotent. No schema change.
- **Phase:** 2/5.

### F-11 — Order-code lookup revealed existence (Low) — FIXED

- **Evidence:** `lookupOrder` returned “Kode tidak ditemukan” vs redirecting to the access
  gate. Rate-limited to 12/minute.
- **Impact:** an attacker could enumerate valid codes, though details remained protected.
- **Fix:** valid-format codes always redirect to `/lacak/<code>`; invalid formats get one
  generic message. No database existence check is performed in the lookup action.
- **Phase:** 2.

### F-12 — CSP relies on `'unsafe-inline'` and broad image sources (Low) — REPORT-ONLY ROLLOUT

- **Evidence:** `next.config.mjs` sets `script-src 'self' 'unsafe-inline'` and
  `img-src 'self' data: blob: https:`.
- **Fix:** a stricter candidate CSP (`script-src 'self'`, `img-src 'self' data: blob:`,
  `upgrade-insecure-requests`) is now delivered as `Content-Security-Policy-Report-Only`.
  The enforcing header is unchanged, so payment QR/Drive upload cannot break.
- **Remaining:** collect browser console reports, add a nonce for Next bootstrap and FAQ
  JSON-LD, then promote the candidate to the enforcing header.
- **Phase:** 6.

### F-13 — No web CI workflow (Medium) — FIXED

- **Evidence:** `.github/workflows/build-native.yml` built native installers only. Web
  changes relied on Vercel’s build and manual local checks.
- **Impact:** type errors, lint regressions, and smoke failures could reach `main` without a
  required check.
- **Fix (Phase 1b):** added `.github/workflows/web-ci.yml` running `npm ci`,
  `npm run test:unit`, `tsc --noEmit`, and `npm run build` on pushes to `main` /
  `intorma-new-ui` and on pull requests, with dummy non-production env values.
- **Phase:** 8.

### F-14 — Backup exists but no schedule or restore drill (Medium) — SCHEDULE + DRILL ADDED

- **Evidence:** `scripts/backup-db.mjs` was manual; no cron/GitHub Action and no documented
  restore test.
- **Fix:** `.github/workflows/db-backup.yml` dumps daily at 03:00 UTC (10:00 WIB), encrypts with
  AES-256/GPG, stores the artifact for 14 days, and skips safely when `PROD_DATABASE_URL` /
  `BACKUP_PASSPHRASE` secrets are absent. `scripts/restore-drill.mjs` runs on every CI push with
  disposable Postgres + dummy data, restores a dump into a second database, and compares row
  counts per table. See `docs/backup-restore.md` for RPO/RTO and the manual production restore
  procedure.
- **Remaining:** configure the two repository secrets, then perform one quarterly production
  restore into a disposable Neon database.
- **Phase:** 8.

### F-15 — SEO and structured-data gaps (Low) — FIXED

- **Evidence:** metadata, robots, sitemap, and manifest existed, but no Organization/Service/
  FAQ structured data and no canonical URLs.
- **Fix:** `src/lib/structured-data.ts` + `src/components/JsonLd.tsx` emit escaped JSON-LD
  for Organization/WebSite (layout), FAQ (existing data retained), catalog Services from
  live `getServices()` rows, and breadcrumbs on FAQ/catalog/order. Canonical URLs added to
  public pages. No fabricated ratings/testimonials; inactive services and zero-price offers
  are filtered.
- **Remaining:** verify with Google Rich Results Test after deploy; `/download` and
  `/install` stay `noindex` and out of the sitemap unless that decision changes.
- **Phase:** 6.

### F-16 — Accessibility is designed but not systematically verified (Medium) — AUTOMATION ADDED

- **Evidence:** skip link, main landmark, focus styles, 48px targets, labeled inputs, and
  reduced-motion handling existed, but no automated run was recorded.
- **Fix:** `scripts/a11y.mjs` runs axe-core against rendered public HTML (jsdom), skipping
  color-contrast because jsdom has no layout. `npm run test:a11y` passed 7/7 public pages
  with zero serious/critical violations. No production writes.
- **Remaining:** wire the check into CI with a seeded local database, add authenticated
  admin/tracking pages, and complete manual keyboard + mobile screen-reader passes.
- **Phase:** 6.

### F-17 — Admin export had no rate limit (Low) — FIXED

- **Evidence:** `/api/admin/export/orders` checked `isAdmin()` but not a rate limit; it can
  export up to 5,000 rows per call.
- **Fix:** added `guardRate("admin_export_orders", 6)` after authentication.
- **Phase:** 1.

### F-18 — Manual “paid” can coexist with a pending gateway charge (Medium)

- **Evidence:** `updateOrder`/`quickUpdateOrder` can mark an order paid while a Midtrans
  payment is still pending. `syncManualPayment` only checks for an already-paid gateway
  row, not a pending one.
- **Impact:** an admin could mark an order paid manually, then the gateway settles too.
  Settlement sees `orders.paid = true`, repairs side effects, and returns `already`, but
  two paid payment rows can exist (manual + Midtrans). Revenue reporting that sums
  `payments` could double-count.
- **Fix:** `syncManualPayment()` now finds active Midtrans rows (`pending`/`challenge`),
  cancels their charges, marks them `failed` with a `manual_paid` resolution, and audits
  each one with the admin actor. The rule is pure in `src/lib/payment-conflict.ts` and
  covered by unit tests.
- **Analytics verification:** every revenue KPI and chart reads `orders.price`
  (`admin/analitik`, `admin` dashboard, cron reminder snippet, CSV export). The `payments`
  table is only read for gateway status, proof, and settlement snapshots, never as a revenue
  sum, so duplicate payment rows cannot double-count revenue. Canonical source remains `orders`.
- **Phase:** 5.

### F-19 — Upload claim race could duplicate `order_files` (Low) — FIXED

- **Evidence:** reference uploads were selected with `order_id is null`, then updated with
  an `order_id is null` guard, but the code inserted `order_files` for every selected row
  without checking whether the update actually claimed it.
- **Impact:** two concurrent order submissions using the same upload code could both
  insert file metadata (bytes remain one Drive file).
- **Fix:** the update now uses `returning id`; `order_files` is inserted only for rows
  actually claimed by this order.
- **Phase:** 3.

### F-20 — No email/WhatsApp verification for customer accounts (Medium)

- **Evidence:** registration accepts any email/WA without verification; login is
  email/password only. Auto-claiming orders by WA is disabled, which mitigates the worst
  case.
- **Impact:** typo’d or impersonated contact data; customers cannot recover accounts.
- **Recommendation:** verify email (or WA OTP via Fonnte) before enabling password reset;
  keep order claiming manual/admin-mediated until verification exists.
- **Phase:** 2.

---

## 5. What is already strong (preserve)

- Server-side price calculation is the single source of truth (`src/lib/pricing.ts`).
- Promo quota claim is atomic and rolled back on insert failure.
- Order creation is idempotent via `client_request_id`; code generation retries collisions.
- Midtrans webhook signature verification, amount snapshot comparison, and idempotent
  settlement are in place.
- Uploads bypass Vercel body limits and verify Drive folder membership before metadata is
  recorded.
- Order details, nota PDF, file downloads, and status polling all enforce ownership.
- Admin middleware + Node-side session revalidation + `token_version` revocation.
- Rate limiting is stored in Neon, so it survives serverless instances.
- CSV export escapes formula injection.
- WhatsApp outbox has idempotency keys and retry bookkeeping.
- PWA caches only public pages; admin/API are excluded.
- Design system is documented and consistently applied.

---

## 6. Prioritized backlog

### P0 — do first

1. F-01 public activity feed PII (fixed in this phase).
2. F-02 define and enforce RBAC for admin mutations (fixed in Phase 1c).
3. F-03 customer session revocation + password change (fixed in Phase 1d; reset channel still undecided).
4. F-04 versioned migrations (tooling ready; production baseline needs approval).

### P1 — next

5. F-05 unit tests for pricing/promo/codes/auth; then DB integration tests (pricing/codes
   fixed in Phase 1b, promo fixed in Phase 1f; auth session parsing and DB integration pending).
6. F-06 server-side max lengths (fixed in Phase 1a).
7. F-07 remove or bind legacy `files` attachment path (fixed in Phase 1a).
8. F-09 audit actor propagation (fixed; explicit human/system/customer actors).
9. F-18 manual/gateway payment conflict handling (fixed; unit tested).
10. F-10 payment reversal handling (fixed; admin review queue still pending).
11. F-13 web CI (fixed in Phase 1b).
12. F-14 backup schedule + restore drill (tooling added; secrets + quarterly drill remaining).

### P2 — polish and growth

13. F-08 public review order-code removal (fixed in Phase 0).
14. F-11 generic lookup response (fixed in Phase 1a).
15. F-12 CSP tightening.
16. F-15 structured data.
17. F-16 accessibility automation + manual pass.
18. F-17 export rate limit (fixed in Phase 1a).
19. F-19 upload claim race (fixed in Phase 1a).
20. F-20 email/WA verification.

---

## 7. Roadmap (Phases 0–9)

Each phase ends with a verification gate: typecheck, build, targeted tests, smoke (where
deployable), documentation update, and a clean commit.

### Phase 0 — Audit & baseline (this document)

- Architecture map, findings, baseline checks, roadmap.
- Hotfix public PII leak.
- Acceptance: audit published; `tsc`, build, smoke pass; no destructive DB changes.

### Phase 1 — Identity, authorization, validation, test foundation

- RBAC matrix + server-side guards for every admin mutation.
- Audit actor propagation.
- Server-side input caps and normalization.
- Remove/bind legacy upload attachment path.
- Versioned migration runner (no production apply without approval).
- Unit tests for pricing, promo math, codes, session tokens, CSV escaping.
- Web CI workflow.
- Acceptance: unauthorized role attempts fail with tests; migrations dry-run cleanly;
  CI green.

### Phase 2 — Customer account lifecycle

- `customers.token_version` + session revalidation.
- Password change, logout-all, reset request (delivery decision required).
- Email/WA verification strategy.
- Generic order lookup response.
- Acceptance: stolen-cookie simulation invalid after password change; reset flow
  rate-limited and audited.

### Phase 3 — Ordering, uploads, notifications

- Upload claim race fix.
- Attachment ownership binding.
- Notification retry visibility (admin outbox dashboard added); preference model still pending.
- Order form/server validation parity tests.
- Acceptance: concurrent claim test passes; no orphaned/duplicate file rows.

### Phase 4 — Admin operations & fulfillment

- Role-aware admin UI (hide unavailable actions).
- Fulfillment queue, deadline views, bulk action audit.
- Customer merge/claim tool with explicit confirmation.
- Acceptance: operator cannot perform owner-only actions in UI or API.

### Phase 5 — Payments & reconciliation

- Typed settlement results; explicit `reversal_review` handling.
- Manual vs gateway conflict resolution.
- Payment review queue and reconciliation report.
- Acceptance: simulated webhook matrix (settle/expire/refund/chargeback/amount mismatch)
  produces one canonical paid state and no duplicate revenue.

### Phase 6 — SEO, content, PWA, accessibility

- JSON-LD, canonical checks, metadata review.
- CSP nonce rollout/report-only, image-source tightening.
- axe checks + manual keyboard/screen-reader pass.
- PWA cache policy review; bump `sw.js` for every UI change.
- Acceptance: no critical axe violations on key pages; Lighthouse SEO/PWA checks pass.

### Phase 7 — Analytics & business intelligence

- Canonical revenue definition (orders vs payments).
- Cohort/retention, service profitability, promo performance, deadline SLA.
- Exportable reports with audit.
- Acceptance: dashboard numbers reconcile with a SQL spot-check.

### Phase 8 — Reliability & observability

- Web CI required checks.
- Scheduled encrypted backups + restore drill.
- Error tracking/alerting, uptime checks, WA/Drive/payment health alerts.
- Acceptance: restore succeeds into a disposable branch; alert test fires.

### Phase 9 — Release & operations polish

- Deployment checklist, rollback runbook, incident playbook.
- Native release signing status (OV/EV pending).
- Final security review and documentation handoff.
- Acceptance: runbook reviewed; production smoke and manual checkout pass.

---

## 8. Change log

### Phase 0 — audit & public PII hotfix

| Change | Files | Verification |
| --- | --- | --- |
| Public activity feed no longer exposes customer name/order code | `src/lib/data.ts`, `src/app/page.tsx` | typecheck, build, local + production HTML: 0 order codes, 0 customer names |
| Public reviews API no longer returns order code | `src/app/api/reviews/route.ts` | typecheck, build, production API check |
| Cache version bump | `public/sw.js`, `DESIGN.md` | production `sw.js` serves `intorma-v30` |

### Phase 1a — input, upload, lookup, export hardening

| Change | Files | Verification |
| --- | --- | --- |
| Server-side maximum lengths for order fields | `src/app/actions.ts` | typecheck, build |
| Removed legacy `files` Drive attachment path | `src/app/actions.ts`, `src/lib/drive.ts` | typecheck, build |
| Order lookup no longer checks code existence | `src/app/actions.ts` | typecheck, build |
| Admin order export rate limit | `src/app/api/admin/export/orders/route.ts` | typecheck, build |
| Upload claim uses `returning id` before inserting `order_files` | `src/app/actions.ts` | typecheck, build |

### Phase 1b — test foundation & web CI

| Change | Files | Verification |
| --- | --- | --- |
| Pure order-code helpers split from DB module | `src/lib/code-format.ts`, `src/lib/codes.ts` | typecheck, unit tests |
| Pricing, option, code, and deadline unit tests | `tests/*.test.ts`, `package.json` | `npm run test:unit` — 16/16 at Phase 1b |
| Web CI workflow (unit, typecheck, build) | `.github/workflows/web-ci.yml` | workflow passed on first push |

### Phase 1c — admin RBAC & actor attribution

| Change | Files | Verification |
| --- | --- | --- |
| Permission matrix (owner/admin/operator/cs/designer/production/finance) | `src/lib/permissions.ts`, `tests/permissions.test.ts` | `npm run test:unit` — 21/21 |
| Server-side permission guards on every admin mutation | `src/lib/auth.ts`, `src/app/actions.ts` | typecheck, build |
| Permission checks on admin/sensitive API routes | `src/app/api/admin/*`, `src/app/api/db/migrate`, `src/app/api/payment/status`, `src/app/api/wa/test-gateway` | typecheck, build |
| Owner-only role assignment in account manager | `src/app/admin/akun/page.tsx`, `src/components/AdminAccountManager.tsx` | typecheck, build |
| Permission-filtered admin navigation | `src/lib/admin-tabs.ts`, `src/components/AdminShell.tsx`, `src/components/AdminBottomNav.tsx` | typecheck, build |
| Human actor included in audit metadata | `src/app/actions.ts`, `src/app/api/admin/export/orders/route.ts` | typecheck, build |
| Cache version bump | `public/sw.js`, `DESIGN.md` | production `sw.js` serves `intorma-v31` |

### Phase 1d — customer session revocation

| Change | Files | Verification |
| --- | --- | --- |
| Idempotent `customers.token_version` column | `db/schema.sql`, `db/migrations/2026-11-29-customer-session-version.sql` | Neon migration applied; row count 1 -> 1 |
| Targeted safe migration script | `scripts/migrate-customer-sessions.mjs`, `package.json` | printed column type/default/nullable only |
| Pure token encode/parse with legacy support | `src/lib/customer-session.ts`, `tests/customer-session.test.ts` | `npm run test:unit` — 26/26 |
| Version checked against database | `src/lib/customer-auth.ts` | typecheck, build |
| Versioned cookie on login | `src/app/actions.ts` | typecheck, build |
| Password change + logout-all-devices actions | `src/app/actions.ts` | typecheck, build |
| Portal security UI and login status banner | `src/components/SecurityForm.tsx`, `src/app/portal/page.tsx`, `src/app/masuk/page.tsx` | typecheck, build |
| Cache version bump | `public/sw.js`, `DESIGN.md` | production `sw.js` serves `intorma-v32` |

### Phase 1e — audit actors and payment safety

| Change | Files | Verification |
| --- | --- | --- |
| Explicit audit actor constants + helper | `src/lib/audit.ts` | all 27 `audit()` call sites pass a 5th argument |
| Review/export/cron/auth actors | `src/app/actions.ts`, `src/app/api/reviews/route.ts`, `src/app/api/admin/export/orders/route.ts`, `src/app/api/cron/reminders/route.ts`, `src/lib/auth.ts` | typecheck, build |
| Typed settlement result + Midtrans actors | `src/lib/payment-settle.ts` | typecheck, build |
| Reversal review no longer fails a paid order | `src/lib/payment-settle.ts`, `src/app/api/payment/status/route.ts` | typecheck, build |
| Manual paid cancels active gateway charges | `src/app/actions.ts`, `src/lib/payment-conflict.ts` | typecheck, build |
| Payment conflict unit tests | `tests/payment-conflict.test.ts` | `npm run test:unit` — 29/29 |
| Deploy + production | commit `c53bbf8` | Web CI + Vercel success, smoke 12/12, `sw.js` `intorma-v32`, 0 public order codes |

### Phase 1f — promo math centralization

| Change | Files | Verification |
| --- | --- | --- |
| Pure discount + eligibility helpers | `src/lib/promo.ts` | typecheck |
| Shared by promo endpoint and order creation | `src/app/api/promo/validate/route.ts`, `src/app/actions.ts` | typecheck |
| Rounding/cap/invalid/eligibility tests | `tests/promo.test.ts` | `npm run test:unit` — 34/34 |

### Phase 1g — versioned migration tooling

| Change | Files | Verification |
| --- | --- | --- |
| Pure version/checksum/statement planner | `src/lib/migrations.ts`, `tests/migrations.test.ts` | `npm run test:unit` — 39/39 |
| status/plan/dry-run/verify/apply/baseline CLI | `scripts/db-migrate.mjs`, `package.json` | `npm run db:migrate:plan` and `status` ran without writes |
| Baseline table for fresh databases | `db/schema.sql` | typecheck, build |
| Admin endpoint no longer executes DDL | `src/app/api/db/migrate/route.ts` | status-only response; smoke still expects 401 |
| Usage + approval docs | `README.md` | documented backup and `--confirm-backup` gates |

`schema_migrations` was created later in Phase 1k by an explicitly approved `baseline` run;
no historical SQL was re-executed. No application schema changes were made in this phase.

### Phase 1h — structured data and canonical URLs

| Change | Files | Verification |
| --- | --- | --- |
| Safe JSON-LD helpers + server component | `src/lib/structured-data.ts`, `src/components/JsonLd.tsx` | `npm run test:unit` — 43/43 |
| Organization/WebSite in layout | `src/app/layout.tsx` | typecheck, build |
| FAQ + catalog Service + breadcrumbs | `src/app/faq/page.tsx`, `src/app/katalog/page.tsx`, `src/app/order/page.tsx` | typecheck, build |
| Canonical URLs on public pages | public `page.tsx` files | typecheck, build |
| Cache version bump | `public/sw.js`, `DESIGN.md` | production `sw.js` serves `intorma-v33`; JSON-LD + canonical confirmed |
| Deploy + production | commit `e4620ae` | Web CI + Vercel success, smoke 12/12, 0 public order codes |

### Phase 1i — CSP report-only and accessibility automation

| Change | Files | Verification |
| --- | --- | --- |
| Report-only stricter CSP candidate | `next.config.mjs` | typecheck, build; enforcing header unchanged |
| axe-core/jsdom public page audit | `scripts/a11y.mjs`, `package.json` | `BASE_URL=https://in-torma.vercel.app npm run test:a11y` — 7/7 pass |
| Cache version bump | `public/sw.js`, `DESIGN.md` | production `sw.js` serves `intorma-v34`; report-only CSP header present |
| Deploy + production | commit `2bcc146` | Web CI + Vercel success, smoke 12/12, 0 public order codes |
| Dependency note | `npm audit` | high PostCSS advisory bundled in Next 15; Next 16 migration deferred deliberately |

### Phase 1j — payment reversal review queue

| Change | Files | Verification |
| --- | --- | --- |
| Typed decisions + shared audit action constants | `src/lib/payment-review.ts`, `tests/payment-review.test.ts` | `npm run test:unit` — 45/45 |
| Finance-only review page with live order status | `src/app/admin/pembayaran/page.tsx`, `src/lib/admin-tabs.ts` | typecheck, build |
| Idempotent resolution action (advisory lock) | `src/app/actions.ts` | typecheck, build; no `paid` mutation |
| Cache version bump | `public/sw.js`, `DESIGN.md` | production `sw.js` serves `intorma-v35` |
| Deploy + production | commit `96c40db` | Web CI + Vercel success, smoke 12/12, admin review route redirects guests, 0 public order codes |

### Phase 1k — migration baseline and logical backup

| Change | Files | Verification |
| --- | --- | --- |
| Read-only logical backup tool | `scripts/backup-logical.mjs`, `package.json`, `.gitignore` | backup created: 21 tables / 287 rows / SHA-256 recorded |
| Register historical migrations | production database | `db:migrate:baseline -- --all --confirm-backup`: 7 recorded |
| Post-change verification | production database | `db:migrate:status` and `verify`: 7 applied, 0 pending, 0 drift |
| Docs | `README.md` | backup + baseline approval procedure documented |

### Phase 1l — nonce-based strict CSP candidate (report-only)

| Change | Files | Verification |
| --- | --- | --- |
| Per-request nonce + strict CSP candidate | `src/middleware.ts`, `src/lib/csp.ts`, `next.config.mjs` | middleware generates 16-byte CSPRNG nonce, sends `x-nonce` upstream, sets report-only candidate on all non-API routes |
| Safe JSON-LD nonce propagation | `src/components/JsonLd.tsx` | JSON-LD script receives request nonce via `headers()` |
| Unit tests | `tests/csp.test.ts` | 47 unit tests pass; malformed nonce rejected |
| Cache version bump | `public/sw.js`, `DESIGN.md` | local `intorma-v36`; pending production check |

Local verification (`next start` on port 3100): `/`, `/faq`, `/admin/login`, and `/lacak/INT-AB1234`
all returned 200 with the enforcing CSP intact, a report-only header containing a nonce, and
every inline/bootstrap script carrying that nonce (54/54, 35/35, 34/34, 31/31). Two consecutive
requests produced different nonces. Invalid code still returns 404, guests are still redirected
from `/admin`, and `/api/health` keeps only the enforcing header.

Production verification: `d334574` deployed (`intorma-v36`) with Web CI + Vercel success, smoke
12/12, 0 public order codes, and a nonce-bearing report-only header. `123620c` also deployed, but
Vercel Production strips response-only `Content-Security-Policy` from the request pipeline, so
Next.js does not auto-nonce framework scripts there even though `x-nonce` reaches the renderer.
Only app-authored JSON-LD scripts carry the nonce; 39 framework inline scripts remain bare.
Because the strict policy is report-only, nothing breaks. **Promotion to enforcing CSP is blocked**
until the framework-nonce path works on Vercel (upstream Next.js limitation; breaking Next 16
migration is deferred). The extra request header is harmless and kept for non-Vercel hosts.

### Phase 1m — customer password reset via Fonnte WhatsApp OTP

| Change | Files | Verification |
| --- | --- | --- |
| Signed one-time OTP state (no schema change) | `src/lib/password-reset.ts` | 51 unit tests pass; tampering, expiry, wrong code, and changed password rejected |
| Request/confirm server actions | `src/app/actions.ts` | IP + email + per-token rate limits, hashed code, one-time marker, session revocation, audit trail |
| Public recovery page + login link | `src/app/lupa-password/page.tsx`, `src/components/PasswordResetForm.tsx`, `src/components/CustomerAuthForm.tsx`, `src/app/masuk/page.tsx` | local page renders 200, login links to recovery, axe passes 8 public pages |
| A11y coverage | `scripts/a11y.mjs` | `/lupa-password` added to automated audit |
| Cache version bump | `public/sw.js`, `DESIGN.md` | production `sw.js` serves `intorma-v37` |
| Deploy + production | commit `76f683e` | Web CI + Vercel success, smoke 12/12, `/lupa-password` 200, 0 public order codes |

Generic responses are used for unknown emails and delivery failures so the endpoint cannot be used
for account enumeration. The OTP code is never stored in plaintext: only a salted hash inside an
HMAC-signed httpOnly cookie, and it is invalidated as soon as the password hash changes.

### Phase 1n — CI a11y with seeded database (CI-only)

| Change | Files | Verification |
| --- | --- | --- |
| Ephemeral Postgres service + dummy schema/data | `.github/workflows/web-ci.yml`, `db/schema.sql`, `scripts/a11y-seed.sql` | CI service `postgres:16-alpine`; schema and seed applied only in the runner |
| Separate CI database driver | `src/lib/db.ts`, `src/lib/db-local.ts`, `next.config.mjs` | Active only when `DATABASE_DRIVER=pg`; production keeps HTTP Neon |
| Signed CI session cookies | `scripts/ci-cookies.mjs` | Verified against `sessionTokenValidForEdge` and `parseCustomerSessionToken`; dummy secrets |
| Authenticated axe targets | `scripts/a11y.mjs` | Public pages without cookies; admin + portal + tracking pages with CI cookies; redirect guard |
| Local checks | — | typecheck, 51 unit tests, build, 8 public pages axe pass; workflow YAML parses |
| Deploy + CI verification | commits `3d388d8`, `f1c4404` | both Web CI runs success with seeded Postgres and axe on public + authenticated pages |

No production data, credentials, or WhatsApp messages are used. The CI-only driver is opt-in by
environment variable, so a missing/incorrect setting cannot silently change production behavior.
The first run failed only because npm's banner was written to `$GITHUB_ENV`; calling the cookie
script directly fixed it. This is a test/CI change only: no public UI changed, so the
service-worker cache version remains `intorma-v37`.

### Phase 1o — responsive rotary time picker

| Change | Files | Verification |
| --- | --- | --- |
| Rotary dial with pointer drag/swipe | `src/components/TimeField.tsx`, `src/lib/time-dial.ts` | Browser check: drag top→right set 16:00, drag minute dial to bottom set 16:30, needle rotates to 180° |
| Responsive sizing + 48px targets | `src/components/TimeField.tsx` | Percentage-based positions; 48px buttons on mobile, 36px on desktop; `.field` kept at min-h-12 |
| Keyboard and a11y parity | `src/components/TimeField.tsx` | Arrow keys adjust by one step; `aria-pressed` on mode/AM-PM/number buttons; axe 8/8 public pages |
| Pure geometry tests | `tests/time-dial.test.ts` | 55 unit tests pass including angle mapping and center dead-zone |
| Cache bump | `public/sw.js`, `DESIGN.md` | production `intorma-v38` |
| Deploy + production | commit `3a43fd7` | Web CI + Vercel success, smoke 12/12, production drag 17:00→16:00 confirmed in browser |

Deadline semantics are unchanged: the hidden form value is still `HH:MM` in WIB and the server
continues to convert it with `deadlineToUtc`. The drag only changes how the value is chosen.

### Phase 1p — interactive operations kanban

| Change | Files | Verification |
| --- | --- | --- |
| Drag/drop board with ghost card and drop-target highlight | `src/components/ProductionBoard.tsx` | Browser check on local admin board: dragging a card over another column shows `Lepas di Menunggu` and highlights the target; Escape cancels without mutation |
| Keyboard alternative + optimistic updates | `src/components/ProductionBoard.tsx`, `src/app/actions.ts` | Arrow keys move across columns via `boardColumnShift`; `expectedStatus`/`expectedPaid` reject stale updates; rollback on error |
| Local search, SLA and payment filters | `src/lib/board.ts`, `src/components/ProductionBoard.tsx` | Browser check: query `tidak-ada` and payment `paid` both show 0 of 1 card; pure filter/SLA tests pass |
| Existing bulk-selection integration in board | `src/components/ProductionBoard.tsx` | `AdminSelectCode` reused on each card; no new DB table or action |
| RSC-safe props | `src/lib/board.ts`, `src/app/admin/page.tsx`, `src/lib/admin-tabs.ts`, `src/components/AdminShell.tsx`, `src/components/AdminBottomNav.tsx` | DB `Date` values serialized to strings; lucide icon components replaced by serializable keys so the admin shell hydrates |
| A11y expansion | `scripts/a11y.mjs` | `/admin?view=board` added; 13 pages pass axe with signed admin/customer cookies |
| Cache bump | `public/sw.js`, `DESIGN.md` | `intorma-v39` |
| Production rollout | commit `14f320d` on both branches | Web CI `verify` success, Vercel success, smoke 12/12, production `sw.js` `intorma-v39`, production admin chunk contains `Papan produksi` / `Filter SLA papan` / `Lepas di`, public axe 8/8 |

No migration, seed, WhatsApp message, or destructive DB change was needed. All mutations still go
through `quickUpdateOrder`, which re-checks authentication, permission, expected state, payment
consistency, `order_events`, and audit logging on the server.

### Phase 1q — scheduled encrypted backups + restore drill

| Change | Files | Verification |
| --- | --- | --- |
| Daily encrypted backup outside Vercel | `.github/workflows/db-backup.yml` | Workflow skips with a clear log when `PROD_DATABASE_URL` / `BACKUP_PASSPHRASE` are absent; otherwise AES-256 artifact with 14-day retention and SHA-256 in the build log |
| Automated restore drill on every CI push | `.github/workflows/web-ci.yml`, `scripts/restore-drill.mjs` | Dumps CI dummy database, strips client-only GUCs, restores into a second disposable database, compares row counts for every base table; Web CI passed on both branches |
| Safety guards | `src/lib/backup-restore.ts`, `tests/backup-restore.test.ts` | Same-source target, malformed URL, and unprotected Neon target are rejected; credentials redacted from logs |
| Runbook | `docs/backup-restore.md` | RPO 24h, RTO 30–60m, manual quarterly production restore into a disposable Neon database |

No production DB was written and no secret was added to the repository. This closes the tooling
side of F-14; only secret configuration and the quarterly production drill remain.

### Phase 1r — promo impact and customer-retention cohorts (Phase 7 BI)

| Change | Files | Verification |
| --- | --- | --- |
| Promo impact section | `src/app/admin/analitik/page.tsx`, `src/lib/analytics.ts` | Aggregates `orders.promo_code` and `orders.discount_amount`; never sums `payments` as revenue |
| Cohort retention section | `src/app/admin/analitik/page.tsx`, `src/lib/analytics.ts` | Monthly first-order cohorts, repeat-order rate, capped/normalized pure helpers |
| Pure helper tests | `tests/analytics.test.ts` | 71 unit tests pass; invalid cohorts, negative values, and division by zero are covered |
| Cache bump | `public/sw.js` | `intorma-v40` so installed clients fetch the new admin assets |

No schema change, seed, migration, or production DB write was needed. Both sections are inside the
admin-only analytics page and expose aggregated data only.

### Phase 1s — rollback records and guarded rollback runner (F-04)

| Change | Files | Verification |
| --- | --- | --- |
| Down migrations | `db/migrations/*.down.sql` | All 7 applied baseline versions have a matching down file; tests assert each parses and comments flag irreversible data loss |
| Read-only rollback preview | `scripts/db-migrate.mjs`, `package.json` | `npm run db:migrate:rollback-plan -- --version <version>` prints SQL without `DATABASE_URL` or DB access |
| Guarded rollback command | `scripts/db-migrate.mjs`, `src/lib/migrations.ts` | Only the latest successful migration can be rolled back; Neon host, `--confirm-backup`, checksum drift guard, single transaction, and `audit_log` entry are mandatory |
| Runbook | `docs/backup-restore.md` | Rollback is approved, backup-first, and targeted at a disposable Neon branch; production rollback is not automated |

No migration was applied or rolled back. This only adds recovery tooling and documentation.

### Phase 1t — admin WhatsApp outbox visibility and controls (Phase 3)

| Change | Files | Verification |
| --- | --- | --- |
| Outbox dashboard | `src/app/admin/notifikasi/page.tsx`, `src/components/OutboxTable.tsx` | 100 most recent rows, status filter, masked recipient, attempts, error, and next attempt time; admin-only |
| Retry/discard actions | `src/app/actions.ts` | `reminders.manage` permission, rate limit, integer id validation, `retry` only for non-sent rows, `delete` only for `failed` rows, audit log, and `revalidatePath` |
| Pure helpers/tests | `src/lib/notification-health.ts`, `tests/notification-health.test.ts` | Masking, retryable status, and overdue summary covered; 75 unit tests pass |
| Navigation + cache | `src/lib/admin-tabs.ts`, `scripts/a11y.mjs`, `public/sw.js`, `DESIGN.md` | New tab follows RBAC; `/admin/notifikasi` included in CI axe targets; cache bumped to `intorma-v41` |

No WhatsApp message was sent and no outbox row was mutated during verification. CI a11y used only
the ephemeral seeded database.

### Phase 1u — canonical domain, download UX, owner-only `intorma.dev` console

| Change | Files | Verification |
| --- | --- | --- |
| Single canonical site URL, old alias left as compatibility | `src/lib/site.ts`, layout, sitemap, robots, structured data, WA links, Drive upload origin, Capacitor/Tauri wrappers, scripts, docs | Vercel namespace reserved `*.torma.vercel.app`, so verified `in-torma.vercel.app` is canonical; old alias remains active |
| Reliable download page with fallback assets and popup | `src/app/download/page.tsx`, `src/lib/download-releases.ts`, `src/components/DownloadDialog.tsx`, `src/components/SelectMenu.tsx` | direct `.exe`/`.msi`/`.apk` anchors kept; no copy button; deterministic v1.0.3 fallback; custom keyboard listbox; install steppers |
| Installer version alignment | `src-tauri/tauri.conf.json` | desktop version now `1.0.3`, matching Android `1.0.3` and tag `v1.0.3` release assets |
| Owner-only dev console | `src/lib/permissions.ts`, `src/lib/admin-tabs.ts`, `src/app/admin/dev/page.tsx`, `src/components/DevConsole.tsx` | `dev.console` granted only by owner wildcard; page checks permission server-side; supplied logos under `public/brand/` |
| Server-side OpenCode V2 gateway | `src/app/api/admin/opencode/route.ts`, `src/lib/opencode-gateway.ts`, `.env.example`, `README.md` | loopback base URL + server-only Basic secret, explicit model allowlist, pinned optional workspace, prompt/service-context injection, 20/8-per-minute limits, audit without prompt text, no secrets or raw upstream bodies to browser |
| Tests and CI targets | `tests/permissions.test.ts`, `tests/opencode-gateway.test.ts`, `tests/download-releases.test.ts`, `tests/site.test.ts`, `scripts/a11y.mjs`, `scripts/smoke.mjs` | typecheck clean; 92 unit tests pass; `/admin/dev` added to authenticated axe targets and guest smoke checks |
| Cache bump and visual rules | `public/sw.js`, `DESIGN.md` | `intorma-v42`; brand wordmark must not be recolored or redrawn |
| Deploy verification | commits `5e16d8a` + `cbb92ce` | Web CI runs 46407101107/46407108158 and 46409362617/46409369955 all succeeded; `in-torma.vercel.app` serves `intorma-v42` and canonical metadata; production smoke 15/15 including new private-surface checks |

No database migration, seed, production DB write, live WhatsApp message, or secret was added.
OpenCode is not running in this environment yet; the gateway reports configuration status without
attempting to start a server.

### Phase 1v — fixed mobile chrome and WebKit parity

| Change | Files | Verification |
| --- | --- | --- |
| Fixed bottom bars really stay pinned | `src/app/globals.css`, `src/components/StorefrontBottomNav.tsx`, `src/components/AdminBottomNav.tsx` | `page-in` is opacity-only; the old `transform` animation created a containing block and let fixed descendants scroll away. Browser check: nav and `/order` action bar stay at viewport bottom at `scrollY=2060/1800`. Safe-area padding unchanged. |
| Print chrome selectors repaired | `StorefrontBottomNav.tsx`, `AdminBottomNav.tsx`, `globals.css` | navs now carry `storefront-bottom-nav`/`admin-bottom-nav` classes used by the existing print hide rules |
| WebKit controls themed consistently | `src/app/globals.css` | global scrollbar, autofill, placeholder, number spinners, search icons, date/time indicators, file button, progress, checkbox/radio accent, and global tap highlight match the dark palette |
| Offline shell aligned | `public/offline.html` | same `#09090b` canvas, `#0070f3` dot, `8px 8px 8px 0` corners, 48px targets, safe areas, and WebKit tap/scrollbar rules |
| Cache bump and regression tests | `public/sw.js`, `DESIGN.md`, `tests/mobile-chrome.test.ts` | `intorma-v43`; typecheck clean, 96 unit tests pass, production build succeeds; Web CI 46410710831/46410718347 green, browser-checked fixed bars, production smoke 15/15 |

No schema, migration, seed, production DB, WhatsApp, or secret change was made.

### Phase 1w — operational hardening from the master prompt gap audit

| Change | Files | Verification |
| --- | --- | --- |
| Order status state machine | `src/lib/status.ts`, `src/app/actions.ts`, `ProductionBoard.tsx`, `OrderEditor.tsx`, `BulkOrderForm.tsx` | `canTransition`/`allowedStatuses` are the single source; full editor, quick actions, drag board, and bulk update all validate against the freshly read status before writing. Bulk now skips invalid codes with a visible reason, writes no no-op events, and revalidates each affected `/lacak/<code>`. |
| Admin page read RBAC | `src/lib/admin-tabs.ts`, 10 `src/app/admin/**/page.tsx` files | `TAB_PERMISSIONS` is exported and every admin page calls `requireAdminPermission(...)` instead of login-only `isAdmin()`; hidden tab URLs no longer expose customer PII, audit, or settings to low-privilege roles. |
| Review eligibility and privacy | `src/app/api/reviews/route.ts` | Reviews require an order code, `hasOrderAccess`, and status `selesai`; the public name is derived from the order/customer record, never the browser. Advisory lock + conditional insert prevent duplicate reviews under concurrency. |
| Upload abuse limits | `src/lib/upload-rules.ts`, `src/lib/site.ts`, `src/app/api/drive/init-upload/route.ts`, `finalize-upload/route.ts` | Declared and actual Drive file sizes are capped at 200 MB; `Origin` is allowlisted to canonical/legacy origins instead of forwarded verbatim. |
| WhatsApp outbox durability | `src/lib/wa.ts`, `src/app/api/wa/outbox/route.ts`, `src/app/actions.ts` | Every send is queued before dispatch, order-created/status notices use deterministic idempotency keys, the agent claims rows with `FOR UPDATE SKIP LOCKED`, stale leases recover, and completion reports only update claimable rows. |
| SEO and rate-limit details | `src/app/masuk/page.tsx`, `portal` pages, `lacak/page.tsx`, `src/app/actions.ts` | Private surfaces are explicitly `noindex`; tracking has a canonical URL; `startPayment` now has the same action rate limit as `chargePayment`. |
| Cache bump and tests | `public/sw.js`, `DESIGN.md`, `tests/platform-hardening.test.ts` | `intorma-v44`; typecheck clean, 103 unit tests pass, production build succeeds; Web CI 46417904844/46417912725 green, production `sw.js` serves `intorma-v44`, canonical metadata still `in-torma.vercel.app`, smoke 15/15 |

No schema, migration, seed, production DB write, live WhatsApp send, or secret change was made.
The first CI run of `373b51c` failed only because the new test hardcoded the canonical origin while
CI sets `NEXT_PUBLIC_SITE_URL=https://example.com`; commit `43e8d27` made the assertion read
`SITE_URL`. No application code changed in that fix.

### Phase 1x — session-based chat at `intorma.dev`

| Change | Files | Verification |
| --- | --- | --- |
| Chat session UI | `src/components/DevConsole.tsx`, `src/app/admin/dev/page.tsx` | Real OpenCode sessions are listed and switchable, history renders owner/assistant bubbles, the composer keeps one shared textarea with Enter-to-send, quick prompts, model selector, and a fresh-session action. The supplied wordmark is the only `intorma.dev` reading: the logo itself is the `h1` instead of repeating the same text next to it. |
| Real gateway session reads | `src/app/api/admin/opencode/route.ts`, `src/lib/opencode-gateway.ts` | `GET ?view=sessions` and `?view=messages&sessionID=...` use guarded, rate-limited gateway calls; new sessions get their title from the first prompt; assistant message IDs are returned for stable history keys. |
| Response hygiene | `src/lib/opencode-gateway.ts` | Session summaries expose only id/title/update/model; chat history exposes only role/text/time. Injected maintenance context is stripped from user bubbles, and tool-only entries never reach the browser. No raw upstream body, workspace path, or secret is forwarded. |
| Cache bump and tests | `public/sw.js`, `DESIGN.md`, `tests/opencode-gateway.test.ts`, `tests/dev-chat.test.ts` | `intorma-v45`; typecheck clean, 109 unit tests pass, production build succeeds; Web CI 46420244162/46420251133 green, production `sw.js` serves `intorma-v45`, canonical metadata still `in-torma.vercel.app`, smoke 15/15 |

No schema, migration, seed, production DB write, live WhatsApp send, or secret change was made.
The daemon still needs server-only `OPENCODE_BASE_URL` plus one gateway secret before chat can dispatch.

### Phase 1y — reorder reminder control

| Change | Files | Verification |
| --- | --- | --- |
| Owner control for reorder offers | `src/app/admin/pengaturan/page.tsx`, `src/app/actions.ts` | The existing `reorder_enabled` cron flag is now visible as a checkbox in Pengaturan. A `reorderForm` marker keeps older submissions compatible, unchecked boxes save `0`, and the change is written to the audit log with the other reminder toggles. |
| Cache bump and tests | `public/sw.js`, `DESIGN.md`, `tests/platform-hardening.test.ts` | `intorma-v46`; typecheck clean, 110 unit tests pass, production build succeeds; Web CI 46421263284/46421270062 green, production `sw.js` serves `intorma-v46`, canonical metadata still `in-torma.vercel.app`, smoke 15/15 |

No schema, migration, seed, production DB write, live WhatsApp send, or secret change was made.

### Phase 1z — atomic promo/order writes and httpOnly upload binding

| Change | Files | Verification |
| --- | --- | --- |
| Atomic promo claim + order insert | `src/app/actions.ts` | One parameterized statement now claims `promo_codes`, computes the authoritative discount, adds the promo line to the order snapshot, and inserts the order. A bad or exhausted code creates no order; a colliding order code refunds only a claim that actually happened; duplicate `client_request_id` still redirects to the existing order. |
| Anonymous upload session | `src/lib/upload-session.ts`, `src/app/api/upload/session/route.ts`, `src/lib/upload-token.ts` | A signed 6-hour httpOnly cookie is issued on demand and included in the upload token signature. Tokens from another browser or account no longer pass init/finalize. New upload codes carry a session tag; untagged legacy codes remain valid only for logged-in customers. |
| Browser upload flow | `src/lib/upload-client.ts`, `src/components/OrderForm.tsx`, `src/components/FileLibrary.tsx`, `src/app/order/page.tsx`, `src/app/portal/files/page.tsx` | The browser asks `/api/upload/session` for a scoped token with same-origin credentials; no token or session is rendered into the page or stored in JS. Order submission verifies the session tag for reference files too. |
| Cache bump and tests | `public/sw.js`, `DESIGN.md`, `tests/upload-session.test.ts`, `tests/platform-hardening.test.ts` | `intorma-v47`; typecheck clean, 114 unit tests pass, production build succeeds; Web CI 46423637751/46423645886 green, production `sw.js` serves `intorma-v47`, canonical metadata still `in-torma.vercel.app`, smoke 15/15, a11y 8/8. |

No schema, migration, seed, production DB write, live WhatsApp send, or secret change was made.
The new route uses the existing rate limiter and never returns cookie contents to the browser.

### Phase 2a — grouped navigation and owner console connection map

| Change | Files | Verification |
| --- | --- | --- |
| One information architecture for every device | `src/lib/admin-tabs.ts`, `src/components/AdminNavGroups.tsx`, `src/components/AdminMenu.tsx`, `src/components/AdminShell.tsx`, `src/components/AdminBottomNav.tsx` | The twelve admin destinations keep their routes, permissions, and shortcut order, but are grouped as Operasional / Pertumbuhan / Pengelolaan. Desktop shows four primary links plus one Menu popover; mobile shows the same four links plus the same grouped sheet. No horizontal scrolling or flat dumping ground remains. |
| Owner logo in navigation | `src/components/DevLogo.tsx`, `src/components/AdminNavGroups.tsx`, `src/components/AdminBottomNav.tsx` | The owner console entry no longer renders the terminal icon or the `intorma.dev` text. Both the desktop menu and the mobile sheet use the supplied logo asset with one accessible reading; active state is shown by the container only. |
| Storefront header consolidation | `src/components/TopBar.tsx`, `src/components/MobileNav.tsx` | Four primary links stay visible on desktop; account, help, install, and admin entry move into one keyboard-accessible menu available at every width. "Hitung cetak" is now reachable from the menu on mobile too. |
| Clear owner console | `src/app/admin/dev/page.tsx`, `src/components/DevConsole.tsx` | A server-rendered connection map explains the flow Pelanggan → in.torma → layanan → console and shows six real integration states with public links and missing-config hints. Status comes from environment only; the console adds no DB query, no polling, and no secret to the client. Only the logo is the wordmark reading. |
| Cache bump and tests | `public/sw.js`, `DESIGN.md`, `tests/nav-ux.test.ts` | `intorma-v49`; typecheck clean, 119 unit tests pass, production build succeeds, local browser check shows 4 header links, working focus-trapped menu with Escape restore, and no horizontal overflow; Web CI 46426220456/46426227446 green, production `sw.js` serves `intorma-v49`, canonical metadata still `in-torma.vercel.app`, smoke 15/15, a11y 8/8. |

No schema, migration, seed, production DB write, live WhatsApp send, or secret change was made.

### Phase 2b — stable order inspection sheet

| Change | Files | Verification |
| --- | --- | --- |
| Full-height inspection drawer | `src/components/OrderInspection.tsx`, `src/components/MobileSheet.tsx` | The right-side inspection sheet now uses the full viewport height at every width instead of `92dvh`, so the clipped black strip at the bottom is gone. The scrollable body keeps safe-area padding and the swipe handle remains available. |
| Predictable initial focus | `src/components/OrderInspection.tsx` | The dialog focuses its close button instead of the first hidden status radio, so opening an inspection no longer jumps the body scroll position. Escape, focus trap, and restore focus still come from `MobileSheet`. |
| Visible checkbox targets | `src/components/OrderEditor.tsx` | The payment and WhatsApp checkboxes now cover their whole tile with a transparent native input, so the focus ring is visible on the tile and clicking the label cannot leave focus on a clipped control. The existing `Kabari klien lewat WhatsApp` message is unchanged. |
| Cache bump and tests | `public/sw.js`, `DESIGN.md`, `tests/order-inspection.test.ts` | `intorma-v50`; typecheck clean, 121 unit tests pass, production build succeeds, local browser check shows full-height drawer, initial focus on close, body scroll 0, and checked-accent styling after toggling WhatsApp. Deployed as `034c067` with Web CI 46428137955/46428145400 green, production `sw.js` serving `intorma-v50`, canonical `in-torma.vercel.app`, smoke 15/15, and a11y 8/8. |

No schema, migration, seed, production DB write, live WhatsApp send, or secret change was made.

### Phase 2c — one file destination, Arial type ladder, semantic statuses

| Change | Files | Verification |
| --- | --- | --- |
| One destination for print files | `src/components/OrderForm.tsx`, `src/lib/drive-links.ts`, `src/lib/upload-client.ts`, `src/app/api/drive/index-link/route.ts`, `src/lib/drive.ts`, `src/app/actions.ts` | Upload and pasted links now promise the same folder sharing outcome. A Google Drive link is registered as a Drive shortcut when the studio account can read it; any other provider is indexed as a `.txt` file containing the URL. Indexing is rate-limited, session-bound, and runs at submit; changing the link clears the indexed state. No DB schema or order payload changed. |
| Arial + one type ladder | `src/app/layout.tsx`, `src/app/globals.css`, `tailwind.config.ts` | The app shell loads Arial to match the supplied wordmark; Instrument Sans is no longer loaded. All font sizes come from `--fs-*` / Tailwind `fontSize` tokens (11/12/14/16/18/20/24/30), and ad-hoc `text-[px]` utilities are gone. Inputs remain 16px on mobile and touch targets remain 48px. |
| Semantic status tones | `src/lib/status.ts`, `DESIGN.md` | menunggu=amber, dikerjakan=blue, revisi=violet, selesai=green, batal=red; each has a darker print-safe variant. Every badge/dot/stepper still reads from `STATUS_META`. |
| Cache bump and tests | `public/sw.js`, `DESIGN.md`, `tests/file-input.test.ts`, `tests/design-system.test.ts` | `intorma-v51`; typecheck clean, 127 unit tests pass, production build succeeds, local browser shows Arial 16px body, 14px buttons, 20px fieldset legend, the unified file copy, and the pending-link status. Deployed as `daa12f6` with Web CI 46430838876/46430846589 green and production `sw.js` serving `intorma-v51`. Production smoke/a11y for this cache are covered by the final Phase 2d verification pass. |

No schema, migration, seed, production DB write, live WhatsApp send, or secret change was made.

### Phase 2d — first-visit age confirmation and comfort view

| Change | Files | Verification |
| --- | --- | --- |
| Age confirmation | `src/app/layout.tsx`, `src/components/AgeGate.tsx`, `src/lib/comfort.ts` | The server reads the `intorma_age_choice` cookie before rendering the shell, so the first visit shows a single modal with two large choices and returning visitors see no flash. The 40+ choice stores only a `standard`/`comfort` preference — no birth date or personal data. Focus starts on the first button, Tab is trapped, Escape selects standard, and body scroll is restored after a choice. |
| Monochrome comfort view | `src/app/globals.css`, `DESIGN.md` | `html[data-comfort="1"]` raises the type ladder (body 18px, small text 16px), buttons and fields to 56px, darkens secondary text, and grows top/bottom bars. Status hues are untouched and print styles reset the type scale. |
| Toggle everywhere | `src/components/TopBar.tsx`, `src/components/MobileNav.tsx`, `src/components/Chrome.tsx`, `src/components/ComfortToggle.tsx` | The same accessible toggle is available in the desktop header, mobile menu, and footer with `aria-pressed`, so the choice can be reversed without clearing data. |
| Cache bump and tests | `public/sw.js`, `tests/age-gate.test.ts` | `intorma-v52`; typecheck clean, 132 unit tests pass, production build succeeds, local browser confirms the modal, first focus, cookie persistence, Arial 18px body in comfort mode, 56px targets, scroll restoration, and no modal on reload. Deployed as `4cc7158` with Web CI 46433147364/46433155782 green, production `sw.js` serving `intorma-v52`, canonical `in-torma.vercel.app`, smoke 15/15, and a11y 8/8 with 0 minor violations. |

No schema, migration, seed, production DB write, live WhatsApp send, or secret change was made.

### Phase 2e — design package awareness

| Change | Files | Verification |
| --- | --- | --- |
| Early package explanation | `src/components/OrderForm.tsx`, `DESIGN.md` | A blue monochrome callout appears as soon as a design service is selected, before option configuration. It derives package labels, descriptions, and price deltas from the selected service's `paket` option group, so no package amount is hardcoded. Copy covers concept/revision/posting coverage and warns that larger packages cost more while still being changeable before checkout. |
| Explicit acknowledgment | `src/components/OrderForm.tsx`, `src/app/actions.ts` | A 48px `design_ack` checkbox is required for design services, saved/restored with the draft, reset on service change, and submitted through desktop, mobile, and Ctrl/Cmd+Enter paths. The server rechecks the acknowledgment before pricing and order creation, so bypassing the client cannot skip it. |
| Tests | `tests/package-awareness.test.ts` | Dynamic package data, no hardcoded amounts, acknowledgment UI/field/draft behavior, and server validation are covered. Typecheck clean, 139 unit tests pass, production build succeeds. Local browser confirms the callout with real package rows and the required checkbox. Deployed as `c34290d` with Web CI 46441299913/46441308788 green, production page showing the notice, `sw.js` serving `intorma-v53`, smoke 15/15, and a11y 8/8. |

No schema, migration, seed, production DB write, live WhatsApp send, or secret change was made.

### Phase 2f — owner console and app icons

| Change | Files | Verification |
| --- | --- | --- |
| More OpenCode read views | `src/app/api/admin/opencode/route.ts`, `src/lib/opencode-gateway.ts` | Owner-only guarded GET now exposes allowlisted `agents`, `providers`, `plugins`, `location`, `stats`, and `server` views alongside status/sessions/messages. Upstream bodies are parsed, normalized, bounded, and sanitized; raw paths, URLs, keys, and secrets never reach the browser. POST dispatch, rate limits, and metadata-only audit are unchanged; no prompt/reply or tool output is stored in the app database. |
| Console UX | `src/app/admin/dev/page.tsx`, `src/components/DevConsole.tsx`, `public/brand/opencode.svg` | Four ARIA tabs (Ringkasan, Sesi, Agen/Model, Percakapan), connected counts, quick actions, setup guidance for unconfigured state, real sessions/model list/composer, supplied `intorma.dev` wordmark as the only reading, and the official OpenCode logo asset. All targets are 48px, inputs remain 16px, Arial is used, and `#koneksi` appears once in the console. |
| App icons | `public/icons/*`, `public/brand/app-logo*`, `src-tauri/icons/*`, `android/app/src/main/res/mipmap-*`, `public/manifest.webmanifest`, `src/app/layout.tsx` | The logo supplied for EXE/MSI/APK now generates PWA, Tauri, ico, and Android launcher/mipmap assets. Manifest and metadata icon URLs are version-bumped, and the service worker cache moves to `intorma-v53`. |
| Tests and local check | `tests/dev-console-expanded.test.ts`, `public/sw.js` | Allowlisted views, safe normalization, no raw forwarding, no chat DB writes, accessible tabs, logos, 48px targets, and no mocks are covered. Typecheck clean, 139 unit tests pass, production build succeeds. Local browser confirms the package callout and console tabs with ArrowRight focus/panel changes; 503 unconfigured state renders useful guidance. Deployed as `c34290d` with Web CI 46441299913/46441308788 green, production `sw.js` serving `intorma-v53`, `/admin/dev` redirecting unauthenticated visitors to login, dev gateway still 401, smoke 15/15, and a11y 8/8. |

No schema, migration, seed, production DB write, live WhatsApp send, or secret change was made.

### Phase 2g — GSAP motion system

| Change | Files | Verification |
| --- | --- | --- |
| One client motion layer | `src/lib/motion.ts`, `src/components/MotionEffects.tsx`, `src/app/layout.tsx` | `gsap@3.15.1` registers only CustomEase, ScrollTrigger, ScrollToPlugin, SplitText, DrawSVGPlugin, MotionPathPlugin, Flip, and Observer. ScrollSmoother, drag/inertia, physics, scramble, MotionPathHelper, and dev tools are intentionally omitted. All timelines live in one client component, wait for streamed `[data-motion]` content via `MutationObserver`, and are reverted with `gsap.matchMedia()` on route change or reduced-motion change. No window access during SSR. |
| Homepage choreography | `src/app/page.tsx`, `src/components/HeroMotionArt.tsx`, `src/app/globals.css` | Hero headline reveals per word with SplitText masking and `aria: "auto"`; hero copy/buttons stagger; decorative SVG lines draw and a dot follows MotionPath; precise pointers add restrained parallax and magnetic CTA movement; sections/cards reveal on scroll; the existing real catalog counts in "Menampilkan X dari Y layanan" animate from the server-rendered value and restore the exact original text. A real `#layanan` anchor uses ScrollTo and keeps a 48px target. GSAP takes over the CSS scroll-driven fallback through a scoped `gsap-motion` class so reveals never stack. No component reads secrets and no field is mutated. |
| Console panel transition | `src/components/DevConsole.tsx` | Tab clicks and ArrowRight/ArrowLeft/Home/End use one `activateTab()` helper. Flip animates the panel container height and the active panel fades in; ARIA tabs, focus movement, session selection, and all 48px targets stay unchanged. |
| Cache bump and tests | `public/sw.js`, `DESIGN.md`, `tests/motion.test.ts` | `intorma-v54`; typecheck clean, 170 unit tests pass, production build succeeds. Local browser confirms SplitText words/masks, non-empty SVG `stroke-dasharray`, orbit transform, counters returning to real server values, ScrollTo hash updates, scroll reveals, no GSAP target warnings, and no new console errors beyond the known report-only CSP notice. Deploy/CI/production smoke results will be recorded in the final verification pass. |

No schema, migration, seed, production DB write, live WhatsApp send, or secret change was made.

---

## 9. Open questions / decisions needed

1. `operator` intentionally keeps price/payment/service-edit permissions for production
   continuity, but cannot manage accounts, change payment settings, delete orders, or
   delete services. Revisit if separate finance/catalog roles should be enforced.
2. ~~Which channel should customer password reset use?~~ **Decided:** WhatsApp OTP via the
   already-active Fonnte provider; no new email vendor is needed.
3. Is the public “Pesanan terbaru” section still wanted after anonymization? If it adds no
   value, remove it instead of showing service/status only.
4. ~~Should analytics revenue use `orders.price` (canonical order value) or `payments`
   (cash collected)? Pick one before Phase 7.~~ **Decided:** canonical revenue source is
   `orders.price`; `payments` is used only for gateway status and settlement snapshots.
5. The additive F-03 migration was explicitly approved and applied. Future structural
   changes still wait for explicit approval; F-04 now has dry-run/plan baseline, checksum
   verification, and 7 down-migration records, but applying a rollback still needs approval.

---

## 10. Blocked / external dependencies

- Strict CSP enforcement: Vercel Production strips the CSP request header, so Next.js cannot
  auto-nonce framework scripts there. Keep report-only until upstream/platform behavior changes.
- Requested dotted alias `in.torma.vercel.app` could not be assigned: Vercel reports that
  `*.torma.vercel.app` is reserved for another account. The closest available project alias,
  `in-torma.vercel.app`, was added to the project and verified public with `intorma-v42`. It is
  the new canonical URL; `intorma-psi.vercel.app` stays active for compatibility. If namespace
  ownership is later transferred, switch `SITE_URL` back to the dotted form deliberately.
- The `intorma.dev` console is feature-complete in code but needs `OPENCODE_BASE_URL` and one of
  the server-only OpenCode secrets configured before it can dispatch to a real local daemon.
- Physical Android testing (back button, notch, camera, PWA install).
- OV/EV code-signing certificate for Windows SmartScreen.
- Production confirmation of DB admin login after `ADMIN_PASSWORD_ENABLED=0`.
- Any migration/seed/Fonnte setup requires explicit safe approval.
- No email provider is needed; password reset already uses Fonnte WhatsApp OTP.
- `npm audit` reports a high advisory in PostCSS bundled by Next 15; the only offered fix is
  a breaking Next 16 upgrade. The existing stack is preserved deliberately; monitor and
  schedule a separate major-version migration with full regression tests.

---

## 11. Current state & next exact steps

Current module: **Phase 2e/2f — design package awareness, OpenCode owner console, and app icons** is
deployed and verified with commit `c34290d`, Web CI 46441299913/46441308788 green on both branches,
production cache `intorma-v53`, canonical `in-torma.vercel.app`, smoke 15/15, and a11y 8/8. Typecheck,
139 unit tests, production build, local browser package callout, and console tab/keyboard checks are
green. Phase 2d (**first-visit age confirmation and comfort view**) is deployed as `4cc7158` with Web CI 46433147364/46433155782 green,
production cache `intorma-v52`, canonical `in-torma.vercel.app`, smoke 15/15, and a11y 8/8. Phase 2c
(**one file destination, Arial type ladder, semantic statuses**) is deployed as `daa12f6` with Web CI
46430838876/46430846589 green and production cache `intorma-v51`. Phase 2b (**stable order inspection sheet**) is deployed and verified with commit
`034c067`, Web CI 46428137955/46428145400 green on both branches, production cache `intorma-v50`,
canonical `in-torma.vercel.app`, smoke 15/15, and a11y 8/8. Phase 2a (`aa62836`) is deployed and verified
with Web CI 46426220456/46426227446 green, production
cache `intorma-v49`, canonical `in-torma.vercel.app`, smoke 15/15, and a11y 8/8. Phase 1z
(`500947c`) is deployed and verified with Web CI 46423637751/46423645886 green, production cache
`intorma-v47`, canonical `in-torma.vercel.app`, smoke 15/15, and a11y 8/8. Phase 1y
(`35bdc6e`) is deployed and verified with Web CI green on both branches, production cache
`intorma-v46`, canonical `in-torma.vercel.app`, and smoke 15/15. Phase 1x (`a704ae3`) is deployed
and verified with Web CI green on both branches, production cache `intorma-v45`, canonical
`in-torma.vercel.app`, and smoke 15/15. Phase 1w
(`373b51c`/`43e8d27`) is deployed and verified with Web CI green on both branches, production cache
`intorma-v44`, canonical `in-torma.vercel.app`, and smoke 15/15. Phase 1v (`273700f`) is deployed
and verified with Web CI green on both branches, production cache `intorma-v43`, browser-checked fixed
nav/action bar, and smoke 15/15. Phase 1u (`5e16d8a`/`cbb92ce`) is likewise deployed with the
canonical `in-torma.vercel.app` URL and owner-only `intorma.dev` console. Phase 1t (`c21947d`)
remains verified at `intorma-v41`; Phase 1s (`522f9ca`) passed 72 unit tests and Web CI; Phase 1r
(`405c4d0`) is verified at `intorma-v40`. Phase 1q (`1ec722c`) passed typecheck, 68 unit tests,
build, YAML validation, safety-guard checks, and Web CI on both branches. Phase 1p remains verified
with 61 unit tests, 13-page axe checks, real browser drag/filter checks, smoke 12/12, and production
`intorma-v39`. F-04 baseline (`bdd9429`) is complete with 7 migrations registered and 0 drift.

Completed modules in this phase:
1. Public PII removal (`d0b053e`, deployed and verified).
2. Input/upload/lookup/export hardening (`24a3930`, deployed and verified).
3. Unit tests + web CI (`b6be682`, deployed and verified).
4. Admin RBAC + actor attribution (`8252529`, deployed and verified; docs `7558d62`).
5. Customer token version + password change + logout-all-devices (`27435f1`, deployed and verified; docs `0fdefe5`).
6. Explicit audit actors + payment reversal/conflict handling (`c53bbf8`, deployed and verified).
7. Centralized promo discount + eligibility helpers (`22e052e`, deployed and verified).
8. Versioned migration runner tooling (`edd959a`, deployed and verified; no DB writes).
9. Structured data + canonical URLs (`e4620ae`, deployed and verified).
10. CSP report-only + axe automation (`2bcc146`, deployed and verified).
11. Payment reversal review queue (`96c40db`, deployed and verified).
12. F-04 logical backup + migration baseline (`bdd9429`; 7 applied, 0 drift).
13. Nonce-based strict CSP candidate in report-only mode (`d334574`, deployed and verified).
14. Nonce propagation fix for external scripts (`123620c`, deployed; ineffective on Vercel
    Production due to CDN header stripping).
15. Fonnte WhatsApp OTP password reset (`76f683e`, deployed and verified).
16. F-18 analytics source audit: all revenue sums read `orders`, not `payments`.
17. CI a11y with ephemeral Postgres and authenticated pages (`f1c4404`, Web CI success).
18. Responsive rotary time picker (`3a43fd7`, deployed and verified).
19. Interactive operations kanban (`14f320d`, deployed and verified at `intorma-v39`).
20. Scheduled encrypted backups + restore drill (`1ec722c`, Web CI verified on both branches).
21. Promo impact + customer-retention cohorts (`405c4d0`, deployed and verified at `intorma-v40`).
22. Guarded migration rollback records (`522f9ca`, Web CI verified on both branches).
23. Admin WhatsApp outbox visibility and controls (`c21947d`, deployed and verified at `intorma-v41`).
24. Canonical domain, download UX restoration, and owner-only `intorma.dev` console (Phase 1u,
    commits `5e16d8a`/`cbb92ce`; Web CI green on both branches, canonical `in-torma.vercel.app`,
    smoke 15/15).
25. Fixed mobile chrome and WebKit parity (Phase 1v, commit `273700f`, deployed and verified at
    `intorma-v43` with smoke 15/15).
26. Operational hardening: server-side status state machine, admin page RBAC, review eligibility,
    upload limits, durable WhatsApp outbox, SEO/rate-limit details (Phase 1w, commits `373b51c`/
    `43e8d27`, deployed and verified at `intorma-v44` with smoke 15/15).
27. Session-based chat at `intorma.dev`: real OpenCode session list/history, stable message keys,
    session titles from prompts, response hygiene, and one mobile-first composer (Phase 1x, commit
    `a704ae3`, deployed and verified at `intorma-v45` with smoke 15/15).
28. Reorder reminder control in Pengaturan, backed by audited `reorder_enabled` writes (Phase 1y,
    commit `35bdc6e`, deployed and verified at `intorma-v46` with smoke 15/15).
29. Atomic promo claim + order insert, plus httpOnly session-bound uploads and session-tagged upload
    codes (Phase 1z, commit `500947c`, deployed and verified at `intorma-v47` with smoke 15/15).
30. Grouped admin/storefront navigation, a server-computed owner connection map, and the supplied
    owner logo in navigation (Phase 2a, commit `aa62836`, deployed and verified at `intorma-v49`
    with smoke 15/15).
31. Full-height order inspection, top-focused close control, and visible checkbox focus targets
    (Phase 2b, commit `034c067`, deployed and verified at `intorma-v50` with smoke 15/15).
32. One folder-sharing destination for uploaded and pasted print files, Arial with a single type
    ladder, and semantic status colors (Phase 2c, commit `daa12f6`, deployed at `intorma-v51`).
33. First-visit age confirmation with a monochrome comfort view for visitors aged 40+ (Phase 2d,
    commit `4cc7158`, deployed and verified at `intorma-v52` with smoke 15/15).
34. Early design-package explanation with dynamic package rows and server-validated acknowledgment
    (Phase 2e, commit `c34290d`, deployed and verified at `intorma-v53` with smoke 15/15).
35. Guarded OpenCode owner console with more read-only gateway views, tabs, real logos, and supplied
    EXE/MSI/APK icons (Phase 2f, commit `c34290d`, deployed and verified at `intorma-v53`).

Next exact steps:
1. ~~Commit Phase 1u, push both branches with explicit refspecs, and confirm Web CI is green.~~
   Done: commits `5e16d8a` and `cbb92ce`; all four Web CI runs succeeded.
2. ~~Confirm the Vercel production alias and run production smoke.~~ Done: `in-torma.vercel.app`
   is public, canonical, and smoke is 15/15; `intorma-psi.vercel.app` remains active.
3. ~~Push Phase 1v, confirm Web CI, deployment, `intorma-v43`, and rerun production smoke.~~ Done:
   commit `273700f`, Web CI 46410710831/46410718347 green, `sw.js` serves `intorma-v43`, smoke
   15/15, canonical metadata still `in-torma.vercel.app`.
4. ~~Push Phase 1w, confirm Web CI, deployment, `intorma-v44`, and rerun production smoke.~~ Done:
   commits `373b51c`/`43e8d27`, Web CI 46417904844/46417912725 green, `sw.js` serves `intorma-v44`,
   canonical metadata still `in-torma.vercel.app`, smoke 15/15. The earlier 373b51c CI failure was
   an environment-dependent test assertion, fixed by `43e8d27` without application changes.
5. ~~Push Phase 1x, confirm Web CI, deployment, `intorma-v45`, and rerun production smoke.~~ Done:
   commit `a704ae3`, Web CI 46420244162/46420251133 green, `sw.js` serves `intorma-v45`, canonical
   metadata still `in-torma.vercel.app`, smoke 15/15.
6. ~~Push Phase 1y, confirm Web CI, deployment, `intorma-v46`, and rerun production smoke.~~ Done:
   commit `35bdc6e`, Web CI 46421263284/46421270062 green, `sw.js` serves `intorma-v46`, canonical
   metadata still `in-torma.vercel.app`, smoke 15/15.
7. ~~Push Phase 1z to both branches, confirm Web CI, deployment, `intorma-v47` in production `sw.js`,
   and rerun production smoke; then record the verification in this document.~~ Done: commit
   `500947c`, Web CI 46423637751/46423645886 green, `sw.js` serves `intorma-v47`, canonical metadata
   still `in-torma.vercel.app`, smoke 15/15, a11y 8/8.
8. ~~Push Phase 2a to both branches, confirm Web CI, deployment, `intorma-v49` in production `sw.js`,
   and rerun production smoke; then record the verification in this document.~~ Done: commit
   `aa62836`, Web CI 46426220456/46426227446 green, `sw.js` serves `intorma-v49`, canonical metadata
   still `in-torma.vercel.app`, smoke 15/15, a11y 8/8.
9. ~~Push Phase 2b to both branches, confirm Web CI, deployment, `intorma-v50` in production `sw.js`,
   and rerun production smoke; then record the verification in this document.~~ Done: commit
   `034c067`, Web CI 46428137955/46428145400 green, `sw.js` serves `intorma-v50`, canonical metadata
   still `in-torma.vercel.app`, smoke 15/15, a11y 8/8.
10. ~~Push Phase 2c to both branches, confirm Web CI, deployment, `intorma-v51` in production
    `sw.js`, and rerun production smoke; then record the verification in this document.~~ Done:
    commit `daa12f6`, Web CI 46430838876/46430846589 green, `sw.js` serves `intorma-v51`, canonical
    metadata still `in-torma.vercel.app`.
11. ~~Push Phase 2d to both branches, confirm Web CI, deployment, `intorma-v52` in production
    `sw.js`, and rerun production smoke/a11y; then record the verification in this document.~~ Done:
    commit `4cc7158`, Web CI 46433147364/46433155782 green, `sw.js` serves `intorma-v52`, canonical
    metadata still `in-torma.vercel.app`, smoke 15/15, a11y 8/8.
12. ~~Push Phase 2e/2f to both branches, confirm Web CI, deployment, `intorma-v53` in production
    `sw.js`, and rerun production smoke/a11y; then record the verification in this document.~~ Done:
    commit `c34290d`, Web CI 46441299913/46441308788 green, `sw.js` serves `intorma-v53`, canonical
    metadata still `in-torma.vercel.app`, smoke 15/15, a11y 8/8.
13. Configure `PROD_DATABASE_URL` and `BACKUP_PASSPHRASE` repository secrets and confirm one
    scheduled encrypted artifact.
14. After explicit approval and a fresh backup, test one `db:migrate:rollback` on a disposable Neon
    branch; never run it directly on production.
15. Keep strict CSP in report-only mode; revisit enforcement only after Next.js/Vercel support
    per-request nonces for framework scripts on production, or after a separately tested Next 16
    migration.
16. Configure server-only OpenCode env vars on the app host and start the daemon on loopback before
    using `/admin/dev`; never expose the daemon or paste its secret into chat.
17. Complete physical Android checks (back button, notch, camera, PWA install) and arrange an
    OV/EV certificate for the Windows installer.
18. Test the Fonnte OTP flow end-to-end only with an explicitly approved test recipient.
19. Remaining master-prompt gaps: real-browser contrast/Lighthouse CI and server-only OpenCode env
    vars.

---

## Fase 3-4: Chat & pusat notifikasi (implementasi)

Sumber: `INTORMA_MASTER_STACK_CHAT_NOTIFICATIONS.md`. Semua perubahan bersifat aditif;
tidak ada URL, akun, data, izin, atau kontrak API lama yang diubah.

### Keputusan arsitektur

1. **Realtime tidak memakai Ably/WebSocket.** Aturan `§0.1.11` melarang memindahkan koneksi
   realtime ke Home Server 8 GB, dan menambah layanan pihak ketiga berarti biaya + satu titik
   gagal baru. Dipakai *polling adaptif* ke `/api/chat` (berhenti saat tab tidak terlihat,
   melambat saat tanpa aktivitas) — cukup untuk chat layanan cetak, tanpa koneksi persisten
   ke Neon HTTP.
2. **Otorisasi, bukan id dari klien.** Identitas selalu dibaca dari cookie sesi lewat
   `currentChatActor()`. Keanggotaan percakapan diperiksa **di dalam klausa `where`** setiap
   statement, bukan sebagai langkah terpisah yang bisa terlewat.
3. **Idempotensi kirim.** `client_request_id` (UUID) + unique index parsial membuat kirim ulang
   saat jaringan putus tidak menghasilkan pesan ganda.

### Berkas baru

| Berkas | Isi |
| --- | --- |
| `db/migrations/2026-12-03-chat-notifications.sql` | `conversations`, `conversation_participants`, `messages`, `app_notifications`, `notification_preferences`; kolom `web_push_subscriptions.customer_id` + `last_seen_at` + check kepemilikan |
| `db/migrations/2026-12-03-chat-notifications.down.sql` | Rollback lengkap berurutan terbalik |
| `src/lib/chat.ts` | Aturan murni: validasi pesan, kunci percakapan, unread, presence, linkify aman |
| `src/lib/notification-center.ts` | Kategori, preferensi push, href internal, dedupe, badge |
| `src/lib/chat-store.ts` | Akses data chat (semua query memuat keanggotaan) |
| `src/lib/notification-store.ts` | Akses data pusat notifikasi & preferensi |
| `src/lib/chat-command.ts` | Orkestrasi: sesi nyata, kirim pesan, fan-out notifikasi + push |
| `src/app/api/chat/route.ts` | Polling pesan/notifikasi + kirim pesan (rate limited) |
| `src/app/api/push/subscription/route.ts` | Langganan push pelanggan |
| `tests/chat.test.ts`, `tests/notification-center.test.ts` | 17 unit test aturan murni |
| `scripts/test-data-layer.mjs` | 35 asersi terhadap Postgres sungguhan (PGlite) |

### Bug nyata yang tertangkap uji basis data

Uji lapisan data menemukan dua bug yang **tidak terdeteksi `tsc`**:

1. **Cast parameter.** Kolom `conversation_id` bertipe `bigint` dan `participant_kind` bertipe
   `text`. Tanpa cast eksplisit, Postgres menebak tipe parameter berbeda per posisi dan query
   gagal dengan `bigint versus text`. Diperbaiki dengan `$n::bigint` / `$n::text` di semua
   statement yang menyentuh tabel percakapan.
2. **Visibilitas CTE.** Statement `WITH ... INSERT ... ` yang membaca ulang baris barunya dengan
   `select ... from messages where id in (select id from inserted)` mengembalikan **0 baris** —
   satu statement tidak melihat baris yang di-insert-nya sendiri. Sudah benar bahwa anggota
   tidak bisa mengirim; yang salah adalah cara membaca baris hasil. Diperbaiki dengan membaca
   langsung dari CTE `inserted`.

Ditambah satu **celah akses** pada `partnerOf`: tanpa memeriksa keanggotaan, siapa pun yang
mengetahui id percakapan dapat memperoleh identitas lawan bicara. Kini klausa keanggotaan ikut
diperiksa dan hal ini diuji secara eksplisit.

### Verifikasi Fase 3 (dijalankan lokal)

- `npm run typecheck` → bersih.
- `npm run test:unit` → 204 lulus, 0 gagal (187 lama + 17 baru).
- `npm run test:data-layer` → 35 lulus, 0 gagal (skema + seluruh migrasi di Postgres nyata).
- `npm run build` → sukses; `/api/chat` dan `/api/push/subscription` muncul sebagai route dinamis.
- Audit migrasi: aditif murni, idempoten, dan punya pasangan `.down.sql`.

### Batasan verifikasi (jujur)

Belum dijalankan di mesin ini karena lingkungan tidak menyediakannya: `npm run test:a11y` dan
`npm run test:smoke` (butuh `.env.local` + sesi admin) — keduanya berjalan di CI/`web-ci.yml`
pada Postgres sementara. Migration **belum** diterapkan ke database Neon mana pun; itu menunggu
persetujuan.

---

## Fase 4: UI chat (implementasi)

Rute yang dipakai (dipilih setelah audit: `/akun/*` adalah namespace akun pelanggan yang
sudah ada di navigasi, sedangkan `app/akun` belum punya halaman pesan):

| Rute | Isi | Akses |
| --- | --- | --- |
| `/akun/pesan` | daftar percakapan pelanggan | sesi pelanggan |
| `/akun/pesan/[id]` | utas percakapan pelanggan | sesi pelanggan + `isMember` |
| `/akun/notifikasi` | pengaturan push + preferensi + daftar percakapan | sesi pelanggan |
| `/admin/pesan` | daftar percakapan admin | `TAB_PERMISSIONS.messages` = `orders.update` |
| `/admin/pesan/[id]` | utas percakapan admin | sama + `isMember` |

Berkas baru:

- `src/components/ChatThread.tsx`: utas + composer. Polling adaptif 4 detik saat aktif, 15 detik
  setelah 60 detik diam, berhenti total saat `document.visibilityState !== "visible"`. Tidak ada
  WebSocket atau koneksi persisten (lihat butir §0.1.11 di dokumen induk).
- `src/components/ChatConversationList.tsx`: server component murni, nol JavaScript klien.
- `src/components/NotificationBell.tsx`: lonceng + panel, memakai endpoint `/api/chat` yang sama
  sehingga hanya ada satu jalur polling. Escape menutup panel dan mengembalikan fokus ke tombol.
- `src/components/CustomerNotificationSettings.tsx`: toggle push perangkat dan preferensi kategori.
- `src/components/StartConversationButton.tsx` + `src/app/chat-actions.ts`: server action untuk
  membuka percakapan. Identitas selalu dari sesi; satu-satunya id dari klien adalah
  `customerId` pada `startAdminConversation`, dan hanya setelah `requireAdminPermission`.
- `tests/chat-pages.test.ts`: 6 test kontrak (guard sesi, verifikasi keanggotaan, tidak ada
  identitas dari klien, izin tab = izin halaman, tidak ada `dangerouslySetInnerHTML`, polling
  berhenti saat tab tersembunyi).

Bug yang ditemukan dan diperbaiki pada fase ini:

1. **Klik notifikasi pelanggan tidak pernah sampai.** `public/sw.js` menolak setiap path di luar
   `/admin`, sehingga notifikasi balasan admin untuk pelanggan jatuh ke `/admin`. Diperbaiki
   dengan allowlist eksplisit `/akun/pesan`. Test `push-notifications.test.ts` semula mengunci
   perilaku lama; test tersebut diperbarui agar mengunci allowlist yang benar, bukan celahnya.
2. **Halaman chat berpotensi tersimpan service worker.** `/akun/` belum ada di daftar
   `no-cache` `sw.js`, padahal isinya data pribadi per pelanggan. Ditambahkan.
3. **Ukuran font ad-hoc.** Lencana lonceng memakai `text-[10px]`, ditolak test design-system dan
   aturan design-system. Diganti token `text-2xs`.
4. **Izin tab dan izin halaman berbeda sumbernya.** Tab `messages` didefinisikan dengan literal
   `"orders.update"` sementara guard halaman memakai string yang sama; keduanya kini membaca
   `TAB_PERMISSIONS.messages` agar tidak bisa menyimpang.

Verifikasi Fase 4 (dijalankan lokal):

- `npm run typecheck` bersih.
- `npm run test:unit` 210/210 lulus (sebelumnya 204; +6 test kontrak halaman chat).
- `npm run test:data-layer` 35/35 lulus.
- `npm run build` sukses; keempat rute chat terdaftar sebagai rute dinamis.
- Render nyata komponen ke HTML: 12/12 cek lulus, termasuk escaping `<script>` menjadi
  `&lt;script&gt;` dan `rel="noopener noreferrer nofollow"` pada tautan pesan.
- Server produksi lokal (`next start`): `/admin/pesan` dan `/admin/pesan/7` mengalihkan 307 ke
  `/admin/login`; `/api/chat` mengembalikan 401; `/akun/pesan`, `/akun/pesan/7`, dan
  `/akun/notifikasi` mengirim `<meta http-equiv="refresh" content="1;url=/masuk">` karena
  pengalihan halaman Next.js berjalan di klien.

**Belum diverifikasi** (tidak bisa dilakukan di mesin ini, tidak ada `.env.local`, Docker, atau
`psql`): alur kirim/terima pesan sungguhan terhadap Postgres, `npm run test:a11y`, dan
`npm run test:smoke`. Ketiganya berjalan di CI terhadap `postgres:16` ephemeral.

Catatan terbuka: `@electric-sql/pglite` dipakai `scripts/test-data-layer.mjs` tetapi masih
terpasang dengan `--no-save`. Sebelum CI memakai `npm run test:data-layer`, paket ini harus
dipindah ke `devDependencies` supaya `npm ci` menyediakannya.

## Fase 5-6: Pusat notifikasi, aksesibilitas, dan CI

Fase 5 - pusat notifikasi:

- `/admin/notifikasi` kini **pusat notifikasi**: daftar notifikasi (kategori, waktu relatif,
  tandai-dibaca), metrik antrean WhatsApp, preferensi admin, dan toggle push perangkat.
- Antrean WhatsApp lengkap tidak dihapus, dipindah ke `/admin/notifikasi/wa` dengan tautan
  dua arah. Tab nav `notifications` tetap menunjuk ke pusat notifikasi.
- `src/app/notification-actions.ts`: `markNotificationsReadAction` dan
  `saveAdminNotificationPreferences`. Penerima selalu `Number(admin.id)` dari sesi; tidak ada
  jalur argumen yang bisa menetapkan penerima lain.
- `src/components/NotificationPreferencesForm.tsx`, `src/components/UnreadNotificationList.tsx`.

Fase 6 - aksesibilitas dan performa:

- `scripts/a11y.mjs`: `/admin/notifikasi/wa`, `/admin/pesan`, `/akun/pesan`, dan
  `/akun/notifikasi` ditambahkan ke target audit axe.
- `ChatThread` menghormati `prefers-reduced-motion` secara eksplisit. Aturan CSS global sudah
  mematikan animasi, tetapi `scrollTo({ behavior: "smooth" })` adalah nilai JavaScript yang
  **tidak** tunduk pada CSS tersebut, sehingga preferensi dibaca lewat `matchMedia`.

Bug yang ditemukan pada fase ini:

1. **Utas pelanggan kosong saat dibuka.** Halaman `[id]` pelanggan mengirim
   `initialMessages={[]}`, jadi riwayat baru muncul setelah polling pertama. Sekarang riwayat
   dimuat di server dengan `loadMessages`.
2. **Tinggi utas salah di sisi pelanggan.** `ChatThread` mengurangi `--topbar-offset` padahal
   halaman pelanggan tidak merender TopBar, menyisakan ruang kosong. Ditambahkan prop
   `hasTopBar`, dan halaman pelanggan memakai `100dvh`.
3. **CI tidak pernah menjalankan migrasi apa pun.** `web-ci.yml` hanya menerapkan
   `db/schema.sql`, sementara `web_push_subscriptions`, tabel chat, dan tabel notifikasi hanya
   ada di migrasi. Halaman admin baru akan gagal di CI. CI kini menerapkan seluruh migrasi
   berurutan setelah baseline; urutan itu diverifikasi di PGlite (schema + 10 migrasi, semua OK).
4. **Test baru tidak ikut berjalan.** `test:unit` memakai glob `tests/*.test.ts`, sehingga berkas
   `.test.tsx` diabaikan tanpa peringatan. Berkasnya diganti nama menjadi `.test.ts`.
5. **`@electric-sql/pglite` tidak tercatat.** Kini masuk `devDependencies` (`^0.6.3`) dan
   `npm run test:data-layer` ditambahkan ke CI setelah `npm ci`.

Verifikasi Fase 5-6 (lokal):

- `npm run typecheck` bersih; `npm run test:unit` **216/216** (naik dari 210);
  `npm run test:data-layer` 35/35; `npm run build` sukses dengan
  `/admin/notifikasi`, `/admin/notifikasi/wa`, `/admin/pesan`, `/admin/pesan/[id]`,
  `/akun/pesan`, `/akun/pesan/[id]`, `/akun/notifikasi`.
- Render nyata: 10/10 cek lulus, termasuk judul berisi `<img src=x onerror=...>` ter-escape
  menjadi teks dan tidak ada `<b>` mentah.
- `next start`: `/admin/notifikasi`, `/admin/notifikasi/wa`, `/admin/pesan` -> 307 `/admin/login`;
  `/akun/pesan` dan `/akun/notifikasi` -> meta-refresh `/masuk`.
- Rantai `schema.sql` + 10 migrasi dijalankan berurutan di PGlite: semuanya OK, 25 tabel final
  termasuk `conversations`, `messages`, `app_notifications`, `notification_preferences`.

**Belum diverifikasi**: alur kirim/terima sungguhan, `npm run test:a11y`, `npm run test:smoke`
(butuh Postgres; berjalan di CI). Migrasi belum diterapkan ke database Neon mana pun.

## Fase 7: Urutan deploy yang aman

Kode chat dan pusat notifikasi dipasang **sebelum** migrasi dijalankan ke Neon. Tanpa
pengamanan, `/admin/notifikasi` akan menjadi halaman 500 bagi seluruh admin karena tabel
`app_notifications` belum ada, padahal sebelumnya halaman itu berfungsi sebagai pemantau
antrean WhatsApp. Deploy lebih dulu akan merusak alur kerja harian.

Karena itu kode dibuat tahan terhadap skema yang belum termigrasi:

- `notificationTablesReady()` dan `chatTablesReady()` menjalankan `select 1 from ... limit 0`
  sekali per permintaan; hasil `false` memicu tampilan fallback, bukan 500.
- `/admin/notifikasi` tetap menampilkan metrik dan tautan antrean WhatsApp saat pusat notifikasi
  belum aktif, dengan penjelasan singkat.
- `/admin/pesan` menampilkan daftar kosong dengan keterangan; kedua halaman utas mengalihkan
  ke daftarnya; `/akun/pesan` menampilkan `ChatUnavailable`.

Verifikasi (PGlite, tanpa Postgres sungguhan):

- Tanpa migrasi: `notificationTablesReady()` = `false` (fallback aktif).
- Sesudah seluruh migrasi: `true`, lalu buat + baca + hitung unread berhasil (1/1/1).
- Isolasi penerima: notifikasi milik admin 1 tidak terlihat oleh id lain.

Urutan deploy yang disarankan: jalankan `db:migrate:dry-run`, backup, `db:migrate:apply`, baru
deploy. Karena kode sudah tahan skema lama, urutan sebaliknya pun tidak merusak halaman lama.
