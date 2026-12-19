# Performance Audit (Phase 0 - baseline)

Tanggal audit: 2026-03-13. Audit ini berbasis bukti repo/build lokal; **bukan** pengukuran RUM produksi.

## Lingkungan & build (bukti)

- Build command: `npm run build` = `vite build` (web) + `vite build --config vite.server.config.ts` (API bundle).
- Output: `dist/` (6.3M, 125 asset) + `api/index.js` (455.53 kB, gzip 106.87 kB).
- Vercel: framework Vite, SPA rewrite ke `/index.html`, API rewrite ke `/api`.
- Node lokal audit: v24.18.0; npm 11.16.0.

## Temuan bundle (bukti build terakhir)

Chunk besar (dari output `npm run build`):
- `AdminStickerToolPage-*.js` **1,232.59 kB** (gzip 532.13 kB) — terbesar.
- `index-*.js` **768.02 kB** (gzip 251.28 kB).
- `Mockup3D-*.js` **626.03 kB** (gzip 158.21 kB).
- `xlsx-*.js` **488.37 kB** (gzip 159.82 kB).
- `index.es-*.js` 159.35 kB, `vendor-*.js` 98.08 kB, beberapa page admin 35-95 kB.

Peringatan Vite: ada chunk > 650 kB setelah minify.

Observasi:
- Halaman admin sudah lazy-loaded di router (`src/App.tsx`) — bagus (tools tidak semua masuk initial route home).
- Namun `index-*.js` masih besar (768 kB) sehingga initial load kemungkinan berat.
- `AdminStickerToolPage` dan `xlsx`/`Mockup3D` sangat berat; perlu pastikan hanya termuat saat rute tool dibuka.
- Dependensi berat terlihat: `three`/mockup 3D, `xlsx`, `pdf-lib`/fontkit, `qrcode/jsqr`, `motion/gsap`, `@google/genai` (perlu cek pemakaian nyata).

## Request/API/DB (belum diukur p95 produksi)

- Tidak ada telemetry RUM/Speed Insights yang diambil dalam audit ini.
- TTFB/FCP/LCP/INP/CLS p75 produksi: **belum diukur**.
- Endpoint lambat/query N+1: **belum dibuktikan dengan EXPLAIN/trace**. Risiko area: `server/store.ts` (monolitik, banyak query), dashboard/admin list yang memuat banyak data sekaligus.
- Rate limit login (`auth_rate_limits` dari schema lama) disebut deprecated di docs; implementasi rate-limit saat ini in-memory (hilang saat restart/serverless cold start) — risiko keamanan/performa.

## Risiko performa utama (berdasarkan bukti)

1. **Initial bundle besar** (`index` 768 kB) — mempengaruhi LCP/INP di mobile.
2. **Chunk tool sangat besar** (Sticker 1.2MB, xlsx, Mockup3D) — harus tetap lazy dan dipisah.
3. **Satu store monolitik** (`server/store.ts` ~5136 baris) dengan banyak query berurutan; potensi N+1/overfetch di dashboard.
4. **Dashboard bisa overfetch** (admin dashboard mengambil orders/services/promos/reviews/settings/audits/customers sekaligus) — perlu pagination/endpoint per divisi.
5. **Tidak ada metrik before/after**.

## Rekomendasi prioritas (aman, incremental)

1. Ukur baseline produksi (Speed Insights / Lighthouse mobile+desktop) sebelum refactor besar.
2. Analisis `index` chunk: identifikasi dependensi yang bocor ke initial bundle (manualChunks / dynamic import).
3. Pastikan xlsx/pdf-lib/three/mockup hanya di-load on-demand di tool terkait.
4. Pecah data dashboard per peran/divisi; pagination server-side untuk list besar.
5. Tambah indeks/query audit berbasis EXPLAIN pada endpoint lambat nyata.
6. Cache aset statis (sudah ada di Vercel) tapi jangan cache data privat.
7. Setelah tiap optimasi, catat before/after ukuran chunk dan metrik.

## Target penerimaan (roadmap)

- LCP <= 2.5s, INP <= 200ms, CLS <= 0.1 (p75 mobile/desktop).
- Dashboard menampilkan kerangka/konten utama dulu; tools berat on-demand.
- Pencarian pelanggan cepat (debounce + indeks + limit).
- Tidak ada request berulang tanpa batas.

## Status

Phase 0 audit: **PARTIAL (baseline dokumen + bukti build; belum ada RUM/EXPLAIN produksi)**.
