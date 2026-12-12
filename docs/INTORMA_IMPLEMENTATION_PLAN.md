# INTORMA — Implementation Plan

Derived from `docs/INTORMA_TECH_AUDIT.md`. The master specification is the source of intent;
this document is the **plan of record for this codebase**.

Principle: evolve the working product. Every phase must keep `typecheck`, `test:unit`,
`test:data-layer`, and `build` green before the next phase starts.

---

## Decisions taken from the audit

| # | Decision | Reason |
| --- | --- | --- |
| D-1 | Keep **Next.js 16 / React 19 / Tailwind 3 / npm** | Working product; spec §2.1 permits keeping the current stack |
| D-2 | Keep **raw SQL**, no ORM | Money paths would be put at risk for no benefit |
| D-3 | Keep **Neon PostgreSQL** and the existing **versioned migration runner** | Additive migrations only, each with `.down.sql` |
| D-4 | Reuse `conversations`, `conversation_participants`, `messages`, `app_notifications`, `notification_preferences`, `web_push_subscriptions` | Never duplicate tables |
| D-5 | **Polling stays the guaranteed realtime baseline**; Ably is a pluggable upgrade gated on `ABLY_API_KEY` | Credential is a hard blocker; faking it is forbidden |
| D-6 | Keep **Google Drive** storage; attachments deferred | Drive streaming is already ownership-checked |
| D-7 | Keep **VAPID Web Push**; no FCM | Spec §9.8: don't duplicate working Web Push |
| D-8 | Keep brand typography (Arial / Instrument Serif) | Locked by `DESIGN.md` and the wordmark |

---

## Phase status

| Phase | Name | Status |
| --- | --- | --- |
| 0 | Repository audit | **Complete** — `docs/INTORMA_TECH_AUDIT.md` |
| 1 | Design system consolidation (state views / notification primitives) | **Partial** — one shared row primitive (`NotificationRow.tsx`) used by both inboxes; other state views untouched to avoid rewriting working pages |
| 2 | Chat API & data-layer hardening | **Complete** — 10 API tests + 6 pagination tests + 92 data-layer checks |
| 3 | Chat UI (pagination, typing end-to-end, mobile thread, a11y) | **Complete** — verified by build + a11y suite |
| 4 | Realtime (Ably) | **Blocked** — needs `ABLY_API_KEY` (R-01); polling remains the baseline |
| 5 | Notification center (full page, per-item read, preferences, categories) | **Complete** — `/akun/notifikasi` + additive migration |
| 6 | Web Push hardening (generic preview, click allowlist, dispatch) | **Complete** — order/payment recorded per active admin and pushed per-account (R-11, R-12 closed); quiet hours persisted (R-13 closed); `sendAdminPush` removed |
| 7 | Attachments | Not started — deferred by design |
| 8 | Hardening, docs, final verification | **Partial** — docs and gates done; ESLint gate unavailable (R-17) |

Evidence and exact command output: `docs/INTORMA_IMPLEMENTATION_PROGRESS.md`.
Open risks: `docs/INTORMA_SECURITY_NOTES.md`.

---

## Phase 1 — Design system consolidation

**Goal:** unify the states and notification surfaces without rewriting pages.

- Reuse existing `EmptyState` / `ErrorState` / `LoadingState` (`src/components/StateView.tsx`).
- Add one shared notification row primitive used by the bell, the customer page, and the
  admin page so category labels and timestamps cannot drift.
- Keep `.btn`, `.card`, `.input`, `--radius-sharp`; no new design tokens.
- Bump `public/sw.js` cache version for every UI change.

**Acceptance:** existing routes render; typecheck/tests/build pass.

---

## Phase 2 — Chat API & data layer hardening

- Per-actor, per-action rate limits (send / read / typing / poll) instead of one shared
  `chat:<kind>` bucket.
- Remove the write from the polling GET path; mark-read becomes an explicit action.
- Add backward ("load older") cursor pagination: `before=<id>` alongside `after=<id>`.
- Add `typing` action to `POST /api/chat`.
- Expose `typing`/`online` consistently in the conversation summary.
- Extend `scripts/test-data-layer.mjs` with the authorization matrix the spec requires.

**Acceptance (spec §16.1 integration tests, run against real SQL via PGlite):**
member can read/send; non-member cannot read/send/mark-read/typing; duplicate
`client_request_id` yields one row; oversized/invalid message rejected; pagination cursors are
stable; notification scoping holds.

---

## Phase 3 — Chat UI

- Thread: "previous messages" affordance, typing indicator, send state reconciliation.
- Composer: draft preserved on failure, Enter/Shift+Enter, counter.
- Mobile: thread route is full-screen with a clear back action; composer respects safe-area.
- A11y: `role="log"`, polite announcements, labelled controls, reduced motion.

**Acceptance:** users can send and load persisted messages; older pages load; no layout shift;
mobile composer stays usable.

---

## Phase 4 — Realtime (Ably) — BLOCKED

Blocked on: `ABLY_API_KEY` (server-only) configured in Vercel + approval to add the
`ably` dependency.

Prepared seam: the client already reconciles from the database by message id, so adding a
realtime transport is additive. When unblocked:
1. `GET /api/chat/token` issues a short-lived Ably token with `subscribe` capability only for
   channels the session is a member of.
2. Server publishes `message.created` **after** the row is committed.
3. Client dedupes by `id`/`clientRequestId`, and re-fetches `after=<lastId>` on reconnect.
4. Polling falls back automatically if the realtime connection fails.

Until unblocked, polling remains the delivery mechanism and is tuned for load (Phase 2).

---

## Phase 5 — Notification center

- Full customer notification page `/akun/notifikasi` (inbox) alongside preferences.
- Per-notification read + read-all + delete, all scoped to the session.
- Bell and full page share one row primitive and one poller.
- Add `notification_preferences.show_message_preview` and `announcement_push` additively.
- Keep existing category strings; map new spec names without breaking stored rows.

---

## Phase 6 — Web Push hardening

- Generic preview by default; sender + preview only when `show_message_preview` is on.
- Service-worker click allowlist driven by an explicit same-origin path allowlist that covers
  `/akun/*`, `/portal*`, `/lacak/*`, `/admin*`; anything else opens `/`.
- Record order/payment notifications in `app_notifications` (not push-only).
- Device-level settings surface (current subscription state, revoke).
- Document VAPID rotation.

---

## Phase 8 — Hardening & verification

- Index review for new query shapes.
- Accessibility pass on the new/changed surfaces.
- Update `docs/INTORMA_SECURITY_NOTES.md`, `docs/INTORMA_IMPLEMENTATION_PROGRESS.md`.
- Full gate run and an honest completion report.

---

## Rollback

- Code: revert the phase commit; no data is affected because all migrations are additive.
- Database: each migration has a matching `*.down.sql`; `npm run db:migrate:rollback-plan`
  prints the plan and `rollback --version <v> --confirm-backup` applies it. Never roll back
  production without a fresh backup and explicit approval.
- Service worker: bump `CACHE` in `public/sw.js`; old caches are deleted on `activate`.
