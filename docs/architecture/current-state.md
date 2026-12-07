# in.torma — Kondisi Arsitektur Saat Ini

> Dokumen Fase 0 (lihat `INTORMA_MASSIVE_UPGRADE_PLAN.md`, P0-01).
> Tujuan: memberi peta jujur tentang apa yang sudah ada sebelum perubahan besar,
> supaya tidak ada modul yang diduplikasi dan fitur yang berjalan tidak rusak.
>
> Terakhir diperbarui: 8 Desember 2026, setelah pemasangan 19 komponen Vue Bits
> pada permukaan publik Vue, di atas migrasi UI/UX hybrid Vue 3 + React dan
> penyelarasan shell publik/admin.

## 1. Ringkasan

in.torma adalah situs studio desain & cetak yang sekaligus menjadi **sistem operasi bisnis
cetak**: katalog + kalkulator harga, pemesanan, pelacakan pesanan, pembayaran (Midtrans +
transfer manual), produksi, inventori, pengadaan, CRM pelanggan, promo, ulasan, dan
notifikasi WhatsApp/web push — semuanya dalam satu aplikasi hybrid Vue + React + Express.

| Aspek | Pilihan saat ini |
| --- | --- |
| Frontend | Vue 3.5 + TypeScript untuk beranda, katalog, ulasan, FAQ; React 19 + TypeScript untuk kalkulator, pesanan, pelacakan, portal, nota, dan seluruh konsol admin. Keduanya berbagi token desain Tailwind 4. |
| Animasi/UI | `motion-v` + 19 komponen Vue Bits aktif (ditambah komponen pendukung) yang divendor di `src/home/components/vuebits/`; GSAP dipakai terbatas di halaman React yang membutuhkan animasi produk. Admin/owner tetap memakai design system React. |
| Routing | Satu entry (`src/entry.ts`) memilih shell Vue atau React; tiap shell punya router SPA ringan sendiri (`src/home/lib/router.ts` dan `src/lib/router.tsx`). |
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
  entry.ts                Pemilih shell: rute Vue dimuat via src/home/boot.ts, sisanya src/main.tsx
  App.tsx                 Registrasi rute SPA React (lazy loaded; tanpa rute milik Vue)
  home/                   Shell Vue 3 + vue-bits: App, router, preferences, halaman dan komponen
  pages/customer/         Calculator, Order, Track, Portal, Nota, Favorites, Download di React;
                          versi React lama Home/Catalog/Reviews/FAQ tidak lagi dirutekan
  pages/admin/            Login, Owner, Orders, Studio, Field, Calendar, Vendors, Services, Payments,
                          Customers, Inventory, Procurement, Promos, Reviews, Analytics, Settings, Physics, System
  components/             44 komponen UI (shell admin, input, dialog, command palette, dsb.)
  lib/                    Mesin harga, tipe domain, API client, util format/status/analitik, kapasitas studio, fisika cetak, fuzzy command
db/schema.sql             Skema Postgres (migrasi idempoten, dijalankan otomatis)
docs/                     Dokumentasi arsitektur, QA, keamanan (mulai Fase 0)
```

### 2.1 Batas Vue–React

| Rute | Shell | Alasan |
| --- | --- | --- |
| `/`, `/katalog`, `/ulasan`, `/faq` | Vue 3 | Halaman presentasi/konten; cocok untuk animasi vue-bits, transisi, dan tipografi editorial. |
| `/kalkulator`, `/order`, `/lacak`, `/lacak/*`, `/favorit`, `/masuk`, `/portal`, `/download`, `/aplikasi`, `/app`, `/nota/*` | React 19 | Form, state kompleks, unggah file, pembayaran, dan alur pelanggan yang sudah teruji. |
| `/admin/*` | React 19 | Konsol operasional dengan data, auth, dan workflow yang tidak boleh diduplikasi. |

Aturan yang dijaga: shell Vue tidak pernah mengimpor modul React (dan sebaliknya); hanya
satu framework yang melakukan mount ke `#root`; tautan antar-shell memicu navigasi dokumen
penuh; metadata halaman Vue memakai `src/lib/route-head.ts`. Detail ada di
`docs/architecture/frontend-vue-react.md`.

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

Tabel di `db/schema.sql` (Postgres):

| Tabel | Isi |
| --- | --- |
| `services`, `service_option_groups`, `service_options` | Katalog & aturan harga (model `flat`/`per_unit`/`area`, grup opsi `single`/`multi`/`count`/`breakdown`) |
| `orders` | Pesanan + `snapshot` harga, `status`, tenggat, `access_token`, `client_request_id`, `payment_status`, `workflow` (JSONB), `qc` (JSONB) |
| `order_events`, `order_files`, `payments` | Riwayat status, file pesanan, pembayaran (Midtrans & manual) |
| `customers`, `reviews`, `promo_codes` | CRM, ulasan, diskon |
| `app_settings` | Pengaturan pembayaran & studio (satu baris) |
| `inventory_items`, `inventory_movements`, `suppliers`, `purchase_orders` | Inventori & pengadaan |
| `wa_outbox` | Antrean pesan WhatsApp keluar + status kirim |
| `uploads` | Metadata file yang diunggah |
| `admin_accounts` | Akun admin (scrypt hash, `role`, `token_version`, `active`) |
| `audit_log` | Jejak aksi admin & sistem |
| `order_code_counters`, `auth_rate_limits`, `push_subscriptions`, `schema_migrations` | Penomoran pesanan, pembatas login, langganan push, versi skema |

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
npm run build      # build:web (dist/) + build:api (api/index.js) + build:server (dist-server/server.js)
```

Plugin `plugins/build-info.ts` mengisi `__BUILD_*` untuk server, menyediakan modul
virtual `virtual:build-info` untuk UI, dan menulis `dist/build-info.json`.

`api/index.js` dan `dist/` adalah artefak build: jangan diedit manual dan jangan
diselesaikan konfliknya dengan tangan — jalankan `npm run build`.

## 8. Batasan yang Disengaja

- Satu peran admin (belum ada pembatasan per-peran di route).
- Kalkulator menghitung harga di klien dengan mesin yang sama (`src/lib/pricing.ts`),
  lalu server menghitung ulang saat pesanan dibuat; `POST /api/quote` kini menyediakan
  angka resmi untuk verifikasi dan simulator admin.
- Belum ada sistem antrean kerja terpisah: pekerjaan berat (WA, push) dijalankan
  dalam request atau cron.
- Repo memakai satu lockfile `package-lock.json` (npm). `api/index.js` memuat timestamp
  build, jadi diff artefak berubah setiap kali build — bukan perubahan logika.
