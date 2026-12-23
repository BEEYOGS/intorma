# in.torma — Kondisi Arsitektur Saat Ini

> Dokumen Fase 0 (lihat `INTORMA_MASSIVE_UPGRADE_PLAN.md`, P0-01).
> Tujuan: memberi peta jujur tentang apa yang sudah ada sebelum perubahan besar,
> supaya tidak ada modul yang diduplikasi dan fitur yang berjalan tidak rusak.
>
> Terakhir diperbarui: 5 Desember 2026, setelah batch workflow desain, QC, tim lapangan,
> kalender kampanye, direktori vendor, dan tipografi Geist.

## 1. Ringkasan

in.torma adalah situs studio desain & cetak yang sekaligus menjadi **sistem operasi bisnis
cetak**: katalog + kalkulator harga, pemesanan, pelacakan pesanan, pembayaran (Midtrans +
transfer manual), produksi, inventori, pengadaan, CRM pelanggan, promo, ulasan, dan
notifikasi WhatsApp/web push — semuanya dalam satu aplikasi React + Express.

| Aspek | Pilihan saat ini |
| --- | --- |
| Frontend | React 19 + TypeScript, Vite 8 (Rolldown), Tailwind 4, routing SPA ringan buatan sendiri (`src/lib/router.tsx`) |
| Backend | Express 5 (`server/app.ts`), satu proses Node, tanpa framework ORM |
| Database | Postgres via `pg` — kompatibel Neon, Supabase, atau server rumah |
| Fallback lokal | JSON store di `.data/intorma-store.json` bila `DATABASE_URL` kosong |
| Deploy | Vercel: `dist/` statis + `api/index.js`; bisa juga self-host Node + Postgres rumah |
| Bahasa | Seluruh kode, komentar, pesan error, dan UI berbahasa Indonesia |

## 2. Peta Direktori

```
server.ts                 Titik masuk dev/self-host (Express + Vite middleware)
server/
  app.ts                  Factory createApiApp(): helmet, body parser, logger, mount router
  api-entry.ts            Handler Vercel yang membungkus createApiApp()
  env.ts                  Pembacaan & validasi environment (satu sumber konfigurasi)
  store.ts                Lapisan data tunggal (~100 method): Postgres + fallback JSON
  logger.ts               Logger JSON terstruktur + request id
  routes/                 public, quote, orders, payment, drive, wa, customers, reviews, admin, push
  gateways/               midtrans, whatsapp, drive, push, notifications
  lib/                    middleware (auth), responses, validate, rate-limit
src/
  App.tsx                 Registrasi rute SPA (lazy loaded)
  pages/customer/         Home, Catalog, Calculator, Order, Track, Portal, Nota, Reviews, FAQ, Favorites, Download
  pages/admin/            Login, Owner, Orders, Studio, Field, Calendar, Vendors, Services, Payments,
                          Customers, Inventory, Procurement, Promos, Reviews, Analytics, Settings, Physics, System
  components/             44 komponen UI (shell admin, input, dialog, command palette, dsb.)
  lib/                    Mesin harga, tipe domain, API client, util format/status/analitik, kapasitas studio, fisika cetak, fuzzy command
db/migrations/            Skema Postgres — SATU-SATUNYA sumber perubahan skema (berpasangan .down.sql)
db/schema.sql             DEPRECATED. Arsip sejarah; tidak dirujuk kode dan sudah menyimpang. Jangan dipakai.
docs/                     Dokumentasi arsitektur, QA, keamanan (mulai Fase 0)
```

## 3. Permukaan API

Sekitar 70 route HTTP di 10 router. Semua route admin berada di bawah `/api/admin/*`.

| Router | Jumlah | Tanggung jawab |
| --- | --- | --- |
| `routes/admin.ts` | 35 | CRUD pesanan, layanan, promo, pelanggan, inventori, pengadaan, pengaturan, audit, login |
| `routes/orders.ts` | 10 | Buat pesanan, lacak, pesan, proof, pembatalan |
| `routes/wa.ts` | 6 | Webhook WhatsApp (Fonnte/Meta/OpenWA), balasan admin, outbox |
| `routes/public.ts` | 5 | `/api`, `/api/health` (+ metadata build), `/api/bootstrap`, `/api/studio/capacity`, validasi promo |
| `routes/drive.ts` | 4 | Verifikasi link Drive, upload, callback OAuth |
| `routes/push.ts` | 4 | Konfigurasi, subscribe, unsubscribe, tes web push |
| `routes/payment.ts` | 3 | Charge Midtrans, status, webhook |
| `routes/customers.ts` | 2 | Lookup pelanggan, auth portal |
| `routes/quote.ts` | 1 | **Baru:** kalkulasi harga resmi di server |
| `routes/reviews.ts` | 1 | Kirim ulasan |

## 4. Model Data

> **Koreksi fakta.** Dokumen ini dulu menyebut tabel "di `db/schema.sql` (Postgres)". Itu keliru dan
> berbahaya: `db/schema.sql` sudah DEPRECATED, tidak dirujuk kode, dan **tidak** membuat skema
> produksi. Skema runtime dibuat oleh `ensureNeonSchema()` / `ensureChatSchema()` di
> `server/store.ts`, sedangkan perubahan skema yang sah wajib lewat `db/migrations/NNNN-*.sql`
> (dijalankan `scripts/db-migrate.mjs`). Diverifikasi dari sumber: `ensureNeonSchema` membuat
> **29 tabel**. Daftar di bawah adalah ringkasan yang sudah diselaraskan.

Tabel yang dikelola di Postgres (dibuat `ensureNeonSchema()`, diubah lewat `db/migrations/`):

| Tabel | Isi |
| --- | --- |
| `services`, `service_option_groups`, `service_options` | Katalog & aturan harga (model `flat`/`per_unit`/`area`, grup opsi `single`/`multi`/`count`/`breakdown`) |
| `orders` | Pesanan + `snapshot` harga, `status`, tenggat, `access_token`, `client_request_id`, `payment_status`, `workflow` (JSONB), `qc` (JSONB) |
| `order_messages`, `order_proofs`, `payments` | Komunikasi per pesanan, bukti kerja, pembayaran (Midtrans & manual) |
| `customers`, `reviews`, `promo_codes` | CRM, ulasan, diskon |
| `app_settings` | Pengaturan pembayaran & studio (satu baris) |
| `inventory_items`, `inventory_movements`, `suppliers`, `purchase_orders` | Inventori & pengadaan |
| `wa_outbox` | Antrean pesan WhatsApp keluar + status kirim |
| `uploads` | Metadata file yang diunggah |
| `admin_accounts` | Akun admin (scrypt hash, `role`, `token_version`, `active`), peran tambahan di `admin_account_roles` |
| `audit_log` | Jejak aksi admin & sistem |
| `conversations`, `conversation_members`, `chat_conversations`, `chat_conversation_members`, `chat_messages` | Chat pelanggan↔studio (`chat_*` = bentuk terkini; `conversations`/`conversation_members` = bentuk lama yang masih dikonvergensikan runtime) |
| `notifications`, `notification_preferences`, `quiet_push_queue` | Lonceng notifikasi, preferensi, dan antrean kirim di luar jam tenang |
| `order_code_counters`, `push_subscriptions` | Penomoran pesanan, langganan web push |

`schema_migrations` hanya dibuat oleh `scripts/db-migrate.mjs` saat migrasi dijalankan, bukan oleh
`ensureNeonSchema()`. `auth_rate_limits` disebut di `db/schema.sql` yang DEPRECATED dan **tidak
dibuat** oleh kode mana pun — pembatas login berjalan di memori, jadi batas itu **hilang setiap
instance serverless dimulai ulang**. Jangan menganggapnya ada sampai ada migrasi dan implementasi.

Semua akses data melewati `storeRepo` di `server/store.ts`; tidak ada query SQL di route.
Store memilih backend sekali saat modul dimuat: Postgres bila `DATABASE_URL` terisi,
selain itu JSON file.

## 5. Autentikasi & Otorisasi (ringkas)

- **Admin**: token HMAC stateless (`signAdminToken`) berisi aktor, waktu kedaluwarsa (7 hari),
  nonce, dan tanda tangan `HMAC-SHA256(ADMIN_SECRET)`. Dikirim sebagai `Authorization: Bearer`.
  Token disimpan di `sessionStorage` (`setAdminToken`) agar refresh tidak memaksa login,
  tetapi tidak dibagikan ke tab lain dan hilang saat tab ditutup.
- **Pelanggan**: identitas = nomor WhatsApp yang dikirim di header `x-customer-wa`.
  Pesanan hanya terbuka bila nomor cocok (`isOrderOwnedBy`) atau pemanggil admin.
- **Password admin**: hash scrypt di `admin_accounts`; fallback `ADMIN_PASSWORD` env
  dibandingkan dengan `timingSafeEqual`.

Detail dan daftar celah ada di `docs/security/current-state.md`.

## 6. Integrasi Eksternal

| Integrasi | Modul | Status tanpa kredensial |
| --- | --- | --- |
| Midtrans Core API (charge, status, webhook) | `server/gateways/midtrans.ts` | Nonaktif; UI menampilkan transfer manual |
| WhatsApp (OpenWA / Meta Cloud API / Fonnte) | `server/gateways/whatsapp.ts` | Pesan dilewati, tetap dicatat di `wa_outbox` |
| Google Drive (OAuth / service account) | `server/gateways/drive.ts` | Verifikasi manual link |
| Web Push (VAPID) | `server/gateways/push.ts` | Tombol notifikasi disembunyikan |
| Cron pengingat pembayaran | `GET /api/cron/reminders` | Butuh `CRON_SECRET` atau `ALLOW_LOCAL_CRON=1` |

Nama variabel environment ada di `.env.example`; nilai rahasia tidak pernah ditulis di repo.
Panduan Postgres rumah dan OpenWA ada di `docs/setup/self-host-dan-whatsapp.md`.

## 7. Alur Build & Deploy

```
npm run dev        # tsx server.ts (Express + Vite middleware, mode pengembangan)
npm run lint       # tsc --noEmit
npm test           # tsx --test src/lib/*.test.ts server/routes/*.test.ts
npm run build      # build:web (vite build) + build:api (vite SSR -> api/index.js)
```

Plugin `plugins/build-info.ts` mengisi `__BUILD_*` untuk server, menyediakan modul
virtual `virtual:build-info` untuk UI, dan menulis `dist/build-info.json`.

`api/index.js` dan `dist/` adalah artefak build: jangan diedit manual dan jangan
diselesaikan konfliknya dengan tangan — jalankan `npm run build`.

## 8. Batasan yang Disengaja

- Akun admin bisa punya beberapa peran (`admin_account_roles`, migrasi 0009); route
  menegakkan izin per peran lewat `checkAdminPermission` dan `src/lib/rbac.ts`, dengan
  `OWNER` memegang semua izin.
- Kalkulator menghitung harga di klien dengan mesin yang sama (`src/lib/pricing.ts`),
  lalu server menghitung ulang saat pesanan dibuat; `POST /api/quote` kini menyediakan
  angka resmi untuk verifikasi dan simulator admin.
- Belum ada sistem antrean kerja terpisah: pekerjaan berat (WA, push) dijalankan
  dalam request atau cron.
- Repo memakai satu lockfile `package-lock.json` (npm). `api/index.js` memuat timestamp
  build, jadi diff artefak berubah setiap kali build — bukan perubahan logika.
