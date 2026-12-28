# INTORMA — Peta Rute & Modul

**Diperbarui:** 28 Desember 2026 (Audit Blueprint v4 · Fase 0)  
**Sumber:** `git ls-files` pada branch `feat/nextjs-migration`.

## 1. Portal Pelanggan

| Rute (Next.js `app/`) | Padanan Vite (`src/pages/customer/`) | Fungsi | Sumber Data |
|---|---|---|---|
| `/` | `HomePage.tsx` | Beranda storefront, pencarian cepat, pintasan, katalog unggulan | Server/Bootstrap |
| `/katalog` | `CatalogPage.tsx` | Katalog produk & filter | `/api/bootstrap` |
| `/kalkulator` | `CalculatorPage.tsx` | Kalkulator harga cetak, DP preview, tier grosir | `/api/quote` |
| `/order` | `OrderPage.tsx` | Pemesanan mandiri + upload file + pre-flight checklist | `POST /api/orders`, `/api/drive/*` |
| `/lacak`, `/lacak/[kode]` | `TrackPage.tsx` | Pelacakan pesanan dengan verifikasi WA | `GET /api/orders/:code`, `/api/payment/*` |
| `/track/[token]` | `PublicTrackTokenPage.tsx` | Pelacakan publik bertoken (PII disamarkan) | `GET /api/track/:token` |
| `/acc/[token]` | `PublicApprovalPage.tsx` | Gerbang ACC desain bertoken & kuota revisi | `GET/POST /api/acc/:token` |
| `/nota/[kode]` | `NotaPage.tsx` | Nota A4 siap cetak & bagikan | `GET /api/orders/:code` |
| `/portal` | `PortalPage.tsx` | Riwayat pesanan pelanggan | `POST /api/customer/auth`, `/api/portal/orders` |
| `/pesan` | `ChatPage.tsx` | Chat langsung pelanggan ↔ studio | `/api/chat/*` |
| `/ulasan`, `/faq`, `/download`, `/penawaran` | `ReviewsPage`, `FaqPage`, `DownloadPage` | Ulasan, FAQ, panduan file/PWA, penawaran | `/api/reviews`, `/api/bootstrap` |
| `/ukuran`, `/jam-buka`, `/estimasi-kilat`, `/loyalitas`, `/pajak`, `/preflight`, `/paket`, `/panduan-desain`, `/merch`, `/nota-ncr`, `/alat`, `/jadwal-ambil`, `/referral`, `/promo-musiman`, `/penawaran-cepat`, `/bandingkan-paket`, `/rekomendasi` | — | Utilitas & halaman bantu pelanggan (client-side) | `src/lib/*` |

## 2. Konsol Internal & Admin (`app/admin/` & `src/pages/admin/`)

| Modul / Rute | Klasifikasi Implementasi | Keterangan |
|---|---|---|
| `/admin/login` | Operasional DB/Auth | Login token HMAC ber-`jti` |
| `/admin/owner` | Operasional DB | Ringkasan omzet, piutang/DP, layanan terlaris |
| `/admin`, `/admin/pesanan/[code]` | Operasional DB | Manajemen pesanan, filter, bulk action, detail |
| `/admin/pembayaran`, `/admin/kasir` | Operasional DB / kalkulator | Verifikasi pembayaran & DP; tutup kasir/QC |
| `/admin/studio`, `/admin/studio-desainer`, `/admin/deadline` | Operasional DB | SPK workflow, beban desainer, radar SLA |
| `/admin/lapangan` | Operasional DB | Jadwal, kru, foto before/after, tanda tangan |
| `/admin/pelanggan`, `/admin/pesan`, `/admin/wa-inbox` | Operasional DB | CRM, inbox chat, integrasi GoWA |
| `/admin/inventaris`, `/admin/vendor` | Operasional DB | Stok bahan, stocktake, supplier, PO, penerimaan |
| `/admin/layanan`, `/admin/promo`, `/admin/ulasan` | Operasional DB | CRUD katalog, promo, moderasi ulasan |
| `/admin/analitik`, `/admin/sistem` | Operasional DB | Analitik, diagnostik gateway, audit log, backup |
| `/admin/pengaturan` | Operasional DB | Akun admin/role, backup JSON, pengaturan pembayaran |
| `/admin/pengaturan/control-center` | **Baru (Blueprint v4)** | Owner Control Center: registry berversi, draft/preview/publish/rollback, UMK/payroll policy |
| `/admin/shift` | Lokal (`localStorage`) | Checklist buka/tutup shift — belum terhubung DB HR |
| `/admin/keuangan`, `/admin/mesin`, `/admin/hpp`, `/admin/grosir`, `/admin/target`, `/admin/kalkulator-teknis`, `/admin/imposisi`, `/admin/plotter`, `/admin/kertas`, `/admin/sablon-uv`, `/admin/katalog-cetak`, `/admin/signage-pro`, `/admin/batch`, `/admin/konversi`, `/admin/qr`, `/admin/desain`, `/admin/template-wa`, `/admin/wa-broadcast`, `/admin/wa-parser`, `/admin/kalender`, `/admin/engine`, `/admin/autopilot`, `/admin/milestone-200` | Toolkit / kalkulator | Utilitas produksi, desain, & simulasi berbasis `src/lib/*` |

## 3. API Backend

### Express (`server/routes/*.ts` → `api/index.js`)
- `public.ts` — health, bootstrap, layanan publik, kapasitas
- `quote.ts` — `POST /api/quote` (server-side pricing)
- `orders.ts` — CRUD pelanggan, tracking token, messages, proofs, ACC token, payment-proof
- `payment.ts` — Midtrans charge, status polling, webhook idempotent (`webhook_events`)
- `drive.ts` — upload session, init/finalize upload, signed file stream (`GET /api/upload/:code`)
- `customers.ts` — lookup WA, auth portal pelanggan
- `reviews.ts` — ulasan pelanggan
- `chat.ts`, `inbox.ts`, `notifications.ts`, `push.ts`, `wa.ts` — komunikasi, notifikasi, Web Push, WA
- `admin.ts` — seluruh endpoint `/api/admin/*`
- **`config.ts` (baru, Blueprint v4)** — `/api/admin/config/*` (registry, draft, publish, rollback, wage-rules)

### Next.js Route Handlers (`app/api/**`)
- `app/api/admin/orders/[code]/route.ts`, `bulk/route.ts`, `workflow/route.ts`, `field/route.ts`, `proofs/route.ts`, `messages/route.ts`, `duplicate/route.ts`, `export/route.ts`, `spk.pdf/route.ts`
- `app/api/admin/settings/route.ts`, `users/route.ts`, `backup/route.ts`, `audits/route.ts`, `integrations/route.ts`, `inventory/route.ts`, `procurement/route.ts`, `services/**`, `promos/route.ts`, `reviews/[id]/route.ts`, `customers/route.ts`, `dashboard/route.ts`
- **`app/api/admin/config/**` (baru, Blueprint v4)** — padanan Next.js untuk Owner Control Center & `wage_minimum_rules`
- `app/api/cron/notifications/route.ts`, `app/api/health/route.ts`, `app/api/acc/**`, `app/api/track/**`, `app/api/payment/webhook/route.ts`, `app/api/drive/**`, `app/api/upload/session/route.ts`, `app/api/chat/**`, `app/api/inbox/route.ts`, `app/api/notifications/**`, `app/api/orders/**`, `app/api/portal/orders/route.ts`, `app/api/promo/validate/route.ts`, `app/api/quote/route.ts`, `app/api/reviews/route.ts`, `app/api/studio/capacity/route.ts`
