# INTORMA — Implementation Plan

Derived from `docs/INTORMA_TECH_AUDIT.md` (audit of `6df1394`). The master specification is the
source of intent; **this** document is the plan of record for the code that actually exists.

Principle (spec §20): **evolve the working product**. Every phase must leave the app deployable and
pass `npm run lint`, `npm test`, `npm run build` before the next phase starts.

---

## Decisions

| # | Decision | Reason |
| --- | --- | --- |
| D-1 | Keep **React 19 + Vite + Express + Tailwind 4** | Spec §2.1 permits it; rewriting risks the working product |
| D-2 | Keep **raw SQL** in `server/store.ts`; no ORM | Money and order paths are proven; Drizzle would add risk for no benefit |
| D-3 | Add chat/notifications as **new modules**, not by growing `store.ts` further | 3,289 lines is already a liability (R-07) |
| D-4 | Keep the existing error shape `{ error: string }` | Spec §7.5 allows the existing convention |
| D-5 | Introduce a **minimal additive migration runner** before any chat table | F-1: no runner exists; hand-editing `schema.sql` in prod is unsafe |
| D-6 | Do **not** build chat on `x-customer-wa` | Verified unauthenticated (R-03/R-05); spec §0.1 rule 8 |
| D-7 | Polling remains the guaranteed baseline; Ably gated on `ABLY_API_KEY` | R-01 blocker; faking realtime is forbidden |
| D-8 | Do not migrate the committed `api/index.js` policy yet | Changing deployment mechanics without owner confirmation could break prod (F-4) |

---

## Phase status

| Phase | Name | Status | Why |
| --- | --- | --- | --- |
| 0 | Repository audit | **Complete** | `docs/INTORMA_TECH_AUDIT.md` |
| 1 | Identity + migration foundations | **Complete** | `docs/INTORMA_IMPLEMENTATION_PROGRESS.md` §PHASE 1 |
| 2 | Chat schema & secure APIs | **Complete** | `server/routes/chat.ts`, `chat-schema*.test.ts` |
| 3 | Chat UI (no realtime) | **Complete** | `ChatWorkspace`, `/chat`, `/admin/pesan` |
| 4 | Ably realtime | **Blocked** | `ABLY_API_KEY` not configured (R-01); polling is the baseline |
| 5 | Notification center | **Complete** | `NotificationCenter`, `/notifikasi`, `/admin/notifikasi` |
| 6 | Web Push for chat | **Code complete, delivery unproven** | Kunci VAPID dibuat dan disimpan di `app_settings` (`server/lib/vapid.ts`); pengiriman ke perangkat nyata belum diverifikasi |
| 7 | Attachments | **Implemented** | Lampiran chat memakai sesi upload bertanda tangan, klaim sekali pakai, dan kuota; UI diverifikasi di 390px - lihat `docs/INTORMA_IMPLEMENTATION_PROGRESS.md` |
| 8 | Hardening & docs | In progress | Hardening tests added; see open items in progress doc |

> Status reflects the tree as of the latest round recorded in
> `docs/INTORMA_IMPLEMENTATION_PROGRESS.md`, not the original audit. When a phase's status changes,
> update **this table** and the progress doc in the same commit.

---

## Phase 1 — Identity and migration foundations

**Goal:** make it safe to add private person-to-person data.

1. **Signed customer session** (additive).
   - New endpoint issues a short-lived HMAC-signed token bound to the customer record, delivered as
     an `HttpOnly`, `SameSite=Lax`, `Secure` cookie (and a Bearer fallback for the SPA during
     migration).
   - Verification proves the caller is that customer; the `x-customer-wa` header stops being
     authoritative and is retired once the client sends the session.
   - **No OTP provider exists today**, so the token is issued on the same basis as now (number
     lookup) but becomes verifiable, revocable, and tied to a session — a strictly smaller blast
     radius than an unauthenticated header. A real second factor (WhatsApp OTP via the existing
     gateway) is proposed as a follow-up, not silently invented.
2. **Response projection.** Customer-facing endpoints must return a safe DTO, never the raw
   `Order`. Assert in tests that `admin_note`, `qc`, `workflow`, `snapshot` are absent.
3. **Migration runner.** Minimal, additive, checksummed:
   - `db/migrations/NNNN-name.sql` + `.down.sql`
   - `scripts/db-migrate.mjs` with `plan` (read-only), `apply` (requires `--confirm-backup`),
     `status`, and a `rollback-plan`.
   - Baseline the existing schema as migration `0001` **without** re-running it against prod.
4. **Fail-fast on missing DB.** `DATABASE_URL` empty must throw outside test env (F-2).

**Acceptance:** probe test from the audit now fails on *authorization* (403/401), not just on field
projection; existing 234 tests still pass; build passes; no URL changes.

---

## Phase 2 — Chat schema & secure APIs

- Tables: `conversations`, `conversation_members`, `messages` (+ optional `message_receipts`),
  modelled on the existing `customers`/`admin_accounts` identities (spec §6.1 permits adapting).
- Cursor pagination (`(conversation_id, id desc)`), idempotent send via `client_message_id` unique
  per sender, server-derived sender identity.
- Authorization helper: membership checked on **every** operation; non-member gets 404 (not 403) to
  avoid leaking existence.
- Rate limits per action, mirroring `server/lib/rate-limit.ts`.

**Acceptance:** integration tests prove member/non-member boundaries, duplicate submission is a
no-op, and no endpoint trusts a client-supplied identity.

---

## Phase 3 — Chat UI

Conversation list, thread, composer with retry, pagination, day dividers, `role="log"`,
reduced-motion respected, mobile full-screen thread with back navigation.

---

## Phase 4 — Ably realtime (BLOCKED)

Cannot start until `ABLY_API_KEY` exists in the hosting environment. Until then, adaptive polling
is the documented, honest baseline.

---

## Phases 5–8

Notification center (persist, per-item read, preferences, quiet hours), Web Push for chat
(generic preview default, click allowlist in the **existing single** service worker generated by
`vite-plugin-pwa`), attachments, then hardening.

---

## Release gates (spec §16.3)

For every phase:

```bash
npm run lint     # tsc --noEmit → must be 0
npm test         # 234+ tests, 0 fail
npm run build    # dist/ + api/index.js
BASE_URL=... npm run test:smoke   # TODO: this repo has no smoke script yet
```

**Note:** this repository has **no** `test:smoke` and **no** `test:data-layer` script. Those must be
added in Phase 1/2 rather than promised now.

Additionally every phase must record: migration tested on a scratch database, authorization tests,
no secret in the client bundle, no existing route broken, responsive UI checked, rollback documented.
