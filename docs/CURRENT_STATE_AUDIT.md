# INTORMA — Current State Audit (Blueprint v4 · Fase 0)

**Tanggal audit:** 28 Desember 2026  
**Repository:** `C:\Users\Deskprint\.gemini\antigravity\scratch\intorma-upgrade`  
**Branch / HEAD:** `feat/nextjs-migration` (`1d8380e`, 26 Des 2026)  
**Baseline:**
- `node scripts/recovery/restore-mutations.mjs --check` → `tidak ada sisa mutasi.` (exit 0)
- `npm run lint` (`tsc --noEmit`) → **exit 0**
- `npm test` → **1.327/1.327 lulus, 0 gagal** (46,4 detik, exit 0)
- Catatan working tree awal: `api/index.js` modified (build meta commit `82feeda7` → `f0668c0b`; tidak diedit manual)

## 1. Ringkasan Eksekutif

INTORMA sudah berada jauh di atas aplikasi pemesanan sederhana: tersedia dua permukaan web aktif (**Vite 8 + React 19 + Express 5** di `src/` + `server/`, dan **Next.js 15 App Router** di `app/`), 18 migrasi PostgreSQL aditif (`0001`–`0018`), RBAC 6 role (`OWNER`, `ADMIN`, `DESIGNER`, `PRODUCTION`, `INVENTORY_QC`, `FIELD_TEAM`), token sesi admin ber-`jti` yang bisa dicabut (`admin_sessions`), gerbang ACC desain bertoken (`order_proofs`), DP bertahap (`0016`), antrean notifikasi (`0017`), integrasi Midtrans + Google Drive + Web Push + WhatsApp (Fonnte/Meta/OpenWA/GoWA), serta ratusan engine kalkulasi murni di `src/lib/`.

Namun dibandingkan **Blueprint v4 (Bab 1–60)**, terdapat beberapa **celah P0 (keamanan/gerbang)** dan **gap arsitektural utama** (Owner-configurable control center, payroll/UMK engine, modul HR/absensi, AR/collection, accounting ledger, asset maintenance, system health/incident).

## 2. Status Fitur terhadap Blueprint v4

| Area Blueprint | Status | Bukti Kode |
|---|---|---|
| Customer self-service, katalog, kalkulator, order, lacak, portal | **Berjalan** | `app/katalog`, `app/kalkulator`, `app/order`, `app/lacak`, `app/portal`, `src/pages/customer/*`, `server/routes/orders.ts` |
| Upload file privat (Google Drive + signed URL + quota + claim window) | **Berjalan (perlu hardening kecil)** | `server/routes/drive.ts` — catatan: `GET /api/upload/:code` masih membaca `req.get('x-customer-wa')` langsung alih-alih `resolveCustomerCaller(req).wa` |
| Auth admin, sesi ber-`jti`, logout revokasi, RBAC server-side | **Berjalan (6 role)** | `server/lib/middleware.ts`, `server/lib/admin-sessions.ts`, `src/lib/rbac.ts`, `db/migrations/0009`, `0014` |
| Gerbang pembayaran, proof, desain, QC di Express `server/routes/admin.ts` | **Berjalan** | `server/routes/admin.ts` memakai `blokirMulaiProduksi`, `blokirPenyelesaianSpk`, `blokirPerubahanQc`, `sanitizeWorkflowPatch` |
| Gerbang pembayaran/proof/QC/workflow di Next.js Route Handlers `app/api/admin/*` | **Bermasalah (P0 — diperbaiki putaran ini)** | `app/api/admin/orders/[code]/route.ts` melewati `blokirPenyelesaianSpk`; `app/api/admin/orders/bulk/route.ts` melewati `canTransition`, `blokirMulaiProduksi`, & `blokirPenyelesaianSpk`; `app/api/admin/orders/[code]/workflow/route.ts` mengizinkan `spk:draft`/`production:update` langsung mengunci `design_stage='siap'` tanpa `design:final_check`, tanpa `sanitizeWorkflowPatch`, & tanpa riwayat server |
| Inventaris & pengadaan (supplier, PO, penerimaan parsial, stocktake, audit mutasi) | **Berjalan (tanpa reservasi SPK)** | `server/routes/admin.ts` (`/api/admin/inventory/*`, `/api/admin/procurement`, `/api/admin/suppliers`, `/api/admin/purchase-orders`), `src/lib/inventory.ts`, `src/lib/procurement.ts`, `src/lib/stok-audit.ts` |
| Pembayaran (Midtrans webhook dedupe, manual proof, DP kalkulasi) | **Sebagian** | `server/routes/payment.ts`, `db/migrations/0013`, `0016`, `src/lib/dp-payment.ts` — belum ada tabel invoice/payment allocations/refund/credit note/collection terpisah |
| SPK & workflow desain | **Berjalan (1 SPK per order)** | `src/lib/workflow.ts`, `src/lib/spk-engine.ts`, `server/lib/spk-pdf.ts` — belum mendukung multi-item order → multi-SPK terpisah |
| Checklist shift harian (`/admin/shift`) | **Mock/lokal (`localStorage`)** | `app/admin/shift/page.tsx` menyimpan progres ke `localStorage`, belum terhubung ke DB/absensi |
| Keuangan, biaya mesin, prioritas (`/admin/keuangan`, `/admin/mesin`) | **Kalkulator client-side** | Belum ada ledger kas/bank, expense request, reimbursement, job costing aktual, atau asset maintenance DB-backed |
| Owner Control Center (Bab 46–60) | **Belum ada (dibangun fondasinya putaran ini)** | `app/api/admin/settings/route.ts` & `app/admin/pengaturan/page.tsx` hanya mengatur 9 field `PaymentSettings` + user + backup JSON |
| Rule Builder & Workflow Builder berbasis allowlist (Bab 51–52) | **Belum ada (engine dasar dibangun putaran ini)** | Belum ada `business_rules`, `workflow_definitions`, atau evaluasi allowlist deterministik |
| HR, Payroll, UMK/UMP, THR, Training & Kompetensi (Bab 20, 31–45) | **Belum ada (engine + master UMK dibangun putaran ini)** | Hanya ada helper kecil `calculateOvertimePay` (`src/lib/work-shift.ts`) tanpa validasi UMK, grade/salary band, PKWT/PKWTT, THR, atau periode lock |
| System Health, Incident Management, DLQ | **Sebagian** | Diagnostik gateway & audit log (`/admin/sistem`, `/api/admin/integrations`), `notification_queue` (`0017`) — belum ada `system_errors`/`system_incidents`/`dead_letter_events` |
| Role tambahan Blueprint (HR, Finance, Purchasing, Accounting, Maintenance) | **Belum ada** | Saat ini 6 role (`OWNER`, `ADMIN`, `DESIGNER`, `PRODUCTION`, `INVENTORY_QC`, `FIELD_TEAM`) |

## 3. Daftar Gap Berdasarkan Prioritas (P0 / P1 / P2 / P3)

### P0 — Keamanan, Gerbang Transaksi, & Guardrails
1. **Next.js `PATCH /api/admin/orders/[code]`** tidak menegakkan `blokirPenyelesaianSpk` (proof approval, desain siap/terverifikasi, QC, tim lapangan) saat status diubah ke `selesai`.
2. **Next.js `POST /api/admin/orders/bulk`** tidak menegakkan `canTransition`, `blokirMulaiProduksi`, dan `blokirPenyelesaianSpk`.
3. **Next.js `PATCH /api/admin/orders/[code]/workflow`** tidak memisahkan izin `design:final_check`, melewati `sanitizeWorkflowPatch`, dan tidak mencatat `workflow.history` dari server.
4. **Express `GET /api/upload/:code`** memakai header mentah `x-customer-wa` alih-alih `resolveCustomerCaller(req).wa`.
5. **`UPLOAD_TOKEN_SECRET`** fallback ke `ADMIN_SECRET` bila kosong (`server/env.ts:138`). Belum diputus sepihak agar tidak mematahkan deployment pemilik tanpa env baru; dicatat sebagai tindakan pemilik.
6. **Hard-delete `DELETE /api/admin/orders/:code`** masih ada untuk kompatibilitas kontrak lama; kebijakan Blueprint v4 menyarankan pembatalan/void beralasan daripada penghapusan permanen.
7. **Autentikasi pelanggan** (`/api/customer/auth`) masih berbasis nomor WA tanpa OTP (dikenal di `docs/security/current-state.md` C1).

### P1 — Fondasi Owner-Configurable, Master Data, & Core Ops
1. **Configuration Registry berversi** (`config_definitions`, `config_versions`, `config_change_requests`, `config_approvals`, `config_publish_events`, `config_audit_logs`) — **fondasi dibangun pada putaran ini (`0019`)**.
2. **Owner Control Center UI** untuk mengelola kebijakan bisnis, melihat asal nilai (`default` vs `override`), preview/simulasi dampak, publish, rollback, dan penanda eksplisit fitur *"Belum didukung — perlu pengembangan"*.
3. **Master UMK/UMP berversi** (`wage_minimum_rules`) dengan `NEEDS_VERIFICATION` dan kewajiban dokumen SK resmi.
4. **Payroll & Validation Engine murni** (Addendum v3 Bab 31–36, seluruh 15 skenario uji Bab 42).
5. **Business Rule Engine berbasis allowlist** (Bab 51) tanpa `eval`/JS/SQL bebas.
6. **Invoice, Payment Allocations, AR/Collection** terpisah dari kolom `orders.paid` / `orders.dp_amount`.
7. **Multi-item order & multi-SPK** (saat ini 1 order = 1 service + 1 SPK).

### P2 — HR Operasional, Procurement Lanjutan, Costing, Maintenance, Observability
1. Tabel & API karyawan (`employees`, `employment_records`, `salary_assignments`, `attendance_events` append-only, `leave_requests`, `overtime_requests`, `payroll_periods`, `payslips`).
2. Reservasi stok per SPK, pemakaian aktual vs waste/scrap, dan three-way match PO/GR/supplier invoice.
3. Kas/bank, kas kecil, expense request, reimbursement, job costing aktual, tutup periode.
4. Manajemen aset/mesin, jadwal preventive maintenance, tiket kerusakan, downtime blocking.
5. `system_errors`, `system_incidents`, dead-letter queue, alert P0/P1, dan tombol "Laporkan Masalah".

### P3 — Otomasi Lanjutan & AI Assistant
1. Integrasi WhatsApp Business resmi/otomatis berbasis event outbox penuh & opt-out.
2. Sinkronisasi arsip Google Drive terstruktur & impor fingerprint absensi.
3. Asisten AI untuk klasifikasi brief/pre-flight dengan verifikasi manusia.

## 4. Risiko & Catatan Operasional Penting

- **Dual runtime (`vite/express` + `next`):** setiap perbaikan keamanan/gerbang wajib diterapkan di **kedua** jalur (`server/routes/*` dan `app/api/*`) agar tidak ada pintu belakang.
- **Database produksi vs migrasi:** `ensureNeonSchema()` di `server/store.ts` adalah jalur startup runtime; setiap tabel/kolom baru harus dibuat **serempak** di `db/migrations/` (aditif + `.down.sql`) dan `ensureNeonSchema()` agar paritas terjaga.
- **Secret pemilik:** jangan pernah menulis `ADMIN_PASSWORD`, `CRON_SECRET`, `ABLY_API_KEY`, atau secret gateway ke repo atau log.
