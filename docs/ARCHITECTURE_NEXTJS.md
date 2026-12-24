# Arsitektur Next.js App Router — `in.torma`

Dokumen ringkas peta modul hasil migrasi **27 gelombang** (`feat/nextjs-migration` / `main`).

## Halaman Publik (`app/`)
- `/` — Beranda storefront `in.torma` (Singkawang)
- `/katalog`, `/kalkulator`, `/order` — Katalog, kalkulator cetak, formulir order + pre-press checker
- `/lacak`, `/lacak/[kode]`, `/track/[token]` — Tracking pesanan publik
- `/acc/[token]` — Gerbang ACC desain bertoken (Setuju / Revisi + kuota)
- `/nota/[kode]`, `/penawaran` — Dokumen A4 print-ready & surat penawaran resmi
- `/portal`, `/pesan`, `/ulasan`, `/faq`, `/download` — Portal pelanggan, chat studio, ulasan, FAQ, panduan file/PWA

## Console Admin (`app/admin/`)
- `/admin/owner` — Ruang Pemilik (KPI eksekutif & 5 layanan terlaris)
- `/admin`, `/admin/pesanan/[code]` — Pesanan, filter lengkap, bulk actions, export CSV, detail lengkap
- `/admin/studio`, `/admin/deadline`, `/admin/lapangan` — SPK workflow, Radar SLA, tim lapangan
- `/admin/pembayaran`, `/admin/pelanggan`, `/admin/pesan` — DP/piutang, CRM, inbox chat live
- `/admin/layanan`, `/admin/promo`, `/admin/ulasan` — CRUD layanan, kupon promo, moderasi ulasan
- `/admin/inventaris`, `/admin/vendor`, `/admin/kalender` — Stok bahan, PO vendor, event musiman
- `/admin/batch`, `/admin/konversi`, `/admin/qr` — Batch Jersey CSV, konversi data, QR PNG
- `/admin/kalkulator-teknis`, `/admin/hpp`, `/admin/imposisi`, `/admin/template-wa` — Toolkit produksi
- `/admin/analitik`, `/admin/sistem`, `/admin/pengaturan` — Analitik margin, audit/gateway/backup, user RBAC

## Engine Murni (`src/lib/`)
- Pra-cetak: `prepress.ts`, `print-specs.ts`, `imposition.ts`, `roll-optimizer.ts`, `color-check.ts`
- Bisnis: `pricing.ts`, `dp-payment.ts`, `margin-estimator.ts`, `invoice-number.ts`, `shipping-zone.ts`, `loyalty.ts`, `capacity-planner.ts`, `sla-radar.ts`
- Operasional: `csv-roster.ts`, `jersey-batch.ts`, `spk-folder.ts`, `wa-templates.ts`, `wa-retry.ts`, `idempotency-key.ts`, `chunk-error.ts`, `slugify.ts`
