# INTORMA — Technical Audit (Phase 0)

**Date:** audit run against working tree on branch `main`, commit `4d01f20`
("fix: halaman baru tahan terhadap skema yang belum termigrasi").
**Scope:** repository, stack, database, auth, API, deployment, PWA, tests, existing chat &
notification features.
**Rules followed:** no destructive change, no schema change, no secret values printed.
`.env.example` was read for variable *names* only; no `.env.local` exists in this checkout.

---

## 1. Executive summary

INTORMA is a **healthy, working production application**, not a prototype. It is a Next.js
App Router storefront + operations console for a design/print studio, deployed on Vercel with
Neon PostgreSQL, Google Drive storage for print files, Fonnte/OpenWA/Meta-Cloud WhatsApp,
and Midtrans QRIS payments.

**Most important finding:** the chat and notification center described in the master
specification **already exist** and are already in production (`2a34b75 feat: chat pelanggan,
pusat notifikasi, dan CI migrasi`). They are implemented against the real schema, with
server-side membership checks, idempotent sends, a notification inbox with dedupe keys, and
Web Push with VAPID. The correct action is therefore **hardening and extension**, not
re-implementation.

**Second most important finding:** the specification's target frontend (Vue 3 + Vite + Bun +
Tailwind 4 + shadcn-vue) **must not be adopted**. The repository deliberately reverted a Vue
experiment (`abf71d2 revert: kembalikan aplikasi ke Next.js sebelum Vite`). §2.1 of the
specification explicitly allows this: *"If the current application uses React ... do not force
a migration."* The specification's design principles are mapped onto the existing React/Tailwind
system instead.

**Baseline verification (measured, this machine, Node v24.18.0, npm 11.16.0):**

| Gate | Command | Result |
| --- | --- | --- |
| Type check | `npx tsc --noEmit --incremental false` | **PASS** (0 errors) |
| Unit tests | `npm run test:unit` | **PASS** — 216/216 |
| Data-layer tests | `npm run test:data-layer` (PGlite, real SQL) | **PASS** — 35/35 |
| Production build | `npm run build` | **PASS** |

The application is deployable at the start of this work.

---

## 2. Current stack (evidence-based)

### 2.1 Framework and tooling

| Item | Actual value | Evidence |
| --- | --- | --- |
| Framework | **Next.js 16.4.6** (App Router), React 19.1.1 | `package.json` |
| Language | TypeScript 5.8, `strict` | `tsconfig.json` |
| Styling | **Tailwind CSS 3.4.17** + CSS custom properties | `tailwind.config.ts`, `src/app/globals.css` |
| Package manager | **npm** (`package-lock.json`, present and current) | repo root |
| Node engine | `>=20.12` | `package.json` |
| Icons | `lucide-react` | `package.json` |
| Animation | `gsap` 3.15.1, isolated in `MotionEffects` / motion guard hooks | `DESIGN.md` §Motion |
| Charts | Hand-built SVG (`DailyChart`), no ECharts | `src/components/DailyChart.tsx` |
| Native wrappers | Capacitor (Android), Tauri (desktop); both load the production URL | `capacitor.config.ts`, `src-tauri/` |
| Lint | **no ESLint config present**; `next lint` is not scripted | `package.json` (no `lint` script, no eslint config) |

Note: `AGENTS.md` still says "Next.js 15"; the installed version is 16.4.6. The
`docs/phase-0-audit.md` note that "Next 16 migration deferred" is stale — the migration has
since happened. This audit records the measured version.

### 2.2 Backend / API architecture

- Server Components for reads, **Server Actions** (`src/app/actions.ts`, ~2,100 lines;
  `chat-actions.ts`; `notification-actions.ts`) for mutations, and **Route Handlers** under
  `src/app/api/**`.
- Data access is **raw SQL over `@neondatabase/serverless`** (HTTP driver in production;
  a `pg` driver (`src/lib/db-local.ts`) is used only when `DATABASE_DRIVER=pg`, i.e. CI).
  **There is no ORM.** The specification's "Drizzle if justified" is therefore *not* adopted:
  adding an ORM would risk every money path for no product value.
- PDF/QR: `pdfkit`, `qrcode`.
- Edge middleware: `src/middleware.ts` — admin cookie signature check, order-code path
  validation, CSP nonce generation.

### 2.3 Authentication and sessions

| Principal | Mechanism | Revocation |
| --- | --- | --- |
| Admin | `admin_accounts` row, scrypt hash, HMAC-signed `int_admin` cookie (id, `token_version`, expiry, nonce); Edge verifies signature, Node re-checks DB + version | `token_version` bump on logout |
| Customer | `customers` row, scrypt hash, HMAC-signed `int_customer` cookie with `token_version`; legacy 3-part cookies still accepted as version 0 | `token_version` bump (password change / logout-all) |
| Order access | Random `orders.access_token`; `hasOrderAccess()` accepts token, owner session, or admin session | n/a |

- `ADMIN_PASSWORD_ENABLED=0` disables the env-password fallback in production.
- Cookies are `httpOnly`, `sameSite: "lax"`, `secure` in production.
- **RBAC exists and is enforced server-side**: `src/lib/permissions.ts` role→permission matrix,
  `requireAdminPermission()`; unknown roles fail closed.
- Rate limiting is **database-backed** (`auth_rate_limits`), so it survives serverless instances
  and fails closed when the store errors.

### 2.4 Database, schema and migrations

- Provider: **Neon PostgreSQL** (single project; no second database anywhere).
- Migration system: **versioned, checksummed runner** — `src/lib/migrations.ts` +
  `scripts/db-migrate.mjs` (`status`, `plan`, `dry-run`, `verify`, `apply`, `baseline`,
  `rollback-plan`, `rollback`), with `schema_migrations` + `audit_log` written in one
  transaction, refusing to run on checksum drift. Every migration has a matching `.down.sql`.
- 20 migration files (10 versions × up/down) in `db/migrations/`. Most recent:
  `2026-12-03-chat-notifications.sql`.
- `db/schema.sql` is the idempotent baseline for a fresh database.

**Tables relevant to chat/notifications (already exist):**

| Table | Purpose | Notes |
| --- | --- | --- |
| `conversations` | direct (and `group` enum value reserved) | `direct_key` unique → no duplicate direct pairs |
| `conversation_participants` | membership, `last_read_at`, `muted_until`, `last_seen_at`, `typing_until` | composite PK `(conversation_id, participant_kind, participant_id)` |
| `messages` | body 1..4000, `client_request_id` | unique `(conversation_id, sender_kind, sender_id, client_request_id)`; index `(conversation_id, id desc)` |
| `app_notifications` | inbox per recipient | unique dedupe key per recipient; index `(recipient_kind, recipient_id, read_at, id desc)` |
| `notification_preferences` | `push_enabled`, `chat_push`, `order_push` | PK `(recipient_kind, recipient_id)` |
| `web_push_subscriptions` | `admin_id` **or** `customer_id`, `endpoint` unique | owner check constraint added in the chat migration |

### 2.5 Realtime, notifications, storage, background work

| Capability | Current implementation | Spec target | Decision |
| --- | --- | --- | --- |
| Realtime chat | **Adaptive polling** of `/api/chat` (4 s active → 15 s idle, paused when tab hidden) | Ably | Keep polling as the guaranteed baseline; Ably is **blocked on credentials** (see §6 R-01) |
| Notification inbox | PostgreSQL `app_notifications`, bell dropdown, admin list page | PostgreSQL | Exists — extend |
| Web Push | `web-push` + VAPID (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`), service-worker `push` handler | Web Push + VAPID | Exists — harden |
| Storage | **Google Drive** (resumable uploads, ownership-checked streaming) | S3-compatible | Keep Drive; attachments phase is deferred (see R-05) |
| Background jobs | Vercel Cron `/api/cron/reminders` (02:00 UTC), `wa_outbox` queue worker on host | Vercel Cron | Exists |
| Observability | Structured `console.*` logs, `/api/health`, audit log table | — | Exists |

### 2.6 Deployment and environment

- **Vercel**, `vercel.json`: `framework: nextjs`, `cleanUrls`, one cron.
- Canonical domain `https://in-torma.vercel.app`; `NEXT_PUBLIC_SITE_URL` override supported.
- CI: `.github/workflows/web-ci.yml` (unit + data-layer + tsc + build, then seeded Postgres,
  session-cookie generation, axe a11y on public **and authenticated** pages, restore drill),
  `db-backup.yml` (daily encrypted dump), `build-native.yml`.
- Environment variable **names** (from `.env.example`, values not read/printed):
  `DATABASE_URL`, `ADMIN_PASSWORD_ENABLED`, `ADMIN_PASSWORD`, `ADMIN_SECRET`,
  `CUSTOMER_SECRET`, `UPLOAD_TOKEN_SECRET`, `CRON_SECRET`, `NEXT_PUBLIC_SITE_URL`,
  `NEXT_PUBLIC_WA_NUMBER`, `ADMIN_WHATSAPP_NUMBER`, `WA_PROVIDER`, `FONNTE_TOKEN`,
  `WA_WEBHOOK_SECRET`, `META_WA_*`, `OPENWA_*`, `GOOGLE_*`, `GDRIVE_*`, `MIDTRANS_*`,
  `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`,
  `OPENCODE_*`, `VERCEL_TOKEN`, `VERCEL_PROJECT_ID`, `VERCEL_TEAM_ID`.
  **Not present:** `ABLY_API_KEY`, `OBJECT_STORAGE_*`, `FCM_*`.
- Env surface is **dirty**: `OPENCODE_BASE_URL`, `OPENCODE_GATEWAY_PASSWORD`,
  `OPENCODE_TIMEOUT_MS`, `OPENCODE_WORKSPACE`, and the OpenCode comment block are duplicated
  in `.env.example`.

### 2.7 Test, type-check, build commands

| Purpose | Command |
| --- | --- |
| Unit | `npm run test:unit` (node:test via tsx, `tests/*.test.ts`, 42 files) |
| Data layer (real SQL) | `npm run test:data-layer` (PGlite) |
| Type check | `npm run typecheck` |
| Build | `npm run build` |
| A11y | `npm run test:a11y` (axe-core + jsdom, needs a running server) |
| Smoke | `npm run test:smoke` (production HTTP status codes) |
| Migrations | `npm run db:migrate:status / plan / dry-run / verify` |
| Lint | **none configured** |

---

## 3. Existing chat & notification implementation (what to preserve)

**Routes**

- `/akun/pesan`, `/akun/pesan/[id]` — customer conversation list and thread.
- `/admin/pesan`, `/admin/pesan/[id]` — admin list and thread (permission-gated).
- `/akun/notifikasi` — customer notification preferences + device push toggle.
- `/admin/notifikasi`, `/admin/notifikasi/wa` — admin inbox, preferences, WhatsApp outbox.
- `GET/POST /api/chat` — polling read + send/read-all actions.
- `POST/DELETE /api/push/subscription` (customer), `/api/admin/push-subscriptions` (admin).
- `public/sw.js` — single service worker: `push`, `notificationclick`, offline shell.

**Security properties already implemented (verified by reading the code and by the Pglite
data-layer tests, which exercise the *production SQL*):**

- Every conversation/message query embeds the actor's membership in the `WHERE` clause
  (`MEMBERSHIP` fragment in `chat-store.ts`) — authorization cannot be bypassed by a client id.
- Sender identity is derived from the session (`currentChatActor()`), never from the request.
- Duplicate direct conversations are impossible (`direct_key` unique index + `ON CONFLICT`).
- Sends are idempotent via `client_request_id` (UUID only) + unique index.
- Notification reads/updates are scoped to `(recipient_kind, recipient_id)` from the session.
- Notification `href` is normalized to a same-origin path (`normalizeNotificationHref`) — no
  open redirect.
- Push payloads carry `title`, `body`, `url`, `tag` only; expired endpoints (404/410) are deleted.
- Push subscription payloads are structurally validated and restricted to known push hosts
  (`push-validation.ts`).
- Message rendering is plain text with React-escaped children and a safe link splitter
  (`linkifyMessage`); no HTML is rendered from user content.

**Known weaknesses (addressed in later phases):**

1. **Polling couples chat with the notification bell on one endpoint**; the bell polls every
   30 s even when the tab is hidden (guard exists but `setInterval` still fires).
2. **`openConversation()` is called from the GET poll path**, so every poll performs a write
   (`markConversationRead`) — unnecessary write amplification on every 4 s tick.
3. **No history pagination**: `loadMessages` supports `afterId` only (load-newer); there is no
   "load older" cursor, and both thread pages hard-cap history at 60 messages.
4. **No per-notification read/unread**: only read-all and an admin bulk action; the customer has
   no full notification page at all (only preferences).
5. **Typing indicator data is computed but never surfaced or sent** by the UI
   (`setTyping` is never called from the client).
6. **Rate limits are coarse**: `/api/chat` is limited by `chat:<kind>` (all customers share one
   scope) rather than per actor and per action (send vs read vs typing).
7. **Push preview defaults to message text**; the spec requires a generic preview unless the
   user opts in (`show_message_preview`).
8. **Service-worker click allowlist** is a hardcoded path list (`/admin`, `/admin/*`,
   `/akun/pesan*`), so a legitimate `/akun/notifikasi` or `/lacak/...` notification falls back
   to `/admin` — wrong destination for customers.
9. **No quiet hours** and no `announcement`/`security` categories; spec categories are
   `chat_message`, `announcement`, `system`, `security`. Current taxonomy: `chat`, `order`,
   `payment`, `review`, `system`.
10. Order/payment notifications are **not written to `app_notifications`** — only push
    (`sendAdminPush`), so they are absent from the inbox history after a refresh.
11. No Ably realtime; no group chat; no attachments.

---

## 4. Conflict register: specification vs. repository

| Spec item | Repository reality | Decision |
| --- | --- | --- |
| Vue 3 + Vite + Bun + Tailwind 4 + shadcn-vue | Next.js 16 + React 19 + npm + Tailwind 3, with a deliberate revert from Vue | **Keep Next.js.** Spec §2.1 permits it. Map design principles; do not migrate. |
| Drizzle ORM | Raw SQL, no ORM | **No ORM.** Additive SQL only. |
| Ably realtime | Adaptive polling is live and used in production | **Keep polling as baseline.** Ably only if the owner supplies `ABLY_API_KEY` (server-only) and approves the plan (R-01). |
| S3-compatible private storage | Google Drive with ownership-checked streaming | **Keep Drive.** Attachments = Phase 7, deferred until Drive upload UX is reviewed for chat. |
| `push_subscriptions` with `user_id`, `device_label`, `platform` | `web_push_subscriptions` with `admin_id`/`customer_id` | **Reuse existing table**; add nullable columns additively if a device list is needed. |
| `notifications` with `resource_type`/`resource_id` | `app_notifications` with `href` | **Reuse**; `href` already normalizes to a safe internal path. |
| `conversation_members` / `messages` | `conversation_participants` / `messages` | **Reuse existing names**; no table renames. |
| Geist Sans typography | Arial + Instrument Serif per `DESIGN.md` (brand-locked to the wordmark) | **Keep brand typography.** Geist would break the documented design contract. |
| `FCM_*` for Android | none; Capacitor wrapper loads the web app | **Not now.** Spec §9.8 says don't add FCM to duplicate Web Push. |

---

## 5. High-risk areas and backward-compatibility constraints

1. **Money paths** (`src/app/actions.ts` createOrder/updateOrder, `payment-settle.ts`,
   `promo.ts`, `pricing.ts`) — any change here can double-charge or misreport revenue. Do not
   touch in this work stream.
2. **Admin session cookie format** — the Edge middleware and Node verifier must agree. Never
   change the token layout without a dual-read period.
3. **Migration ledger** — apply/baseline/rollback are gated by checksum and `--confirm-backup`.
   New migrations must be additive and idempotent, and must have a `.down.sql`.
4. **Service worker** — exactly one SW (`public/sw.js`). Its cache name is the release
   version; `AGENTS.md` requires a bump for each UI change. Extending it must not break
   existing offline shell behaviour for installed users.
5. **Public PII** — an earlier audit found and fixed a leak of customer names/order codes on
   the homepage. Any new public response must be reviewed for PII.
6. **Serverless constraints** — no long-running work inside request handlers; push delivery
   must stay fire-and-forget with bounded timeouts (already `timeout: 5000`, `TTL: 120`).
7. **Home server** — `wa-agent`/`gateway` run on the host, but core app must not depend on it.
   Nothing in this plan introduces a host dependency.

---

## 6. Risk register

| ID | Risk | Sev | Likelihood | Mitigation | Phase |
| --- | --- | --- | --- | --- | --- |
| R-01 | Ably cannot be integrated without an account + `ABLY_API_KEY`; inventing a key is forbidden | High (blocker for realtime) | certain unless owner acts | Keep polling; document the decision needed; make the realtime seam pluggable so Ably can be added without touching UI | 4 |
| R-02 | Polling every 4 s per open thread × concurrent users -> DB read load and serverless invocations | Med | med | Backoff when idle/hidden, skip writes on poll, single shared poller for bell, ETag-style `after` cursor | 2–3 |
| R-03 | Mark-read write on every poll tick | Med | certain | Move read-marking to an explicit action on open/visibility change | 2 |
| R-04 | Push preview leaks message content to a lock screen | Med | med | Generic preview default + `show_message_preview` opt-in column | 6 |
| R-05 | Attachments on Google Drive need per-file authorization; a mistake exposes customer print files | High | low | Defer; require signed, short-lived, membership-checked download | 7 (deferred) |
| R-06 | No ESLint gate found; `AGENTS.md` requires lint to pass | Low | n/a | Document that lint is not configured; rely on `tsc` + tests; report honestly | 0 |
| R-07 | Schema not migrated in a given environment -> pages must not 500 | Med | med | Existing `chatTablesReady`/`notificationTablesReady` guards; keep this pattern for every new table | all |
| R-08 | New notification categories could silently change existing push behaviour | Low | low | Additive mapping; exhaustive unit tests over `shouldPush` | 5 |
| R-09 | Service worker update trap for installed PWA users | Med | low | Bump cache version + `skipWaiting`/`clients.claim` already present; test upgrade path | 6 |
| R-10 | VAPID key rotation invalidates all subscriptions | Med | low | Document rotation procedure in `INTORMA_SECURITY_NOTES.md` | 6 |

---

## 7. Baseline evidence

```
$ npx tsc --noEmit --incremental false      -> exit 0
$ npm run test:unit                          -> tests 216  pass 216  fail 0
$ npm run test:data-layer                    -> == 35 lulus, 0 gagal ==
$ npm run build                              -> success (route table emitted)
```

No git commit, no migration, no environment change, and no production access was made during
this audit. The working tree already contained untracked scratch files
(`_cutt_check/`, `dump.json`, `*.ps1`, `cdr_*.pdf`) before this work started; they are left
untouched and out of scope.
