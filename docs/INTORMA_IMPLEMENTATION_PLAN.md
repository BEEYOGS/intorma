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
| 7 | Attachments | **Implemented** | Lampiran chat dan lampiran pesan percakapan pesanan (`OrderConversation`, migrasi 0018) memakai sesi upload bertanda tangan, klaim sekali pakai, cek kepemilikan `owner_wa`, dan kuota; UI diverifikasi di 320-1280px - lihat `docs/INTORMA_IMPLEMENTATION_PROGRESS.md` |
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

---

## Phase 8 - Rencana penuntasan (putaran otonom)

Diurutkan: keamanan/kebenaran dulu, lalu fitur setengah jadi, lalu UX. Satu item
dikerjakan sampai gerbang hijau sebelum item berikutnya. Status diperbarui di sini
dan di `docs/INTORMA_IMPLEMENTATION_PROGRESS.md` pada commit yang sama.

### A. Keamanan & privasi

| # | Item | Status | Catatan |
| --- | --- | --- | --- |
| A1 | CSP untuk SPA + API | **Selesai** | Kebijakan di `server/lib/csp.ts`, dikirim Express dan `vercel.json` (dijaga tes paritas). Skrip tema inline dipindah ke `public/theme-init.js` agar `script-src` tanpa `unsafe-inline`. Diverifikasi di 6 halaman dist lokal, 0 pelanggaran. |
| A2 | Nomor telepon di detail audit | **Selesai** | `phone-mask.ts` kini hanya menyamarkan nomor seluler Indonesia yang berdiri sendiri (kode `INT-...` utuh); `addAudit` menyamarkan sebelum menyimpan dan tampilan audit di Pengaturan/Owner juga menyamarkan entri lama. |
| A3 | Tautan lacak bertoken | Rencana | Butuh desain alur pelanggan (tautan `/lacak` saat ini memakai identitas nomor). Sentuh alur yang dipakai - jangan dikerjakan tanpa desain dan uji alur penuh. |
| A4 | OTP pelanggan | Rencana | Gateway WA ada, tetapi OTP butuh keputusan biaya/kuota dan masa berlaku; jangan mengarang penyedia. |

### B. Fitur yang modulnya sudah ada tetapi belum terpakai

| # | Item | Status | Catatan |
| --- | --- | --- | --- |
| B1 | `pickup-audit.ts` di route pickup | **Ditunda (desain tidak cocok)** | `validasiPickup` membutuhkan `{total, diserahkan, sisa, final}` yang tidak disimpan di `PickupRecord` (`{handed, history}`); route sudah menegakkan aturan lewat `applyPickup`/`pickupError`, jadi penjaga tambahan tidak bisa menggigit. Sesuai aturan B3: didokumentasikan, tidak dipaksakan. |
| B2 | `payment-guard.ts` di gerbang produksi | Rencana | Butuh kebijakan pemilik: apakah produksi wajib lunas/DP? Saat ini hanya peringatan visual. |
| B3 | `sla.ts` / `phone-mask.ts` / `audit-log.ts` | **Sebagian** | `phone-mask.ts` sudah dipakai untuk audit (A2). `sla.ts` tumpang tindih dengan `deadlineBadgeInfo`; `audit-log.maskSensitive` terlalu lebar (merusak kode pesanan) sehingga sengaja tidak dipakai. |
| B4 | Parity halaman Next.js `/admin/hr` | **Selesai** | Halaman Next kini punya form saldo & pengajuan/persetujuan cuti, event absensi (termasuk `break_start`/`break_end`), koreksi absensi, jadwal khusus per karyawan, revisi gaji, penyesuaian payroll per periode, serta preview/kunci/reopen beralasan; aksi Next mendukung `leave_request` dan `attendance_adjustment`. Plus rincian baris preview payroll + `attendanceSummary`, seluruh anomali, total Bruto/Potongan/Beban, target sentuh 44px, dan shell admin bebas overflow 320–390px. Diuji Chromium/CDP lokal (1280/768/390/320px) dan mutasi M359–M388. Sisa: jalur tolak (`REJECTED`) dan `break_end` hanya diuji lewat tes sumber/mutasi, belum diklik di browser; daftar snapshot HR masih dipotong 100 baris terbaru; belum diuji browser non-Chromium/perangkat nyata maupun data produksi. |

### C. UX & operasional

| # | Item | Status | Catatan |
| --- | --- | --- | --- |
| C1 | Uji layout halaman admin tersisa 320/390/768/1280 | **Selesai (route utama)** | 43 route x 4 lebar = 172 kombinasi diukur dengan Chromium/CDP (28 route admin termasuk `/admin/ulasan`, `/admin/batch`, `/admin/pesan?view=inbox`, `/workspace`, `/admin/login`; 14 route publik termasuk varian A/B/C, `/track/:token`, `/acc/:token`, `/nota/:code`, `/chat`, `/pesan`). Dua overflow diperbaiki: `/varian/a` 320px dan `/nota/:code` 768px (`07813e6`). Sisa: state role non-OWNER, modal/drawer, `/chat/:id` nyata, dan browser non-Chromium. |
| C2 | Drain quiet-hours di produksi | **Terblokir** | `/api/cron/reminders` menolak penjadwal tanpa `CRON_SECRET`; butuh keputusan pemilik. |
| C3 | Konsol dev bersih (warna mockup & target animasi) | **Selesai** | `THREE.Color` tidak lagi diberi `var(--accent)`; `PCFSoftShadowMap` diganti `PCFShadowMap`; timeline PrintMockup hanya menganimasikan target yang ada. Diverifikasi di `/kalkulator` (canvas 3D ter-mount, 0 peringatan). |
| C4 | Blood Lang + paritas WhatsApp Web | **Sebagian (2026-12-30)** | Blood v0.0.26 + LLVM 23.1.7: `blood check`, `blood lint` 0 findings, 45/45 tes VM & native, 3.000 kasus fuzz, 7 benchmark; bridge `bloodWaReceiptCode` (WASM + fallback TS) teruji paritas 32 kombinasi. Chat: format teks WA (`*tebal*`, `_miring_`, `~coret~`, mono, tautan aman) dirender React tanpa HTML mentah, penjaga sumber + 4 tes baru, mutasi M419–M424 menggigit. Pemisah "N pesan belum dibaca" (`findUnreadDivider` + `<li role="separator">`) dan ekspor obrolan `.txt` (`buildChatExport` + tarik kursor maks 2.400 pesan + `unduhBlob` UTF-8) ditambahkan pada lanjutan 2026-12-30, total +5 tes (1.528), mutasi M425–M433 menggigit. **Belum 100% WA Web**: blokir/lapor kontak, grup/channel/komunitas/broadcast, mention, disappearing, lihat sekali belum ada; render browser belum diverifikasi. Lihat `docs/INTORMA_IMPLEMENTATION_PROGRESS.md` entri 2026-12-30. |

### D. Terblokir / butuh pemilik

- Ably realtime (`ABLY_API_KEY`).
- Bukti pengiriman Web Push ke perangkat nyata.
- Menghapus `db/schema.sql` (butuh persetujuan).
- Uji admin interaktif di produksi (butuh kredensial; verifikasi produksi tetap GET-only).
