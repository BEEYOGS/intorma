# Current System Map (Phase 0)

Tanggal audit: 2026-03-13 (berdasarkan repo `BEEYOGS/intorma` commit `6fc972e` saat di-clone; perubahan lokal Midtrans/autopilot ada di working tree).

Dokumen ini memetakan kondisi aktual repo sebelum implementasi roadmap PMS (`INTORMA-PRINT-MANAGEMENT-SYSTEM-ROADMAP.md`).

## Stack aktual (bukti)

- **Frontend:** React 19 + TypeScript, Vite 8 (Rolldown), Tailwind 4, SPA router custom (`src/lib/router.tsx`), lazy route loading (`src/App.tsx`).
- **Backend:** Express 5 (`server/app.ts`) + handler Vercel (`server/api-entry.ts`). Satu proses Node, tanpa ORM.
- **DB:** Postgres via `pg` (`server/store.ts` / `server/env.ts`), kompatibel Neon/Supabase/Postgres rumah. Fallback lokal JSON `.data/intorma-store.json` bila `DATABASE_URL` kosong.
- **Deploy:** Vercel (`vercel.json`: build `npm run build`, output `dist`, rewrite `/api/*` ke API, SPA fallback ke `/index.html`).
- **Package manager/runtime:** npm (`package-lock.json` ada), Node v24 lokal saat audit.
- **Bahasa UI/kode:** Indonesia.

## Peta route (frontend)

Registrasi: `src/App.tsx` (lazy-loaded, kecuali Home).

- **Publik/pelanggan:** `/`, `/katalog`, `/kalkulator`, `/order`, `/lacak`, `/lacak/:code`, `/nota/:code`, `/masuk|/portal`, `/chat`, `/chat/:id`, `/notifikasi`, `/download|/aplikasi|/app`, `/faq`, `/ulasan`, `/favorit`, varian desain `/varian/*`.
- **Admin (satu area, tanpa pemisahan role):** `/admin/login`, `/admin` (pesanan), `/admin/pesan` (+ `?view=inbox`), `/admin/pemilik`, `/admin/studio`, `/admin/lapangan`, `/admin/tools`, `/admin/stiker`, `/admin/gambar`, `/admin/qr`, `/admin/konversi-data`, `/admin/fisika`, `/admin/sistem`, `/admin/kalender`, `/admin/analitik`, `/admin/layanan`, `/admin/pelanggan`, `/admin/pembayaran`, `/admin/inventaris`, `/admin/vendor`, `/admin/pengadaan`, `/admin/promo`, `/admin/ulasan`, `/admin/pengaturan`, `/admin/notifikasi`.

Tidak ada workspace selector role-based. Semua halaman admin memakai `AdminShell` dengan nav yang sama (`src/components/layout/admin-nav.ts`).

## Peta API (server)

Mount di `server/app.ts`: public, quote, orders, payment, drive, wa, customers, reviews, admin, inbox, push, chat, notifications.

- `server/routes/public.ts` (5): `/api`, `/api/health`, `/api/bootstrap`, `/api/studio/capacity`, validasi promo.
- `server/routes/quote.ts` (1): kalkulasi harga server-side.
- `server/routes/orders.ts` (10): buat/lacak order, pesan, proof, pembatalan, bukti bayar manual.
- `server/routes/payment.ts` (3): Midtrans charge/status/webhook.
- `server/routes/drive.ts` (4): upload/session/drive.
- `server/routes/wa.ts` (6): webhook WA + outbox.
- `server/routes/customers.ts` (2): lookup/auth portal.
- `server/routes/reviews.ts` (1): ulasan.
- `server/routes/admin.ts` (~35): auth admin, dashboard, CRUD layanan/order/promo/customer/inventory/vendor/procurement/settings, audit, dll.
- `server/routes/inbox.ts`, `chat.ts`, `notifications.ts`, `push.ts`: inbox/chat/notifikasi/push.

## Model data aktual (bukti `server/store.ts`)

Tabel runtime dibuat oleh `ensureNeonSchema()` (bukan `db/schema.sql` yang deprecated):
`services`, `service_option_groups`, `service_options`, `orders`, `payments`, `app_settings`, `promo_codes`, `reviews`, `uploads`, `audit_log`, `order_code_counters`, `wa_outbox`, `rate_limit_hits`, `admin_sessions`, `inventory_items`, `inventory_movements`, `suppliers`, `purchase_orders`, `push_subscriptions`, `quiet_push_queue`, `admin_accounts`, `customers`, `order_messages`, `order_proofs`, `notifications`, `notification_preferences`, `conversations`, `conversation_members`, `chat_conversations`, `chat_conversation_members`, `chat_messages` (+ `schema_migrations` oleh script migrasi).

Entitas PMS yang belum ada sebagai model terpisah: `roles`, `user_roles`/membership multi-role, `permissions/role_permissions`, `spk` terpisah (masih tercampur di order/workflow JSON), `invoices` terpisah, `production_jobs` terpisah, `inventory_reservations`, `qc_inspections` terpisah (QC ada di field JSON order), `pickups`, `order_events` terstruktur (baru audit_log umum), `service_catalog` terpisah (pakai `services`), `machine_resources`.

## Auth & otorisasi aktual (bukti)

- **Admin:** satu model password admin (`admin_accounts` / env `ADMIN_PASSWORD`). Login menghasilkan token HMAC stateless (`signAdminTokenWithJti`, TTL 7 hari, `server/lib/middleware.ts`) dengan actor string (default `admin`). Tidak ada role granular; `verifyAdminHeader` hanya mengembalikan `{ok, actor, jti}`.
- **Guard:** route admin memeriksa `verifyAdminHeader(req)` secara manual per handler (tidak ada middleware RBAC global). `requireAdmin` middleware ada tapi tidak dipakai sebagai guard global di `app.ts`.
- **Pelanggan:** identitas WA (`x-customer-wa`), dicek kepemilikan order.
- **Tidak ada:** RBAC role (`OWNER/ADMIN/DESIGNER/PRODUCTION/INVENTORY_QC`), permission table, workspace selector berbasis membership, server-side role guard per modul.

## Fitur existing yang harus dipertahankan

- Katalog/kalkulator/order/lacak/nota/portal pelanggan.
- Midtrans Core API QRIS/VA + webhook + polling status (baru diperbaiki).
- Transfer manual + bukti bayar.
- WA gateway (OpenWA/Meta/Fonnte), outbox, webhook.
- Drive upload.
- Studio/SPK workflow (field `workflow` JSON di order), QC (JSON), produksi tasks, tim lapangan, inventori, vendor/pengadaan, promo, review, chat/inbox, notifikasi, web push.
- Tools desain: Studio Desain, Alat Stiker, Alat Gambar, Konversi Data, QR & Barcode, Lab Fisika Cetak.
- PWA, SEO/route-meta, audit log.

## Gap utama terhadap roadmap PMS

1. **RBAC belum ada** (paling kritis): semua akun admin efektif punya akses sama; tools kreatif tidak dibatasi ke Owner/Desainer.
2. **Workspace selector belum ada**.
3. **SPK/invoice/payment/production/QC/pickup belum termodel sebagai entitas/state machine terpisah**; banyak masih field JSON pada order.
4. **Order events timeline terstruktur belum ada** (ada audit_log, tapi bukan event per order yang lengkap).
5. **Customer Vault** ada dasar (`customers`, histori order), tapi belum ada blind-index/enkripsi kolom, kebijakan retensi, dan kontrol akses per role.
6. **Notifikasi WhatsApp pengambilan** ada dasar WA/outbox, tapi belum workflow "siap diambil -> hubungi WA -> tandai diberitahu" yang terikat status pickup.
7. **Performa:** perlu audit before/after (lihat `docs/performance-audit.md`).

## Risiko perubahan (untuk phase berikutnya)

- Perubahan auth/admin token berisiko memutus sesi admin existing.
- `server/store.ts` sangat besar (~5136 baris) dan jadi pusat data; perubahan schema harus lewat migrasi + mapping aman.
- Banyak route admin memeriksa auth manual; migrasi ke RBAC harus menyentuh banyak handler dengan hati-hati.
- Jangan rewrite total `/admin` atau schema; lakukan incremental.
