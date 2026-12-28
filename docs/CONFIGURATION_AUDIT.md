# INTORMA — Configuration & Hardcoded Business Policy Audit (Tahap A)

**Diperbarui:** 28 Desember 2026  
**Acuan:** Blueprint v4 Bab 46, 54, 59–60.

Klasifikasi: **(a) Invariant/Kode** (tetap di kode demi keamanan/integritas), **(b) Kebijakan/Konfigurasi Owner** (pindah ke Configuration Registry), **(c) Master Data** (dikelola via UI modul master), **(d) Transaksi** (workflow append-only/snapshot).

| Lokasi Kode | Nilai / Aturan Saat Ini | Klasifikasi | Key Registry / Tindak Lanjut |
|---|---|---|---|
| `src/lib/catalog-data.ts` (`INITIAL_PAYMENT_SETTINGS`) | `bankName`, `bankAccount`, `bankHolder`, `waNumber`, `waDisplay`, `note`, toggle reminder/digest/reorder | **(b) Konfigurasi** | Sudah di `app_settings` sebagai fallback; daftarkan ke `billing.*` / `company.*` untuk versioning & audit |
| `src/lib/gateway-config.ts:207` | Default WA `6289617607952` & canonical URL | **(b) WA / (a) URL** | `company.whatsapp_number` (env hanya fallback awal); canonical URL keamanan origin tetap kode |
| `server/env.ts:141` | `STUDIO_DAILY_CAPACITY` default `6` (1–100) | **(b) Konfigurasi** | `production.daily_capacity` (env sebagai seed/fallback kompatibilitas) |
| `src/lib/catalog-data.ts` (`INITIAL_SERVICES`, `INITIAL_PROMOS`) | Daftar layanan, harga, opsi, promo awal | **(c) Master Data** | Sudah di tabel `services`, `service_option_groups`, `service_options`, `promo_codes` |
| `src/lib/dp-payment.ts` & `src/lib/payment-installment.ts` | Opsi DP 30/50/70/100% | **(b) Konfigurasi** | `billing.dp_min_percent` (default `50`%, dapat diubah Owner) |
| `db/migrations/0015-proof-approval-gate.sql`, `server/routes/orders.ts` | `revision_quota` default `3` | **(b) Konfigurasi** | `design.default_revision_quota` (default `3`, range `0–20`) |
| `src/lib/workflow.ts:346` | Alert verifikasi `< 24 jam`, desain belum siap `< 72 jam` | **(b) Konfigurasi** | `order.sla_critical_hours` (`24`), `order.sla_warning_hours` (`72`) |
| `src/lib/work-shift.ts` | Pembagi `173`, pengali `1.5x` / `2.0x` | **(b) Konfigurasi Legal** | `payroll.overtime_divisor` (`173`), `payroll.overtime_first_hour_mult` (`1.5`), `payroll.overtime_next_hour_mult` (`2.0`) — wajib `critical` + sumber hukum |
| `src/lib/shift-checklist.ts` | Daftar checklist buka/tutup shift | **(b) Konfigurasi** | `production.shift_open_checklist` / `production.shift_close_checklist` (roadmap Tahap C/D) |
| `src/lib/quiet-hours.ts`, `server/store.ts:936` | Default `21:00`–`07:00`, timezone `Asia/Jakarta` | **(b) Konfigurasi** | `notifications.quiet_hours_start`, `notifications.quiet_hours_end`, `company.timezone` |
| `server/routes/drive.ts:37-43` | Jendela klaim 1 jam, kuota 10 file / 300 MB per jam | **(a)/(b) Proteksi Teknis** | Tetap di kode untuk baseline keamanan; batas lanjutan dapat diparameterisasi di Tahap F |
| `server/lib/middleware.ts:32` | `ADMIN_TOKEN_TTL_MS = 7 hari` | **(a) Keamanan Inti** | Tetap di kode (kebijakan sesi keamanan) |
| `src/lib/rbac.ts` | Role & permission mapping, fail-closed | **(a) Keamanan Inti + (b) Assignment** | Enforcement tetap di kode; penugasan role per user dikelola Owner dengan proteksi anti-lockout |
| `src/lib/spk-engine.ts` (`blokirMulaiProduksi`, `blokirPenyelesaianSpk`) | Pembayaran, proof, desain, QC wajib | **(a) Guardrail Mandatory** | Dikunci `locked_guardrail` — Owner **tidak** dapat menonaktifkan dari UI |
| `server/store.ts` (`getOrCreateSecret` di `app_settings`) | Menyimpan kunci VAPID di `app_settings` | **(a) Rahasia Sistem** | **Jangan** ditampilkan atau diekspor di Owner Control Center; tetap terisolasi di secret store |
| `src/lib/referral-reward.ts`, `src/lib/wholesale-tier.ts`, `src/lib/rush-surcharge.ts`, `src/lib/tax-invoice.ts` | Persentase referral 5%/50rb, diskon grosir, rush surcharge, tarif pajak | **(b) Konfigurasi** | Terinventarisasi untuk migrasi bertahap ke registry (`pricing.*`, `billing.*`) — lihat `HARDCODED_BUSINESS_RULES_REMEDIATION.md` |
| `src/lib/pricing.ts` (`MAX_COUNT_PIECES = 10_000`, `width > 2000 cm`) | Batas sanitasi input | **(a) Keamanan Input** | Tetap di kode sebagai batas aman |
| `app/admin/keuangan/page.tsx`, `app/admin/mesin/page.tsx` | Contoh nilai awal input kalkulator | **(d) Input Simulasi** | Hanya nilai awal form simulasi UI, bukan kebijakan backend |

## Temuan Penting

1. **Tidak ada lagi alasan menanam nilai kebijakan baru** sebagai angka/teks tetap di frontend atau backend — semua kebijakan baru wajib masuk `src/lib/config-registry.ts`.
2. **Pemisahan rahasia vs konfigurasi:** `app_settings` saat ini mencampur pengaturan bisnis (`bank_name`) dan secret server (`vapid_*`). `config_definitions` / `config_versions` **menolak** penyimpanan API key/token/password dalam JSON biasa.
3. **Export non-secret:** backup konfigurasi hanya boleh mengekspor key non-secret dari `config_versions`.
