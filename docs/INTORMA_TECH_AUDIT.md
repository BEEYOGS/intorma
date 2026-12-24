# INTORMA — Technical Audit (Phase 0)

**Audited commit:** `6df1394` (`origin/main`), cloned fresh, working tree clean.
**Audit date:** 2026-12-12. **Node** v24.18.0, **npm** 11.16.0.
**Scope:** stack, database, auth, API, deployment, existing features, tests.
**No code was changed during this phase.** Probes were run in a scratch directory and removed.

---

## 1. Executive summary

The application is **not** on the Next.js stack described in earlier internal notes. `origin/main`
is a **Vite 8 + React 19 + Express 5** application that ships its own API bundle to Vercel
Functions. It is a broad, feature-rich business app (ordering, pricing, procurement, QC,
production, payments, WhatsApp outbox, Drive uploads, push) with **234 passing tests**.

Three findings matter most:

1. **There is no chat or notification system in this codebase.** `db/schema.sql` defines 19 tables;
   none of them is `conversations`, `messages`, `notifications`, `notification_preferences`,
   `push_subscriptions` (the existing one is subscription-only, see §6), or an outbox for chat.
   The spec's Phase 2–6 work must be built here from scratch — it cannot be "preserved".
2. **There is no versioned migration system.** `db/schema.sql` opens with a comment referencing
   `scripts/db-migrate.mjs`, but **that file does not exist** and there is no `db/migrations/`
   directory. Schema evolution currently happens by editing one 410-line file.
3. **Customer authentication is "knowing the WhatsApp number is enough."** Verified by probe (§5.2).
   This is the largest security gap and a release blocker for chat, which is inherently
   person-to-person private.

Nothing was rewritten. Phase 1+ work is planned around fixing these three first.

---

## 2. Current stack (evidence-based)

| Layer | Actual | Evidence |
| --- | --- | --- |
| Build | **Vite 8.3** (`build:web` + `build:api`) | `package.json` scripts |
| Framework | **React 19.0.1**, client-rendered SPA | `src/lib/router.tsx`, `src/pages/**` |
| Language | TypeScript 7.0.2, `tsc --noEmit` as lint | `lint` script |
| Styling | **Tailwind CSS 4.3** via `@tailwindcss/vite` | `package.json`, `vite.config.ts` |
| Primitives | Radix UI (`react-dialog`, `react-popover`) | `dependencies` |
| Motion | `gsap` 3.15, `motion` 14 | `dependencies` |
| Icons | `@icons-d2/react` (Icons.d2studio.dev: Vadivam + Solar Linear) | `dependencies`, `src/components/ui/d2-icons.ts` |
| Backend | **Express 5.3** (`server/`), bundled by Vite to `api/index.js` | `vite.server.config.ts` |
| DB driver | `@neondatabase/serverless` **and** `pg` (Pool) | `server/store.ts` |
| Package manager | npm (`package-lock.json`) | repo root |
| PWA | `vite-plugin-pwa` → `dist/sw.js`, `dist/workbox-*.js` | build output |
| Push | `web-push` 4.0 + VAPID | `server/gateways/push.ts` |

### Divergence from the spec's preferred stack

| Spec preference | Actual | Verdict |
| --- | --- | --- |
| Vue 3 + Vite + Bun | React 19 + Vite + npm | **Keep React.** Spec §2.1 explicitly permits it. Migrating would violate §0.1 rule 4. |
| Tailwind 4 | Tailwind 4 ✅ | Already satisfied. |
| shadcn-vue / Reka UI | Radix (React) | Equivalent accessible primitives; keep. |
| Lucide Vue | `@icons-d2/react` (Icons.d2studio.dev) | Diganti sesuai permintaan pemilik; adaptor di `src/components/ui/d2-icons.ts`. |
| Pinia | React state + custom hooks | Not needed; do not add a second state layer. |
| Zod | Hand-written validators in `server/lib/validate.ts` | Works today; adding Zod is optional, not required. |
| Ably | **absent** (no `ably` dep, no `ABLY_API_KEY`) | Blocked — see §8. |
| Drizzle | **absent**; raw SQL | Spec §2.2 allows keeping existing ORM; do not add Drizzle. |

**Decision D-1: keep the current stack.** It builds, tests pass, and it is deployed.

---

## 3. Repository layout

```
api/index.js          committed build artifact of server/ (337 KB) — see risk R-04
db/schema.sql         410 lines, 19 tables, no migration history besides schema_migrations
server/app.ts         Express app assembly
server/store.ts       3,289 lines — all persistence (Postgres + JSON fallback)
server/routes/*.ts    13 route modules + 3 integration/unit test files
server/gateways/      drive, midtrans, notifications, push, whatsapp
server/lib/           middleware, rate-limit, responses, validate
src/lib/              60 modules, 34 colocated *.test.ts
src/pages/admin/      20 admin pages
src/pages/customer/   12 customer pages
src/components/       shared UI
plugin.              vite plugins (1)
```

**Notable pattern:** tests are colocated (`foo.test.ts` beside `foo.ts`) and run through
`tsx --test src/lib/*.test.ts server/routes/*.test.ts`.

---

## 4. Database

**Provider:** Neon PostgreSQL (production), with a **JSON-file fallback** (`.data/intorma-store.json`)
when `DATABASE_URL` is empty. The fallback is what the integration tests use.

**Tables (19):** `schema_migrations`, `services`, `orders`, `service_option_groups`,
`service_options`, `order_events`, `payments`, `app_settings`, `wa_outbox`, `customers`, `uploads`,
`reviews`, `promo_codes`, `audit_log`, `order_code_counters`, `admin_accounts`, `auth_rate_limits`,
`order_files`, `push_subscriptions`.

**Missing entirely for the spec's Phase 2–6:**
`conversations`, `conversation_members` (or `conversation_participants`), `messages`,
`message_receipts`, `notifications` / `app_notifications`, `notification_preferences` (chat
categories, preview, quiet hours), `outbox_events`.

### Finding F-1 — no migration runner (High)

`schema.sql` line 1 says: *"versi migration versioned runner (lihat scripts/db-migrate.mjs)"*.
Verified: **`scripts/` does not exist**; `db/` contains only `schema.sql`; no code path applies it.

Consequence: there is **no recorded schema version in the repo**, no per-change rollback, and no
way to tell whether production matches `schema.sql`. The table `schema_migrations` exists but is
never populated by any code in this repository.

**This must be solved before chat tables are added.** Plan: introduce a minimal, additive runner
(Phase 1) rather than hand-editing `schema.sql` in production.

### Finding F-2 — JSON fallback is a silent behaviour switch (Medium)

`server/store.ts:703` returns `.data/intorma-store.json` (or `/tmp/...`) when `DATABASE_URL` is
empty. In production a missing/typo'd `DATABASE_URL` would **not fail loudly** — the app would run
on ephemeral `/tmp` storage. Must be guarded outside tests.

---

## 5. Authentication and authorization

### 5.1 Admin (reasonable)

`server/lib/middleware.ts`: HMAC-SHA256 bearer token, 7-day expiry, timing-safe compare, secret
from `ADMIN_SECRET`. If unset, an **ephemeral random secret** is generated (sessions die on
restart — correct fail-safe). Admin accounts exist in `admin_accounts` with scrypt hashes.

### 5.2 Customer — CRITICAL (F-3)

`POST /api/customer/auth` accepts **only a WhatsApp number**:

```ts
// server/routes/customers.ts:58-79
app.post('/api/customer/auth', authLimiter(), async (req, res) => {
  const wa = normalizeWA(String(req.body?.wa ?? ''));
  ...
  res.json({ customer: { name: resolvedName, wa }, orders });   // orders = raw Order[]
});
```

No password, no OTP, no signed token. Ownership is inferred from knowing the number. Every
customer-scoped route then trusts the `x-customer-wa` header, which is **unverified** at
`server/routes/push.ts:56` (`resolveCaller`) despite a comment claiming it is "tervalidasi".

**Probe evidence** (scratch test, removed afterwards):

```
status /api/customer/auth dengan hanya nomor WA : 200
jumlah pesanan yang terbuka                     : 3
field internal yang ikut terkirim               : admin_note, qc, workflow, snapshot
WA & nama pemilik terkirim                      : true true
```

Two distinct problems:
- **Enumeration / impersonation:** knowing a phone number reveals that person's orders.
- **Over-exposure:** the response serialises the whole `Order` document (`admin_note`, `qc`,
  `workflow`, `snapshot`) instead of a safe projection, while `GET /api/orders/:code` correctly
  hides `internal_note` (asserted in `api.integration.test.ts:196`).

**Recommendation:** before building chat, add a real customer session (signed, HttpOnly cookie;
short-lived; verified server-side) and a strict response projection. Chat must not be built on
`x-customer-wa`.

---

## 6. API surface

13 route modules, ~63 endpoints, under `/api` (orders, payments, quotes, reviews, customers,
drive, push, WhatsApp webhook, cron reminder, admin).

**Strengths found:**
- Ownership checks exist per-order (`isOrderOwnedBy`) and 404 messages are deliberately uniform to
  resist code guessing (`api.integration.test.ts:179-187`).
- Rate limiters exist (`authLimiter`, `customerLookupLimiter`, `writeLimiter`, `customerLookupLimiter`).
- Webhook secret path exists (`/api/wa/webhook/:secret`).

**Gaps:** no chat/notification endpoints at all (spec §7.1–7.4 unimplemented). Error shape is
`{ error: string }` consistently — keep it (spec §7.5 permits existing convention).

---

## 7. Deployment

`vercel.json`: framework `vite`, `outputDirectory` `dist`, cron `/api/cron/reminders` daily 02:00,
rewrites `/api/*` → the Express function, everything else → `/index.html` (SPA). Security headers
present (HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy).

### Finding F-4 — committed build artifact (Medium) — DIKOREKSI

**Koreksi penting.** Bagian ini semula menyimpulkan bahwa `api/index.js` yang di-commit adalah
server yang dilayani Vercel, dan bahwa tanpa mem-commit ulang artifact itu perbaikan tidak akan
sampai ke produksi. **Itu keliru.** Bukti dari produksi:

```
GET https://in-torma.vercel.app/api/health
{"build":{"commit":"0227e8b5","builtAt":"2026-12-12T03:53:21.632Z","node":"v26.15.0"}}
```

`commit` sama dengan HEAD saat itu dan `builtAt` baru, sementara `api/index.js` yang di-commit
menyematkan SHA sebelumnya. Jadi **Vercel menjalankan `npm run build` sendiri** (sesuai
`buildCommand` di `vercel.json`, dan `build:api` menulis ke `api/`), dan artifact yang di-commit
tidak menentukan isi produksi.

Yang tetap benar:

- Artifact 337 KB tetap di-commit dan **dirty setiap build lokal** (2 baris: SHA + timestamp),
  sehingga menimbulkan diff/konflik tanpa manfaat.
- Artifact itu **menyesatkan**: ia menyematkan SHA yang berbeda dari kode yang dilayani, jadi
  orang tidak bisa memakainya untuk memastikan versi produksi.

**Rekomendasi (dikoreksi):** keluarkan `api/index.js` dari git (`gitignore`) — bukan mem-build di
CI untuk di-commit, karena Vercel sudah membangunnya. Ini menghilangkan kebisingan diff dan
sumber kebingungan, tanpa mengubah perilaku deploy.

Yang benar-benar perlu dipastikan hanya: `vercel.json` tetap punya `buildCommand` yang menjalankan
`build:api`. Itu sudah terpenuhi.

---

## 8. Blockers

| ID | Blocked item | Evidence | Decision needed |
| --- | --- | --- | --- |
| R-01 | Ably realtime (spec Phase 4) | no `ably` dependency; `ABLY_API_KEY` not in `.env.example` or code | Configure `ABLY_API_KEY` in the Vercel dashboard, or approve staying on polling |
| R-02 | Production schema state | no migration runner, cannot prove prod matches `schema.sql` | Provide a way to run/verify migrations (owner action) |

Per spec §18.5 I am not guessing past these.

---

## 9. Risk register

| ID | Risk | Sev | Current state | Mitigation |
| --- | --- | --- | --- | --- |
| R-03 | Customer auth = knowing a phone number | **Critical** | Verified by probe | Real signed session + response projection (Phase 1) |
| R-05 | `x-customer-wa` trusted unverified on push/orders/inbox | **High** | `push.ts:56` | Replaced by the session in R-03 |
| F-1 | No migration runner / no schema history | **High** | `scripts/` absent | Additive runner before chat tables |
| F-2 | JSON fallback silently used if DB misconfigured | Medium | `store.ts:703` | Fail fast outside test env |
| F-4 | 337 KB build artifact committed; embeds stale SHA `46a6f8c4` | Medium | logic identical, metadata wrong | Build in CI (D-8) |
| R-06 | No chat/notification schema at all | High (scope) | Confirmed absent | Phase 2 builds it |
| R-07 | `store.ts` is 3,289 lines, single module | Medium | — | Do not refactor now; add chat in its own module |
| R-08 | No ESLint; `lint` = `tsc --noEmit` only | Low | — | Accept; type-check is the gate |
| R-09 | `api/index.js` rewrite means all `/api/*` goes to one function | Low | `vercel.json` | Watch function timeout with push inline |
| R-10 | 626 KB Mockup3D + 759 KB index chunk | Low | build output | Lazy-load later; not blocking |

---

## 10. Test baseline (measured on this commit)

```
npm run lint   → exit 0            (tsc --noEmit)
npm test       → 234 tests, 234 pass, 0 fail
npm run build  → success           (dist/ + api/index.js)
```

CI (`.github/workflows/web-ci.yml`) runs unit tests, data-layer tests, type-check and build.

**Limitation:** there is **no** `test:data-layer` script here (that belonged to another repo), and
no browser/E2E tests. Integration tests run against the JSON store, not Postgres — so SQL-level
correctness for new chat tables will need its own pglite-style harness (planned in Phase 2).

---

## 11. Backward-compatibility constraints

1. Existing URLs (`/lacak/:code`, `/portal`, `/admin/*`) and the SPA fallback must keep working.
2. Order/payment/WhatsApp/Drive flows must not change behaviour.
3. `x-customer-wa` cannot be removed in one step — the SPA sends it. Introduce the signed session
   alongside it, migrate the client, then retire the header.
4. `api/index.js` is the production server; any server change must regenerate it (or CI must).
5. Never break the `.data` JSON fallback used by tests.

---

## 12. Conclusion

The product is healthier and much larger than the spec assumes, but **three foundations the spec
needs do not exist**: chat/notification schema, a migration system, and genuine customer
authentication. Building chat first would mean building it on an unauthenticated identity — which
the spec explicitly forbids (§0.1 rule 8, §12.1).

**Recommended first phase: fix identity + migration foundations, not chat.**
