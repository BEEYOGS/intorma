# Full-Stack Upgrade Plan — in.torma (Massive)

> Status: **rencana masif, siap dibangun bertahap**
> Cakupan: **frontend + backend + database + infra + keamanan + QA + performa + mobile/desktop**
> Prinsip: jangan merusak fitur bisnis, skema DB, atau API contract tanpa persetujuan. Setiap perubahan UI menaikkan `public/sw.js`.

## 1. Visi

Bangun in.torma menjadi platform operasi desain & cetak yang premium, cepat, aman, terukur, dan dapat dijalankan
di web, PWA, Android (Capacitor), dan desktop (Tauri) dari satu codebase. Semua jalur uang server-authoritative,
semua perubahan skema versioned & reversible, semua aksi admin teraudit, semua integrasi dilaporkan status nyatanya.

## 2. Status saat ini (baseline)

- Fase A Fondasi: selesai (motion GSAP, ilustrasi, redirect domain, dashboard diagnostik, aksesibilitas, keamanan).
- Fase B Core UX: hampir selesai (motion + ilustrasi + trust strip).
- Fase C Admin & Operasional: berjalan (dashboard metrik, tabel order, papan produksi, pembayaran, audit, outbox).
- Fase D Kualitas & Performa: menunggu.
- Fase E Infrastruktur: menunggu.
- Phase 0 audit: selesai (7 migrasi, 0 drift, 7 down file; smoke 15/15; a11y 8/8; typecheck + 170+ unit test hijau).
- Cache produksi terakhir: `intorma-v64`. Branch aktif: `intorma-new-ui`. Domain kanonik: `https://in-torma.vercel.app`.

## 3. Arsitektur target

| Lapisan | Implementasi target |
| --- | --- |
| Runtime | Next.js 15 App Router, React 19, TypeScript strict |
| Hosting | Vercel (web/PWA) + Tauri (desktop) + Capacitor (Android) |
| Database | Neon Postgres, skema versioned via `scripts/db-migrate.mjs`, rollback guarded |
| Auth | Admin RBAC (`admin_accounts.role` + permission matrix); pelanggan session bertanda tangan + `token_version` |
| File | Google Drive satu folder tujuan; upload langsung (init/finalize) + zip hasil |
| Pembayaran | Midtrans/QRIS custom + transfer manual; webhook HMAC/signature-checked; settlement idempoten |
| WhatsApp | Fonnte / Meta Cloud / OpenWA; outbox durable + retry + backoff |
| Observability | `/api/health`, `/admin/dev`, audit_log, outbox dashboard, smoke + a11y CI |
| Motion | GSAP purposeful, reduced-motion safe, client-only, no decorative loops |

## 4. Domain full-stack dan deliverable

### 4.1 Frontend (web/PWA/mobile/desktop)
- Halaman publik: beranda, katalog, order, pembayaran, lacak, nota, download, install.
- Portal klien: pesanan, file, status, profil, ganti password, logout semua sesi.
- Admin: dashboard KPI/SLA, tabel order, papan produksi, pembayaran review, pelanggan, promo, ulasan, audit, notifikasi outbox, dev console.
- Komponen shared: MobileSheet, ConfirmSheet, DateField/TimeField, Toast live region, StateView, CameraCapture.
- Aksesibilitas: satu `main`, target sentuh >=48px, input >=16px, focus trap + restore, live region pembayaran.
- Responsif: 320/360/390/430/tablet/desktop tanpa overflow horizontal.
- PWA: pasif only, tanpa auto-modal, cache hanya aset publik, bump `sw.js` tiap perubahan UI.

### 4.2 Backend (API & server actions)
- Validasi server-side (panjang maksimum, format, range) untuk semua input.
- Rate limit (`auth_rate_limits`) untuk login, reset password, upload, aksi admin.
- Idempotency: pembayaran (`midtrans-*`), WA (`idempotency_key`), order (`client_request_id`).
- Audit trail untuk setiap mutasi admin/pelanggan/pembayaran.
- Permission matrix server-side (`requireAdminPermission`) untuk semua endpoint admin.
- Error handling konsisten + logging tanpa mengekspos secret.

### 4.3 Database
- Skema versioned (`schema_migrations` + `scripts/db-migrate.mjs`): plan, dry-run, apply, verify, rollback-plan, rollback.
- Tabel inti: `Product`, `Order`, `OrderItem`, `ProductionLog`, `admin_accounts`, `customers`, `uploads`, `order_files`, `promo_codes`, `reviews`, `audit_log`, `wa_outbox`, `payments`, `app_settings`.
- Migrasi idempoten; tidak ada SQL destruktif tanpa persetujuan; backup terenkripsi + restore drill.
- Index untuk query panas (status, created_at, customer, order).

### 4.4 Keamanan
- Secret server-only (`ADMIN_SECRET`, `CUSTOMER_SECRET`, OpenCode, Midtrans, Drive).
- CSP report-only (nonce injection terhambat Vercel production; tetap report-only).
- Cookie admin & pelanggan: httpOnly, sameSite, secure di production, token_version.
- Webhook: path secret dan/atau HMAC per provider.
- Upload: token terbatas, validasi mime/size, streaming langsung ke Drive.
- Rate limit + audit untuk aksi sensitif.

### 4.5 Performa
- Cache version bump per rilis UI; service worker hanya aset publik.
- Lazy load komponen berat (CommandPalette, InstallButton).
- Image optimization + format modern; bundle analysis per rilis.
- Lighthouse a11y 1.00 target pada halaman utama; overflow 0; console error 0.

### 4.6 Mobile & desktop wrapper
- Android (Capacitor): back button, notch, status bar, kamera permission eksplisit, fallback galeri.
- Desktop (Tauri): installer `.exe`/`.msi`, code signing (OV/EV pending), update channel.
- APK v1.0.3 + panduan pasang PWA di `/download`.

### 4.7 Integrasi
- OpenCode: daemon persisten + reverse proxy + env server-only; status nyata di `/admin/dev`.
- Vercel: deploy dari push branch; env per environment.
- Neon: `DATABASE_URL` pooled; migrasi dari mesin lokal.
- Google Drive: `driveEnabled()` berbasis env; satu folder tujuan.
- Fonnte/Meta Cloud: `WA_PROVIDER`; webhook + template.
- Semua status integrasi dilaporkan nyata (tidak ada sukses palsu).

## 5. Fase eksekusi

### Fase A — Fondasi (selesai)
Motion GSAP purposeful, ilustrasi katalog, redirect domain, dashboard diagnostik, aksesibilitas, keamanan dasar.

### Fase B — Core UX (hampir selesai)
Homepage, katalog, order, tracking, auth, portal mendapat motion & polish; trust strip; empty/error/loading state.

### Fase C — Admin & Operasional (berjalan)
Dashboard metrik, tabel order, papan produksi, pembayaran, audit, outbox dashboard, review pembayaran.
Tambah: motion ringan, empty/error states, loading skeleton, target 48px, table tanpa overflow.

### Fase D — Kualitas & Performa (berikutnya)
- Lighthouse (perf/a11y/best-practices/SEO) pada halaman utama & admin.
- Bundle analysis; code splitting; image optimization.
- E2E smoke (Playwright) untuk money path: order -> bayar -> lacak.
- A11y audit (axe) otomatis di CI; reduced motion verification.
- Cache strategy review; service worker versioning discipline.

### Fase E — Infrastruktur (menunggu)
- OpenCode daemon persisten (Docker/systemd) + reverse proxy + health.
- Domain kustom + sertifikat; monitoring/alerting (uptime, error rate, outbox backlog).
- Backup terjadwal terenkripsi + restore drill berkala + drill terdokumentasi.
- Release signing (OV/EV) untuk desktop; APK signing final.

## 6. Roadmap build (prioritas)

1. **P1 — Test coverage money path**: unit test payment settlement, promo math, DB integration (testcontainers/neon test branch).
2. **P2 — Admin review queue finalisasi**: UI resolusi pembalikan pembayaran (`keep_paid`/`refund_needed`) + notifikasi + audit (sebagian ada).
3. **P3 — Notification preference model**: preferensi notifikasi pelanggan/admin (email/WA) + opt-out + audit.
4. **P4 — Migration runner hardening**: dry-run wajib di CI; checksum verification; rollback drill otomatis.
5. **P5 — Perf & a11y CI**: Lighthouse CI + axe + bundle size gate.
6. **P6 — Mobile/desktop release**: signing, update channel, smoke fisik Android/Windows.

## 7. Risiko & mitigasi

| Risiko | Mitigasi |
| --- | --- |
| Perubahan UI menyembunyikan perubahan (cache lama) | Bump `sw.js` setiap rilis UI; cache-bust `?v=<sha>` |
| Wrapper APK menyimpan UI lama | Versi cache + update channel + smoke fisik |
| Kamera butuh perangkat nyata | Fallback galeri; uji di perangkat fisik sebelum rilis |
| Admin login DB belum diverifikasi | Verifikasi login + RBAC test sebelum deploy |
| Sertifikat code signing belum tersedia | Rilis unsigned/internal dulu; signing menyusul |
| Migrasi destruktif | Dry-run + review + backup sebelum apply; rollback plan |
| Secret leak | Server-only env; audit; review diff sebelum commit |

## 8. Metrik keberhasilan

- Typecheck, build, smoke 15/15, a11y 8/8 hijau di setiap rilis.
- Unit test >= 170, money path E2E hijau.
- Lighthouse a11y 1.00 halaman utama; overflow 0; console error 0.
- Outbox backlog < threshold; pembayaran settlement idempoten (no double WA).
- Migration: applied = expected, drift = 0, rollback drill lulus.

## 9. Definition of Done (per perubahan)

- `tsc --noEmit` lulus.
- `npm run build` lulus.
- `npm run test:unit` lulus.
- `npm run test:smoke` lulus (untuk perubahan yang mempengaruhi route).
- Lighthouse a11y 1.00 pada halaman terdampak (bila UI).
- Overflow 0, console error 0.
- `public/sw.js` dinaikkan bila ada perubahan UI.
- Commit/push berhasil; Vercel success; docs diperbarui.

## 10. Langkah berikutnya (eksekusi sekarang)

1. Terapkan P1: tambah unit test payment settlement & promo math (sudah ada sebagian; lengkapi edge case reversal).
2. Terapkan P2: finalisasi admin review queue (resolusi + notifikasi + audit).
3. Perbarui docs phase & cache version sesuai perubahan.
4. Jalankan typecheck, build, unit test, smoke sebelum menyatakan selesai.

## 11. Status

- Rencana: **masif & siap dibangun**
- Build fase berikutnya: **berjalan (P1/P2)**
- Tidak ada migrasi DB destruktif atau rotasi secret dalam plan ini.
