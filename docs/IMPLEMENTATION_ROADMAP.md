# INTORMA — Implementation Roadmap (Blueprint v4)

**Diperbarui:** 28 Desember 2026

| Fase | Lingkup | Status | Keluaran / Syarat Selesai |
|---|---|---|---|
| Fase 0 & Tahap A | Audit kode, route, DB, RBAC, workflow, hardcode policy | **Selesai (putaran ini)** | `CURRENT_STATE_AUDIT.md`, `ROUTES_AND_MODULES.md`, `DATABASE_MAP.md`, `ORDER_WORKFLOW.md`, `CONFIGURATION_AUDIT.md`, `role-permission-matrix.md` |
| P0 Security & Gate Parity | Samakan gerbang pembayaran/proof/desain/QC di Next.js API & `resolveCustomerCaller` di `drive.ts` | **Selesai (putaran ini)** | Tes integrasi membuktikan bypass ditolak 403/409/400 |
| Tahap B (v4) | Configuration Registry berversi (`0019`), cache invalidation via `config_version`, lifecycle draft→preview→publish→rollback, audit append-only, Owner Control Center UI | **Selesai (putaran ini)** | PGlite test, API RBAC test, unit test lifecycle & guardrail lock |
| Tahap D Awal (v4) | Rule Engine allowlist deterministik (`src/lib/rule-engine.ts`) | **Selesai (putaran ini)** | Nol `eval`, deteksi konflik, cooldown/idempotency, blokir bypass approval |
| Addendum v3 Core | Master UMK (`wage_minimum_rules`), Payroll & Legal Validation Engine (`src/lib/payroll-engine.ts`) | **Selesai (putaran ini)** | 15/15 skenario uji Bab 42 lulus; Kalbar 2027 berstatus `draft` / `NEEDS_VERIFICATION` |
| Fase 1–3 Lanjutan | Role baru (`HR`, `FINANCE`, `PURCHASING`, `ACCOUNTING`, `MAINTENANCE`), OTP pelanggan, `UPLOAD_TOKEN_SECRET` wajib terpisah, `order_items`, `quotations`, `invoices`, `payment_allocations` | Berikutnya | Keputusan pemilik soal OTP & secret produksi + migrasi aditif `0020+` |
| Fase 4–6 Lanjutan | Multi-SPK per order item, jadwal mesin, reservasi stok SPK, pemakaian aktual vs waste, QC checklist template berversi | Backlog | Tidak ada SPK dilepas tanpa reservasi/keputusan bahan |
| Fase 7–8 | Pickup code, AR/collection UI & outbox, modul HR/absensi append-only/cuti/lembur/payroll run/slip gaji privat | Backlog | Payroll preview dibanding hitung manual + lock periode |
| Fase 9–10 | Kas/bank, kas kecil, reimbursement, job costing aktual, aset/maintenance mesin, system health & incident/DLQ | Backlog | Restore drill backup + alert P0/P1 |
| Fase 11 / P3 | WhatsApp Business API otomatis, sinkronisasi Drive arsip, AI assistant dengan human-in-the-loop | Backlog | Setelah seluruh modul inti stabil |

## Syarat Sebelum Deploy Produksi

1. Verifikasi nilai `UMK` terhadap salinan SK Gubernur asli sebelum mengubah `verification_status` dari `draft` ke `verified`.
2. Konfigurasi `ADMIN_SECRET`, `UPLOAD_TOKEN_SECRET` terpisah, dan `CRON_SECRET` di environment hosting oleh pemilik.
3. Jalankan migrasi `0019-config-registry.sql` secara terkontrol (staging → produksi) dan verifikasi uji restore backup.
4. Persetujuan eksplisit Owner sebelum mengaktifkan kebijakan `critical` terhadap transaksi atau payroll riil.
