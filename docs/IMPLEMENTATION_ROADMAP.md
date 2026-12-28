# INTORMA — Implementation Roadmap (Blueprint v4)

**Diperbarui:** 28 Desember 2026

| Fase / Gelombang | Lingkup | Status | Keluaran / Syarat Selesai |
|---|---|---|---|
| Gelombang 1 — Audit & P0 Security | Audit kode/rute/DB/RBAC/workflow/hardcode, samakan gerbang proof/desain/QC di Next.js API, `resolveCustomerCaller` di `drive.ts` | **Selesai (commit `4717965`)** | 15 dokumen wajib di `docs/`, tes `next-security-gates.test.ts` |
| Gelombang 1 — Config Registry & Rule/Payroll Engine (`0019`) | Configuration Registry berversi (`0019`), guardrail terkunci, Owner Control Center UI, Rule Engine allowlist (`rule-engine.ts`), Master UMK + Payroll Engine (`payroll-engine.ts`) | **Selesai (commit `4717965`)** | PGlite `0019`, 15/15 uji payroll Bab 42; Kalbar 2027 masih `draft` / `NEEDS_VERIFICATION` |
| Gelombang 2 — Config Wiring & HR/AR/Insiden (`0020`) | Wiring `design.default_revision_quota`, `production.daily_capacity`, `workflowAlerts` thresholds; Vite Control Center; migrasi `0020` (HR, absensi append-only, lembur, cuti, payroll periode, AR, insiden) | **Selesai (commit `4717965`)** | PGlite `0020`, `ops-and-config-wiring.test.ts` |
| Gelombang 3 — Kas/Aset/Reservasi/Training (`0021`) | Migrasi `0021` (akun kas, `cash_transactions`, tutup kas beralasan, job costing confidence, aset & tiket maintenance, reservasi stok SPK, program training & kompetensi `L0`–`L4`) | **Selesai (commit `4717965`)** | PGlite `0021`, `ops-ext-wave3.test.ts` |
| Gelombang 4 — Paritas Vite SPA & Multi-SPK/Rules (`0022`) | Halaman Vite SPA `/admin/hr`, `/admin/penagihan`, `/admin/insiden`, `/admin/aset-training`; migrasi `0022` (`order_items`, `work_orders`, `custom_field_definitions`, `business_rules`, `workflow_definitions`) + Express `/api/admin/v4` | **Selesai (commit `aaf2513`)** | PGlite `0022`, `v4-meta-wave4.test.ts` (1.363/1.363 tes lulus) |
| Gelombang 5 — UI Multi-SPK/Rules, HR Lengkap, Live Policies & Font Bundled | Next.js `app/api/admin/v4/route.ts`, UI `/admin/rules-spk` (Vite & Next.js), tab lengkap HR (absensi/koreksi/lembur/cuti/reopen payroll), `policies` live di `/api/bootstrap`, bundel lokal `@fontsource-variable/geist` di Vite SPA | **Selesai (commit `130a14b`)** | `v4-wave5.test.ts`, lint/build/next:build exit 0, 1.364/1.364 tes lulus |
| Gelombang 6 — Interaktif Kas/Aset/Stok/Training, AR Dispute, Insiden & Cap Diskon/Lead Time | Tab interaktif penuh `/admin/aset-training`, update status insiden `/admin/insiden`, log penagihan & dispute pause `/admin/penagihan`, guardrail `billing.max_discount_percent_admin` & default `inventory.reorder_lead_days` | **Selesai (commit `fd731a7`)** | `v4-wave6.test.ts`, lint/build/next:build exit 0, 1.365/1.365 tes lulus |
| Gelombang 7 — Remidiasi Audit Remote (Guard 401, `/varian` Dev-Only, Font Lokal, Ruang Pemilik & Copywriting) | `ApiHttpError` + `adminFetch()` auto-redirect `/admin/login` di 6 halaman admin & `useAdminData`; `/varian` dikunci `import.meta.env.DEV`; hapus CDN Google Fonts di `index.html`; KPI AR/Kas/Insiden/Aset + pintasan inti di `/admin/pemilik`; bahasa Indonesia bersih tanpa jargon/enum mentah | **Selesai (commit `be52202`)** | `admin-auth-guard.test.ts`, lint/build/next:build exit 0, 1.369/1.369 tes lulus |
| Gelombang 8 — Form Verifikasi UMK, Fix Export Auth, Tab Audit & Toleransi Hadir | Form tambah/edit/verifikasi SK pada tab `UMK` + tombol `Ekspor Pengaturan` via `adminFetch` + tab `Riwayat Audit` di `AdminControlCenterPage`; hapus metadata `/varian` & selaraskan judul Pusat Kebijakan di `route-meta.ts`; wiring `hr.late_tolerance_minutes` ke `recordAttendance()` | **Selesai (verifikasi penuh lulus)** | `v4-wave8.test.ts`, lint/build/next:build exit 0, 1.370/1.370 tes lulus |
| Fase Lanjutan / Keputusan Pemilik | Role baru (`HR`, `FINANCE`, `PURCHASING`, `ACCOUNTING`, `MAINTENANCE`) di `ROLE_KEYS`, OTP pelanggan, `UPLOAD_TOKEN_SECRET` terpisah, migrasi staging/prod `0019`–`0022`, WhatsApp Business API otomatis, AI assistant human-in-the-loop | Backlog | Menunggu keputusan pemilik & verifikasi SK Gubernur UMK Kalbar 2027 |

## Syarat Sebelum Deploy Produksi

1. Verifikasi nilai `UMK` terhadap salinan SK Gubernur asli sebelum mengubah `verification_status` dari `draft` ke `verified`.
2. Konfigurasi `ADMIN_SECRET`, `UPLOAD_TOKEN_SECRET` terpisah, dan `CRON_SECRET` di environment hosting oleh pemilik.
3. Jalankan migrasi `0019`–`0022` secara terkontrol (staging → produksi) dan verifikasi uji restore backup.
4. Persetujuan eksplisit Owner sebelum mengaktifkan kebijakan `critical` terhadap transaksi atau payroll riil.
