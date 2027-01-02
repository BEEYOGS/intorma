# INTORMA — Implementation Progress

Dokumen acuan: `INTORMA_TECH_AUDIT.md`, `INTORMA_IMPLEMENTATION_PLAN.md`.

Status per fase. Setiap baris hanya ditandai selesai bila **lint + test + build**
benar-benar dijalankan dan hasilnya tercatat di sini.

---

## Perbaiki Bug Visual `-0` pada Animasi Counter KPI (`requestAnimationFrame` vs `performance.now()`) (2027-01-02)

Uji visual langsung di produksi (`/admin/pesanan`, tangkapan layar `step_26_shot_1.png`) menangkap angka **`-0`** sekilas di kartu **`Total Pesanan`** dan **`Menunggu Konfirmasi`** sebelum selesai di angka **`1`**. Akar masalah: callback `requestAnimationFrame(tick)` di Chromium dapat mengirim timestamp `now` sedikit lebih kecil daripada `performance.now()` sebelum penjadwalan frame; karena progres `t` hanya dijepit di batas atas (`Math.min(1, ...)`), nilai `t` negatif menghasilkan easing kubik negatif dan `Math.round(-0.01)` = `-0` (dirender V8 sebagai `"-0"` oleh `toLocaleString('id-ID')`).

- **`src/lib/animation-math.ts`** (baru): `clampAnimationProgress` (menjepit `[0, 1]`), `normalizeZero` (`-0` → `+0`), dan `easeOutCubicValue`.
- **`src/components/ui/AnimatedNumber.tsx`**, **`AnimatedRupiah.tsx`**, & **`magic/number-ticker.tsx`**: seluruhnya memakai helper baru sehingga tidak pernah menghasilkan progres negatif atau `"-0"`.
- **`src/lib/animation-math.test.ts`** (baru): uji unit `now < start` dan normalisasi `-0`.
- **Verifikasi live sebelumnya (`985b61ce`)**: `https://in-torma.vercel.app/admin/integrations` terkonfirmasi menjalankan **`blood-wasm` · `9.748 B` · `40 simbol ekspor`** (Blood `v0.0.30`) dengan 19 operasi live (`tax_invoice → 1.090.000`, `express_quote → 150.000`, `preflight_dpi → 300`, `sticker_sheets → 3`, `margin_min_price → 100.000`) dan `/admin/wa-inbox` `GOWA · READY` (`72` total chat tersinkron).
- **Verifikasi perbaikan:**
  - Audit regex `Math.min(1, (now - start)` di seluruh `src/` & `app/` → 0 sisa pola rentan.
  - Uji mutasi `src/lib/animation-math.ts` (hapus batas bawah `raw <= 0`): `MUTATION_EXIT=1` (dikembalikan).
  - `node scripts/recovery/restore-mutations.mjs --check` → `tidak ada sisa mutasi.`
  - `npx tsx --test src/lib/animation-math.test.ts` → **`2/2` lulus**.
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `npm run build` → exit `0` (diff metadata-only `api/index.js` dikembalikan).
- **Belum terbukti / batasan jujur:**
  - Commit perbaikan `-0` ini belum dicek ulang di layar `/admin/pesanan` produksi pasca-deploy Vercel.
  - Suite penuh `npm test` (1.613 tes) belum dijalankan ulang pada ronde ini.

---

## Upgrade Toolchain ke Blood `v0.0.30` & Rebuild WASM (`11.828 B` → `9.748 B`, `-17,6%`) (2027-01-02)

Menginstal **Blood `v0.0.30` (`#29ac5249`, store vintage `#0a10e4f8`)** menggunakan installer resmi dengan verifikasi SHA-256 (`cd2afe5aeeb4a63d72cf7800b27bb349a99b069ddbae7592852778dbf9fddbec`) secara berdampingan di `C:\Users\Deskprint\.blood-0.0.30` (`v0.0.26` tetap aman di `.blood` karena tidak tercatat di manifest installer lama) dan membangun ulang **`public/wasm/intorma_core.wasm`** dengan `v0.0.30`.

- **`public/wasm/intorma_core.wasm`**: menyusut dari **`11.828 B` → `9.748 B` (`-2.080 B`, `-17,6%`)** dengan seluruh **40/40 simbol `@export`** tetap utuh.
- **`blood/README.md`**: diperbarui ke Blood `v0.0.30`, ukuran WASM `9.748 B`, dan hasil 11 benchmark `-O3` terbaru (`1.76`–`6.48` ns/iter median, `3.7 MiB` peak RSS).
- **Produksi terverifikasi live (`82d25be6`)**: `GET /api/health` → `ok: true`, `db: "postgres"`, `latencyMs: 94ms`.
- **Verifikasi:**
  - `blood 0.0.30 check` → `ok: check`.
  - `blood 0.0.30 lint` → **`ok: 0 lint findings`**.
  - `blood 0.0.30 test --engine native --release` → **`70/70` lulus (`fail 0`)**.
  - `blood 0.0.30 test --engine vm --fuzz 250 -k property:` → **`22/22` properti × 250 = `5.500` kasus fuzz lulus**.
  - `blood 0.0.30 bench --samples 15 --warmup-ms 100 --min-ms 250` → **11 benchmark `-O3` lulus** (`1.76`–`6.48` ns/iter, `3.7 MiB` peak RSS).
  - `npx tsx --test production/print-loyalty/finance/ui-features parity + server/routes/erp-ext.test.ts` → **`20/20` lulus** (`engine: 'blood-wasm'`).
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `npm run build` → exit `0` (diff metadata-only `api/index.js` dikembalikan).
- **Belum terbukti / batasan jujur:**
  - Deploy produksi untuk `intorma_core.wasm` hasil compile `v0.0.30` (`9.748 B`) belum dicek ulang di `/api/admin/blood-status` atau `/api/health`.
  - Suite penuh `npm test` (1.611 tes) belum dijalankan ulang pasca-rebuild WASM `v0.0.30` (yang dijalankan: seluruh 20 tes paritas WASM & API ERP).
  - `blood 0.0.26` lama di `C:\Users\Deskprint\.blood` masih ada di disk (bisa dibersihkan manual kapan saja bila user mau).

---

## Verifikasi Penuh Milestone 40/40 Blood WASM Live (`8a31c704`), 11 Benchmark `-O3`, & 1.611/1.611 Tes (2027-01-02)

Mengonfirmasi deploy produksi **`8a31c704`** (40/40 simbol WASM + 19 operasi live `/api/integrations/blood/compute`) sudah aktif, mengeksekusi seluruh 11 benchmark native `-O3` (termasuk `bench_sticker_sheet`), serta lulus suite penuh `npm test` dan `next:build`.

- **`blood/README.md`**: memperbarui tabel hasil benchmark native `-O3` ke 11 benchmark (`bench_sticker_sheet`: **`6.23` ns/iter**, p95 `6.30`, seluruhnya **`3.7 MiB` peak RSS**).
- **Produksi terverifikasi live (`8a31c704`)**: `GET /api/health` → `ok: true`, `db: "postgres"`, `latencyMs: 47ms`.
- **Verifikasi:**
  - `blood bench --samples 15 --warmup-ms 100 --min-ms 250` → **11 benchmark `-O3` lulus** (`1.75`–`6.35` ns/iter median, `3.7 MiB` peak RSS).
  - `node scripts/recovery/restore-mutations.mjs --check` → `tidak ada sisa mutasi.`
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `npm test` (suite penuh) → **`1.611/1.611` lulus (`fail 0`, `66.7s`)**.
  - `npm run next:build` → exit `0` (`78/78` halaman statis).
- **Belum terbukti / batasan jujur:**
  - Endpoint terautentikasi `/api/admin/blood-status` di produksi belum dipanggil langsung (membutuhkan token admin).
  - Endpoint GoWA live (`/api/admin/wa/gowa/chats` & `/send`) serta alur tulis checkout Midtrans dan unggah Google Drive E2E belum diuji di produksi.

---

## Blood Lang `production_math.blood`: Milestone 40/40 Simbol WASM & 19 Operasi Live API (2027-01-02)

Menambahkan modul **`blood/src/production_math.blood`** (paritas `sticker-sheet.ts`, `margin-check.ts`, dan `cashback-promo.ts`, 0 temuan `blood lint` setelah `unwired_export` `evaluate_margin_health`/`margin_status_code` langsung diekspor), mencapai milestone **40/40 simbol `@export` WASM** (`11.828 B`), **19 operasi live** di `POST /api/integrations/blood/compute` (`api/index.js` `1.115,17 kB`), dan **19 operasi** pada dropdown `/admin/integrations`.

- **`blood/src/production_math.blood`** (baru): `compute_sticker_sheet_a3` (presisi mm, rotasi optimal pada area cetak A3+ `310×470 mm`), `evaluate_margin_health`, `recommended_min_price_for_hpp` (target margin 35% ceil Rp500), enum `@derive(Copy) MarginStatus`, dan `compute_seasonal_cashback`.
- **`blood/src/contracts.blood`**: 3 bukti `@budget(max_heap_allocs: 0)` (`zero_alloc_sticker_sheets`, `zero_alloc_margin_min_price`, `zero_alloc_seasonal_cashback`).
- **`blood/src/property_tests.blood`**: 3 properti `std.Tape` (total 22 properti × 250 = **`5.500` kasus fuzz**).
- **`blood/src/c_abi.blood` & `blood/package.blood`**: ekspor 5 simbol `@export` baru (`intorma_sticker_per_sheet`, `intorma_sticker_sheets_needed`, `intorma_margin_min_price`, `intorma_margin_status_code`, `intorma_seasonal_cashback`).
- **`blood/src/benchmarks.blood`**: tambah `bench_sticker_sheet` (total 11 benchmark didefinisikan).
- **`server/lib/blood-wasm.ts`**, **`server/routes/erp-ext.ts`**, & **`api/index.js`**: tambah `bloodStickerSheetA3`, `bloodMarginMinPrice` (dengan `statusCode`), `bloodSeasonalCashback`, serta wiring `sticker_sheets`, `margin_min_price`, `seasonal_cashback` ke `POST /api/integrations/blood/compute`.
- **`src/pages/admin/AdminIntegrationsPage.tsx`**: memperluas dropdown uji langsung menjadi seluruh **19 operasi live Blood WASM**.
- **`src/lib/production-blood-parity.test.ts`** (baru) & **`server/routes/erp-ext.test.ts`**: tes paritas TS ↔ WASM dan HTTP API langsung.
- **Produksi terverifikasi live (`e3fd8f72`)**: `GET /api/health` → `ok: true`, `db: "postgres"`, `latencyMs: 50ms`.
- **Verifikasi:**
  - `blood check` → `ok: check`; `blood lint` → **`ok: 0 lint findings`**.
  - `blood test --engine native --release` → **`70/70` lulus (`fail 0`)**.
  - `blood test --engine vm --fuzz 250 -k property:` → **`22/22` properti × 250 = `5.500` kasus fuzz lulus**.
  - `blood build --release --target wasm32-unknown-unknown --emit cdylib` → `public/wasm/intorma_core.wasm` (**`11.828 B`**).
  - `npx tsx --test production-blood-parity print-loyalty-blood-parity finance-blood-parity ui-features-blood-parity server/routes/erp-ext.test.ts` → **`20/20` lulus** (`engine: 'blood-wasm'`).
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `npm run build` → exit `0` (`dist/` + `api/index.js` `1.115,17 kB`).
- **Belum terbukti / batasan jujur:**
  - Deploy produksi commit ini (40 simbol WASM + 19 op live) belum dicek ulang di `/api/health` atau `/api/admin/blood-status`.
  - Benchmark `bench_sticker_sheet` baru ditambahkan dan belum dieksekusi ulang dengan `blood bench`.
  - Suite penuh `npm test` (1.610+ tes) belum dijalankan ulang pada ronde ini.
  - Endpoint GoWA live serta alur tulis checkout Midtrans dan unggah Google Drive E2E belum diuji di produksi.

---

## Benchmark Blood `-O3` (10 Benchmark), Guard `app/admin/integrations`, & Suite Penuh 1.607/1.607 (2027-01-02)

Menambahkan 3 benchmark native `-O3` untuk modul Blood Lang terbaru (`bench_tax_invoice`, `bench_express_quote`, `bench_preflight_dpi`), menyamakan null-safety Blood WASM di `app/admin/integrations/page.tsx`, serta menjalankan suite penuh `npm test` dan `next:build` untuk mengonfirmasi seluruh perubahan terakhir (CDN immutable, JSON-LD, Blood 35 simbol + 16 op live) bebas regresi.

- **`blood/src/benchmarks.blood` & `blood/README.md`**: menambah `bench_preflight_dpi` (**`2.30` ns/iter**), `bench_express_quote` (**`2.63` ns/iter**), dan `bench_tax_invoice` (**`2.65` ns/iter**), seluruhnya **`3.7 MiB` peak RSS** (`blood bench --samples 15 --warmup-ms 100 --min-ms 250`).
- **`app/admin/integrations/page.tsx`**: menjaga `blood.bytes != null` dan `(blood.exports ?? [])`.
- **Produksi terverifikasi live (`6235abb7`)**: `GET /api/health` → `ok: true`, `db: "postgres"`, `latencyMs: 76ms`.
- **Verifikasi:**
  - `blood check` → `ok: check`; `blood lint` → **`ok: 0 lint findings`**.
  - `blood bench --samples 15 --warmup-ms 100 --min-ms 250` → **10 benchmark `-O3` lulus** (`1.76`–`6.42` ns/iter median, `3.7 MiB` peak RSS).
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `npm test` (suite penuh) → **`1.607/1.607` lulus (`fail 0`, `66.8s`)**.
  - `npm run next:build` → exit `0` (`78/78` halaman statis).
- **Belum terbukti / batasan jujur:**
  - Endpoint terautentikasi `/api/admin/blood-status` produksi belum dipanggil langsung (membutuhkan kredensial admin).
  - Endpoint GoWA live serta alur tulis checkout Midtrans dan unggah Google Drive E2E belum diuji di produksi.

---

## Blood Lang `print_loyalty.blood` (35 Simbol WASM) & Panel Uji 16 Operasi di `/admin/integrations` (2027-01-02)

Menambahkan modul **`blood/src/print_loyalty.blood`** (paritas `print-preflight.ts` & `loyalty-points.ts`, 0 temuan `blood lint`), memperluas `public/wasm/intorma_core.wasm` menjadi **35/35 simbol `@export`** (`10.095 B`), menghubungkan 2 operasi baru (`preflight_dpi`, `loyalty_points`) ke `POST /api/integrations/blood/compute` (**16 operasi live**, `api/index.js` `1.108,29 kB` → `1.111,60 kB`), dan memperluas dropdown uji langsung di `AdminIntegrationsPage.tsx` dari 6 menjadi **16 operasi Blood WASM**.

- **`blood/src/print_loyalty.blood`** (baru): enum bertipe `@derive(Copy)` (`PreflightUsage`, `PreflightGrade`, `MemberTier`), struct `@derive(Copy)` (`PreflightResult`, `LoyaltySummaryResult`), `evaluate_print_preflight` (presisi `cm × 100` tanpa floating point), dan `evaluate_loyalty_summary` (Bronze/Silver/Gold/Platinum).
- **`blood/src/contracts.blood`**: 2 bukti `@budget(max_heap_allocs: 0)` (`zero_alloc_preflight_dpi`, `zero_alloc_loyalty_points`).
- **`blood/src/property_tests.blood`**: 2 properti `std.Tape` (total 19 properti × 250 = **`4.750` kasus fuzz**).
- **`blood/src/c_abi.blood` & `blood/package.blood`**: ekspor 4 simbol `@export` (`intorma_preflight_dpi`, `intorma_preflight_grade`, `intorma_loyalty_tier_code`, `intorma_loyalty_points`).
- **`server/lib/blood-wasm.ts`**, **`server/routes/erp-ext.ts`**, & **`api/index.js`**: menambah `bloodPrintPreflight` & `bloodLoyaltySummary` serta menghubungkan `preflight_dpi` & `loyalty_points` ke API live.
- **`src/pages/admin/AdminIntegrationsPage.tsx`**: memperluas `<select aria-label="Pilih operasi Blood WASM">` dari 6 menjadi seluruh **16 operasi live**.
- **`src/lib/print-loyalty-blood-parity.test.ts`** (baru) & **`server/routes/erp-ext.test.ts`**: tes paritas TS ↔ Blood WASM dan tes HTTP langsung.
- **Produksi terverifikasi live (`f145ca58`)**: `GET /api/health` → `ok: true`, `db: "postgres"`, `latencyMs: 84ms`.
- **Verifikasi:**
  - `blood check` → `ok: check`.
  - `blood lint` → **`ok: 0 lint findings`**.
  - `blood test --engine native --release` → **`64/64` lulus (`fail 0`)**.
  - `blood test --engine vm --fuzz 250 -k property:` → **`19/19` properti × 250 = `4.750` kasus fuzz lulus**.
  - `blood build --release --target wasm32-unknown-unknown --emit cdylib` → `public/wasm/intorma_core.wasm` (**`10.095 B`**).
  - `npx tsx --test print-loyalty-blood-parity finance-blood-parity ui-features-blood-parity server/routes/erp-ext.test.ts` → **`16/16` lulus** (`engine: 'blood-wasm'`).
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `npm run build` → exit `0` (`dist/` + `api/index.js` `1.111,60 kB`).
  - `verify-mobile-and-a11y-rest.mjs` (`390×844`, 44 rute termasuk `/admin/integrations`) → **`TOTAL_ROUTES=44 TOTAL_ISSUES=0`**.
- **Belum terbukti / batasan jujur:**
  - Deploy produksi commit baru ini (35 simbol WASM + 16 op live) belum dicek ulang di `/api/health` atau `/api/admin/blood-status`.
  - Suite penuh `npm test` (1.600+ tes) belum dijalankan ulang pada ronde ini.
  - Endpoint GoWA live serta alur tulis checkout Midtrans dan unggah Google Drive E2E belum diuji di produksi.

---

## Blood Lang `commercial_tiers.blood` (+4 Simbol WASM) & Wiring Live 5 Op ke `/api/integrations/blood/compute` (2027-01-02)

Menambahkan modul **`blood/src/commercial_tiers.blood`** (paritas `express-tier.ts` & `wholesale-tier.ts`, 0 temuan `blood lint`), memperluas `public/wasm/intorma_core.wasm` ke **31/31 simbol `@export`** (`9.186 B`), sekaligus **menghubungkan 5 operasi finansial & komersial langsung ke endpoint produksi `POST /api/integrations/blood/compute`** (`api/index.js` bertambah dari `1.102,23 kB` → `1.108,29 kB`, tidak lagi di-tree-shake).

- **`blood/src/commercial_tiers.blood`** (baru): enum bertipe `@derive(Copy) ExpressTier` (`Reguler`, `Express24h`, `KilatSameDay`), `compute_express_surcharge`, `compute_express_final_price`, `bulk_discount_pct` (1/10/25/50/100 → 0/5/8/12/18%), dan `compute_bulk_net_total`.
- **`blood/src/contracts.blood`**: menambah 2 bukti `@budget(max_heap_allocs: 0)` (`zero_alloc_express_final`, `zero_alloc_bulk_net`).
- **`blood/src/property_tests.blood`**: menambah 2 properti `std.Tape` (total 17 properti × 250 = **`4.250` kasus fuzz**).
- **`blood/src/c_abi.blood` & `blood/package.blood`**: ekspor 4 simbol `@export` baru (`intorma_express_surcharge`, `intorma_express_final_price`, `intorma_bulk_discount_pct`, `intorma_bulk_net_total`).
- **`server/lib/blood-wasm.ts`**: menambah `bloodExpressQuote` dan `bloodBulkDiscount`.
- **`server/routes/erp-ext.ts` & `api/index.js`**: menghubungkan `tax_invoice`, `dp_split`, `pretty_price`, `express_quote`, dan `bulk_discount` ke `POST /api/integrations/blood/compute` (total 14 operasi live).
- **`src/lib/finance-blood-parity.test.ts` & `server/routes/erp-ext.test.ts`**: menambah uji paritas TS ↔ WASM dan uji HTTP langsung ke `POST /api/integrations/blood/compute` (semua wajib `engine: 'blood-wasm'`).
- **Produksi terverifikasi live (`3a19d7f6`)**: `GET /api/health` → `ok: true`, `db: "postgres"`, `latencyMs: 76ms`.
- **Verifikasi:**
  - `blood check` → `ok: check`.
  - `blood lint` → **`ok: 0 lint findings`**.
  - `blood test --engine native --release` → **`60/60` lulus (`fail 0`)**.
  - `blood test --engine vm --fuzz 250 -k property:` → **`17/17` properti × 250 = `4.250` kasus fuzz lulus**.
  - `blood build --release --target wasm32-unknown-unknown --emit cdylib` → `public/wasm/intorma_core.wasm` (**`9.186 B`**).
  - `npx tsx --test finance-blood-parity ui-features-blood-parity server/routes/erp-ext.test.ts` → **`13/13` lulus** (`engine: 'blood-wasm'`).
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `npm run build` → exit `0` (`dist/` + `api/index.js` `1.108,29 kB`).
- **Belum terbukti / batasan jujur:**
  - Deploy produksi commit baru ini (31 simbol WASM + 14 op live di `/api/integrations/blood/compute`) belum dicek ulang di `/api/health` atau `/api/admin/blood-status`.
  - Suite penuh `npm test` (1.600+ tes) belum dijalankan ulang pada ronde ini.
  - Endpoint GoWA live serta alur tulis checkout Midtrans dan unggah Google Drive E2E belum diuji di produksi.

---

## Modul Blood Lang `finance_utils.blood` (+6 Simbol WASM: PPN/PPh 23, DP Split, Harga Cantik) (2027-01-02)

Mengimplementasikan logika finansial inti (`tax-invoice.ts`, `dp-split.ts`, `price-tier.ts`) dalam **Blood Lang `v0.0.26`** murni tanpa alokasi heap, mengekspor 6 simbol `@export` baru ke **`public/wasm/intorma_core.wasm`** (total **27/27 simbol**, `8.062 B`), dan menghubungkannya ke bridge Node.js `server/lib/blood-wasm.ts`.

- **`blood/src/finance_utils.blood`** (baru):
  - Enum bertipe `@derive(Copy)` `PpnMode` (`Exclude`/`Include`) dan `Pph23Mode` (`Exempt`/`Apply2Pct`) untuk menghilangkan risiko tertukarnya flag boolean (0 temuan `blood lint`).
  - Struct `@derive(Copy)` `TaxInvoiceResult`, `compute_tax_invoice`, `compute_dp_split_amount` (ceil kelipatan Rp1.000 dengan aritmetika integer presisi), dan `compute_pretty_price` (kelipatan Rp500/1.000/5.000).
- **`blood/src/contracts.blood`**: menambah 3 bukti `@budget(max_heap_allocs: 0)` (`zero_alloc_tax_net`, `zero_alloc_dp_split`, `zero_alloc_pretty_price`).
- **`blood/src/property_tests.blood`**: menambah 3 properti `std.Tape` (total 15 properti × 250 = **`3.750` kasus fuzz**).
- **`blood/src/c_abi.blood` & `blood/package.blood`**: menambah 6 simbol `@export` (`intorma_tax_dpp`, `intorma_tax_ppn`, `intorma_tax_pph23`, `intorma_tax_net_payable`, `intorma_dp_split_amount`, `intorma_round_pretty_price`).
- **`server/lib/blood-wasm.ts`**: menambah `bloodTaxInvoice`, `bloodDpSplit`, `bloodRoundPrettyPrice` dan rebuild `api/index.js`.
- **`src/lib/finance-blood-parity.test.ts`** (baru): tes paritas TS ↔ Blood WASM (`engine === 'blood-wasm'`) dan diagnostik 27 simbol.
- **`blood/README.md`**: disinkronkan ke 31 modul, 27 simbol WASM (`8.062 B`), dan 15 properti fuzz (`3.750` kasus).
- **Produksi terverifikasi live (`693dcc19`)**:
  - `GET /api/health` → `build.commit: "693dcc19"`, `ok: true`, `db: "postgres"`, `latencyMs: 57ms`.
  - `HEAD /assets/index-BetHCk6d.js` → **`Cache-Control: public, max-age=31536000, immutable`**.
  - `HEAD /sitemap.xml` → `Cache-Control: public, max-age=3600, stale-while-revalidate=86400`.
- **Verifikasi:**
  - `blood check` → `ok: check`.
  - `blood lint` → **`ok: 0 lint findings`**.
  - `blood test --engine native --release` → **`56/56` lulus (`fail 0`)**.
  - `blood test --engine vm --fuzz 250 -k property:` → **`15/15` properti × 250 = `3.750` kasus fuzz lulus**.
  - `blood build --release --target wasm32-unknown-unknown --emit cdylib` → `public/wasm/intorma_core.wasm` (**`8.062 B`**).
  - `npx tsx --test src/lib/finance-blood-parity.test.ts src/lib/ui-features-blood-parity.test.ts` → **`8/8` lulus** (`engine: 'blood-wasm'`).
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `npm run build` → exit `0` (`dist/` + `api/index.js` ikut di-commit karena `server/lib/blood-wasm.ts` berubah).
- **Belum terbukti / batasan jujur:**
  - Deploy produksi untuk commit Blood WASM baru ini (`8.062 B`, 27 simbol) belum dicek ulang di `/api/admin/blood-status` atau `/api/health`.
  - Suite penuh `npm test` (1.600+ tes) belum dijalankan ulang pada ronde ini.
  - Endpoint GoWA live serta alur tulis checkout Midtrans dan unggah Google Drive E2E belum diuji di produksi.

---

## Cache `immutable` Aset Vite & Structured Data `LocalBusiness` JSON-LD (CSP-Safe) (2027-01-02)

Audit header HTTP produksi (`in-torma.vercel.app`) menemukan seluruh bundel Vite ber-hash (`/assets/*.js`, CSS, WOFF2) masih dikirim dengan `Cache-Control: public, max-age=0, must-revalidate`, sehingga kunjungan ulang selalu memvalidasi ulang setiap aset. Selain itu, Vite SPA belum memiliki JSON-LD `LocalBusiness` seperti `app/layout.tsx`.

- **`vercel.json`**: menambahkan aturan `Cache-Control` khusus tanpa mengubah header keamanan/CSP:
  - `/assets/(.*)` → `public, max-age=31536000, immutable`
  - `/sw.js` → `public, max-age=0, must-revalidate`
  - `/sitemap.xml` & `/robots.txt` → `public, max-age=3600, stale-while-revalidate=86400`
- **`src/lib/seo.ts`**: menambahkan `LOCAL_BUSINESS_LD` (`@type: "LocalBusiness"`, Singkawang, Kalimantan Barat, `areaServed`, `image`) yang disuntikkan ke `<head>` lewat DOM sebagai `<script id="intorma-local-business-ld" type="application/ld+json">` pada rute publik dan otomatis dihapus pada rute `noindex` — `index.html` tetap bebas skrip inline (`script-src 'self'` utuh).
- **`src/lib/seo.test.ts`**: memperluas tes unit untuk JSON-LD `LocalBusiness` (hadir di rute publik, terhapus di `noindex`) dan header `Cache-Control` di `vercel.json`.
- **Produksi terverifikasi**: `GET https://in-torma.vercel.app/api/health` → `build.commit: "74b5a281"`, `ok: true`, `db: "postgres"`, `latencyMs: 47ms`; `GET /api/cron/reminders` tanpa otorisasi → `401 Unauthorized`.
- **Verifikasi:**
  - Uji mutasi `vercel.json` (`/assets/(.*)` diubah dari `immutable`): `MUTATION_EXIT=1` (lalu dikembalikan otomatis).
  - `node scripts/recovery/restore-mutations.mjs --check` → `tidak ada sisa mutasi.`
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - Guard terarah (`server/csp.test.ts`, `route-meta.test.ts`, `route-parity.test.ts`, `seo.test.ts`) → **`20/20` lulus**.
  - `npm run build` → exit `0` (diff metadata-only `api/index.js` dikembalikan).
  - `verify-seo-ld.mjs` di Chrome headless dengan header CSP produksi persis dari `vercel.json`: `/` & `/alat` memuat JSON-LD + canonical valid, `/portal` menghapus JSON-LD + canonical dan memasang `noindex, nofollow`, **`ERRORS=[]`**.
- **Belum terbukti / batasan jujur:**
  - Header live `Cache-Control: immutable` di `/assets/*` baru aktif setelah Vercel selesai men-deploy commit ini (belum dicek ulang pasca-push).
  - Suite penuh `npm test` (1.597+ tes) belum dijalankan ulang pada ronde ini (yang dijalankan: 20 tes SEO/CSP/rute + uji mutasi + `lint` + `build` + Chrome CSP check).
  - Endpoint GoWA live serta alur tulis checkout Midtrans dan unggah Google Drive E2E belum diuji di produksi.

---

## Audit `setState` Parsial, Label `app/admin/konversi`, Smoke Test Live, & Suite Penuh 1.597/1.597 (2027-01-02)

Audit lanjutan `setX(res.arr)` di seluruh `src/pages/**/*.tsx`, textarea `app/admin/**/*.tsx`, serta smoke test GET produksi menemukan 4 celah fallback `?? []` di `AdminInventoryPage`, `AdminOwnerPage`, dan `PortalPage`, plus 2 `<textarea>` tanpa `aria-label` di `app/admin/konversi/page.tsx`.

- **`AdminInventoryPage.tsx`**: menjaga `response.items ?? []` dan `response.movements ?? []`.
- **`AdminOwnerPage.tsx`**: menjaga `res.items ?? []`.
- **`PortalPage.tsx`**: menjaga `res.orders ?? []` (2 lokasi) dan `res.customer?.wa ? res.customer : null`.
- **`app/admin/konversi/page.tsx`**: menambahkan `aria-label` pada kedua `<textarea>` (data sumber & hasil konversi).
- **Smoke test GET produksi (`in-torma.vercel.app`)**:
  - `GET /api/health` → `build.commit: "c6c4cae2"`, `ok: true`, `db: "postgres"`, `latencyMs: 98ms`.
  - Seluruh 9 endpoint publik/SEO/PWA/API (`/`, `/alat`, `/paket`, `/order`, `/kalkulator`, `/sitemap.xml`, `/robots.txt`, `/manifest.webmanifest`, `/api/bootstrap`) → **`200 OK`**.
- **Verifikasi:**
  - `node scripts/recovery/restore-mutations.mjs --check` → `tidak ada sisa mutasi.`
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `npm test` (suite penuh) → **`1597/1597` lulus (`fail 0`, `69.1s`)**.
  - `npm run build` → exit `0` (diff metadata-only `api/index.js` dikembalikan).
  - `npm run next:build` → exit `0` (`78/78` halaman statis).
- **Belum terbukti / batasan jujur:**
  - Deploy produksi untuk commit baru ini belum dicek ulang di `/api/health` (terakhir terverifikasi live: `c6c4cae2`).
  - Endpoint GoWA live (`/api/admin/wa/gowa/chats` & `/send`) serta alur tulis checkout Midtrans dan unggah Google Drive E2E belum diuji di produksi.

---

## Audit Mobile `390×844` & A11y 118 Rute: Fix Crash `/admin/vendor`, Guard `PortalPage`, dan 7 `aria-label` Input (2027-01-02)

Sweep CDP mobile (`390×844`) dengan respons API kosong/parsial sekaligus audit a11y dasar (`h1`, overflow horizontal, `alt` gambar, tombol/input tanpa label) menangkap 1 crash nyata pada `/admin/vendor` (`TypeError: Cannot read properties of undefined (reading 'map')` saat API tidak mengirim `suppliers`/`purchaseOrders`/`items`), 1 akses berisiko di `PortalPage`, dan 7 input/textarea tanpa nama aksesibel.

- **`AdminVendorsPage.tsx` & `AdminProcurementPage.tsx`**: menjaga `suppliers`, `purchaseOrders`, dan `items` dengan fallback `?? []`.
- **`PortalPage.tsx`**: menjaga `bootstrap.settings?.reorderEnabled` dan `bootstrap.services ?? []` agar tidak gagal bila `/api/bootstrap` parsial.
- **Aksesibilitas (`aria-label`)**:
  - `src/pages/admin/AdminMilestone200Page.tsx` & `app/admin/milestone-200/page.tsx` (`<textarea>` WhatsApp Lead Scoring).
  - `src/pages/admin/AdminIntegrationsPage.tsx` (`<textarea>` Parser Draft Roster Jersey).
  - `src/pages/admin/AdminBatchGeneratorPage.tsx` (2 `<input type="file" className="sr-only">`).
  - `src/pages/admin/stiker/PanelData.tsx` & `PanelTemplate.tsx` (2 `<input type="file" className="sr-only">`).
- **Produksi terverifikasi**: `GET https://in-torma.vercel.app/api/health` → `build.commit: "42e9e91b"`, `ok: true`, `db: "postgres"`, `latencyMs: 74`.
- **Verifikasi:**
  - `node scripts/recovery/restore-mutations.mjs --check` → `tidak ada sisa mutasi.`
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `npm run build` → exit `0` (diff metadata-only `api/index.js` dikembalikan via `git checkout -- api/index.js`).
  - `npm run next:build` → exit `0` (`78/78` halaman statis).
  - Guard terarah (`obsidian-geist-v2`, `clipboard`, `admin-headings`, `route-parity`, `procurement`) → **`40/40` lulus**.
  - `verify-mobile-and-a11y.mjs` (`390×844`, 51 rute) → **`TOTAL_ROUTES=51 TOTAL_ISSUES=0`**.
  - `verify-mobile-and-a11y-rest.mjs` (`390×844`, 44 rute, API parsial) → **`TOTAL_ROUTES=44 TOTAL_ISSUES=0`**.
  - `verify-mobile-admin-core.mjs` (`390×844`, 23 rute admin inti terautentikasi) → **`CORE_ADMIN_ROUTES=23 ISSUES=0`**.
- **Belum terbukti / batasan jujur:**
  - Deploy produksi untuk commit baru ini belum dicek ulang di `/api/health` (terakhir terverifikasi live: `42e9e91b`).
  - Suite penuh `npm test` (1.597 tes) belum dijalankan ulang pada ronde ini (yang dijalankan: 40 tes penjaga terarah + `lint` + `build` + `next:build` + 3 sweep CDP mobile/a11y).
  - Pengujian perangkat GoWA live serta alur tulis checkout Midtrans dan unggah Google Drive E2E belum dijalankan di produksi.

---

## Hardening Null-Safety Sisa 32 Rute Admin & Pulihkan Regresi Regex `/admin/konversi-data` (2027-01-02)

Stress-test respons API kosong/parsial (`verify-empty-admin2.mjs`) terhadap **32 rute admin lainnya** menangkap 2 kegagalan (`control-center` dan `notifikasi`), sekaligus suite penuh `npm test` sebelumnya menangkap 1 regresi regex rute `/admin/konversi-data` akibat penggabungan kondisi `||` di `src/App.tsx`. Seluruhnya telah diperbaiki sehingga **57/57 rute admin** tahan respons kosong dan seluruh suite tes hijau.

- **`AdminControlCenterPage.tsx`**: menjaga `json.definitions ?? []`, `json.effective?.[def.key]?.value`, `data.definitions ?? []`, `(data.versions ?? []).some(...)`, `data?.auditLogs?.length ?? 0`, dan `data?.unsupportedCapabilities?.length ?? 0`.
- **`NotificationCenter.tsx`**: menjaga `if (page.preferences) setPreferences(page.preferences);` agar respons parsial tanpa `preferences` tidak menimpa state default.
- **`src/App.tsx`**: memisahkan kondisi alias `/admin/konversi-data` dan `/admin/konversi` menjadi dua baris `if` terpisah agar kedua URL tetap bekerja sekaligus memenuhi kontrak regex `src/lib/konversi/ui-konversi.test.ts`.
- **Verifikasi:**
  - `node scripts/recovery/restore-mutations.mjs --check` → `tidak ada sisa mutasi.`
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `npm test` (suite penuh) → **`1597/1597` lulus (`fail 0`, `68.6s`)**.
  - `npm run build` → exit `0` (diff metadata-only `api/index.js` dikembalikan via `git checkout -- api/index.js`).
  - `verify-empty-admin2.mjs` (`1280×800`, API kosong/parsial): **`ADMIN2_FAILURES=0` (32/32 OK, `sw === cw = 1280`)**.
- **Belum terbukti / batasan jujur:**
  - Deploy produksi untuk commit baru ini belum dicek ulang di `/api/health` (yang terakhir terverifikasi live adalah `74b0fb16`).
  - Endpoint GoWA live (`/api/admin/wa/gowa/chats` & `/send`) belum diuji langsung terhadap perangkat WhatsApp produksi.
  - Alur tulis checkout Midtrans dan unggah Google Drive E2E belum dijalankan terhadap produksi.

---

## Hardening Null-Safety 7 Halaman Admin (Stress-Test API Kosong 25/25 Lulus) (2027-01-02)

Stress-test respons API kosong/parsial (`verify-empty-admin.mjs`) terhadap 25 rute admin inti menangkap **7 crash `TypeError` nyata** (`Halaman gagal dimuat`). Seluruhnya telah diperbaiki dengan penjaga optional chaining/fallback minimal tanpa mengubah perilaku data lengkap.

- **`AdminInventoryPage.tsx`**: membungkus `<section>` audit stok dengan `{audit && (...)}`.
- **`AdminServicesPage.tsx`**: menjaga `pricingAudit?.warnings?.length ?? 0`.
- **`AdminReceivablesPage.tsx`**: menjaga `data?.totals?.totalOutstanding/overdueAmount/disputedCount/count ?? 0`.
- **`AdminSettingsPage.tsx`**: menjaga `integrations?.database && integrations?.whatsapp` serta `integrations?.security?.adminPasswordEnabled`.
- **`AdminSystemPage.tsx`**: menjaga seluruh akses `health?.build?.<field>` dan `health?.gateways?.<field>`.
- **`AdminOpsExtPage.tsx`**: menjaga `data?.accountBalances/assets/trainingPrograms?.length ?? 0`.
- **`AdminIntegrationsPage.tsx`**: menjaga `bloodDiag.bytes != null`, `bloodDiag.exports ?? []`, `webhookLog.retryBackoffScheduleSec ?? []`, dan `webhookLog.events ?? []`.
- **Verifikasi:**
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `npm run build` → exit `0` (diff metadata-only `api/index.js` dikembalikan).
  - `verify-empty-admin.mjs` (`1280×800`, API kosong/parsial): **`ADMIN_FAILURES=0` (25/25 OK, `sw === cw = 1280`, 0 error konsol)**.
- **Belum terbukti / batasan jujur:**
  - Deploy produksi untuk commit hardening ini belum dicek ulang di `/api/health`.
  - Suite penuh `npm test` (1.590+ tes) belum dijalankan ulang pada ronde ini (yang dijalankan: `lint`, `build`, dan stress-test CDP 25 rute admin).
  - Endpoint GoWA live (`/api/admin/wa/gowa/chats` & `/send`) belum diuji langsung terhadap perangkat WhatsApp produksi.

---

## Perbaiki Crash `option_groups` & Empty State `OrderPage` Saat Layanan Kosong (2027-01-02)

Audit `return null;` di seluruh `src/pages/customer/*.tsx` menemukan `OrderPage.tsx` memiliki bug layar kosong yang bahkan lebih berat dari `CalculatorPage.tsx`: ketika `/api/bootstrap` mengembalikan `services: []`, `OrderPage.tsx:115` memicu `TypeError: Cannot read properties of undefined (reading 'option_groups')` sehingga jatuh ke error boundary (`Halaman gagal dimuat`).

- **`src/pages/customer/OrderPage.tsx`**:
  - Mengubah `service.option_groups.find(...)` menjadi `service?.option_groups?.find(...)`.
  - Mengganti `if (!service) return null;` menjadi empty state informatif (`Header` + `Daftar layanan belum tersedia` + tautan `/alat` & `/katalog` + `Footer`).
- **Verifikasi:**
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `npm run build` → exit `0` (diff metadata-only `api/index.js` dikembalikan).
  - Verifikasi visual dari `dist/` (`verify-order-empty.mjs`, 2× DPR `1280×800`, mock `services: []`): **`ORDER_EMPTY {"h1":"Daftar layanan belum tersedia","sw":1280,"cw":1280} ERRORS=[]`**; `order-empty.png` tampil rapi tanpa crash.
  - **Produksi terverifikasi live (`3552e676`)**: `GET /api/health` → `ok: true`, `db: "postgres"`, `latencyMs: 48`, `midtrans: true (production)`, `wa: true (gowa)`, `drive: true`, **`build.commit: "3552e676"`**.
- **Belum terbukti / batasan jujur:**
  - Deploy produksi untuk commit perbaikan `OrderPage` ini belum dicek ulang di `/api/health`.
  - Endpoint GoWA live (`/api/admin/wa/gowa/chats` & `/send`) belum diuji langsung terhadap perangkat WhatsApp produksi.

---

## Strip Tautan Alat Bantu di `/katalog` & `/kalkulator` + Empty State `CalculatorPage` (2027-01-02)

Audit keterjangkauan menemukan pelanggan di halaman bertrafik tinggi (`/katalog` dan `/kalkulator`) belum memiliki jalur menuju 18 alat/paket baru yang sudah di-porting, serta menemukan `CalculatorPage.tsx` mengembalikan `null` (layar hitam kosong) saat daftar layanan kosong.

- **`src/pages/customer/CatalogPage.tsx`**: menambahkan strip 3 kartu ringkas (`Paket Bundling UMKM`, `Bandingkan 3 Pilihan Cetak`, `Hub Alat Cetak`) di bawah kartu `Custom & Proyek Gabungan`.
- **`src/pages/customer/CalculatorPage.tsx`**:
  - Menambahkan strip 4 kartu `Alat bantu sebelum memesan` (`Cek Resolusi (DPI)`, `Panduan Bleed 3 mm`, `Penawaran Instan + DP`, `Hub 18 Alat Cetak`) dengan `pb-28 md:pb-12` agar aman dari bilah sticky mobile.
  - Mengganti `if (!service) return null;` menjadi empty state informatif (`Header` + pesan `Daftar layanan belum tersedia` + tautan `/alat` & `/katalog` + `Footer`).
- **Verifikasi:**
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `route-parity.test.ts` + `v2-tokens-complete.test.ts` → **10/10 lulus**.
  - `npm run build` → exit `0` (diff metadata-only `api/index.js` dikembalikan).
  - QA visual desktop `1280×800` & mobile `390×844` (2× DPR, `verify-crosslinks.mjs` dengan mock `Service` lengkap): **`ERRORS=[]`**, `sw === cw`, strip 3 kolom `/katalog`, strip 4 kolom `/kalkulator`, dan empty state `/kalkulator` tampil rapi.
- **Belum terbukti / batasan jujur:**
  - Deploy produksi untuk commit baru ini belum dicek ulang di `/api/health`.
  - Endpoint GoWA live (`/api/admin/wa/gowa/chats` & `/send`) belum diuji langsung terhadap perangkat WhatsApp produksi.

---

## Perbaikan Aksesibilitas Input Warna & `type="button"` + Verifikasi Live `e82b0317` (2027-01-02)

Menindaklanjuti audit aksesibilitas pada `src/pages/` dan `src/components/`: `0` `<select>` native mentah, `0` `console.log`/`warn`/`error`, `56` kunci `admin-nav.ts` unik tanpa duplikat, dan menangkap 3 celah minor berikut.

- **`src/pages/admin/AdminImposisiPage.tsx` & `app/admin/imposisi/page.tsx`**: menambahkan `aria-label` pada `<input type="color">` (`"Pilih warna untuk uji risiko CMYK"`) dan `<input value={hex}>` (`"Kode warna hex"`), serta menyelaraskan hex sampel gamut `app/admin/imposisi/page.tsx` (`#FE500D` → `#FF5500`) dengan versi Vite.
- **`src/pages/customer/HomeVariants.tsx`**: menambahkan `type="button"` pada tombol tab kategori di `HomeVariantA`.
- **Verifikasi:**
  - `node scripts/recovery/restore-mutations.mjs --check` → bersih (`tidak ada sisa mutasi.`).
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `src/lib/obsidian-geist-v2.test.ts` → **16/16 lulus**.
  - `npm run build` → exit `0` (diff metadata-only `api/index.js` dikembalikan).
  - **Produksi terverifikasi live (`e82b0317`)**: `GET /api/health` → `ok: true`, `db: "postgres"`, `midtrans: true (production)`, `wa: true (gowa)`, `drive: true`, **`build.commit: "e82b0317"`**.
- **Belum terbukti / batasan jujur:**
  - Deploy produksi untuk commit perbaikan aksesibilitas ini belum dicek ulang di `/api/health`.
  - Endpoint GoWA live (`/api/admin/wa/gowa/chats` & `/send`) belum diuji langsung terhadap perangkat WhatsApp produksi.

---

## Unit Test `src/lib/seo.test.ts` & Selaraskan OG/Twitter `app/layout.tsx` + Verifikasi Live `3cd51d84` (2027-01-02)

Melengkapi pengujian perilaku dinamis `applyRouteMeta()` serta menyelaraskan metadata Open Graph / Twitter di Next.js `app/layout.tsx` dengan `index.html` produksi Vite.

- **`src/lib/seo.test.ts`**: menambahkan 2 unit test tanpa dependensi DOM eksternal untuk memverifikasi sinkronisasi `title`, `description`, `og:*`, `twitter:*`, `canonical` (normalisasi query/hash/trailing slash), penghapusan `canonical`/`og:url` saat `noindex`, dan pemulihannya saat kembali ke rute publik.
- **`app/layout.tsx`**: menambahkan `metadataBase`, `openGraph.url`, `openGraph.images` (`/pwa-512x512.png`), dan `twitter` (`card: 'summary'`, `images: ['/pwa-512x512.png']`).
- **Verifikasi:**
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `src/lib/seo.test.ts` + `src/lib/route-meta.test.ts` → **10/10 lulus**.
  - `npm run next:build` → exit `0` (**78/78 halaman statis terbangun**).
  - **Produksi terverifikasi live (`3cd51d84`)**:
    - `GET /api/health` → `ok: true`, `db: "postgres"`, `latencyMs: 43`, `midtrans: true (production)`, `wa: true (gowa)`, `drive: true`, **`build.commit: "3cd51d84"`**.
    - `GET /` HTML memuat `og:site_name`, `og:locale`, `og:url`, `og:image`, `twitter:card="summary"`, `twitter:image`, dan `<link rel="canonical">`.
- **Belum terbukti / batasan jujur:**
  - Tidak ada perubahan pada bundle Vite SPA produksi (`src/`), sehingga `npm run build` tidak dijalankan ulang pada ronde ini.
  - Endpoint GoWA live (`/api/admin/wa/gowa/chats` & `/send`) belum diuji langsung terhadap perangkat WhatsApp produksi.

---

## Lengkapi Metadata Open Graph, Twitter Card & Canonical URL Dinamis (2027-01-02)

Audit `index.html` menemukan `twitter:card="summary_large_image"` tanpa `og:image`/`twitter:image`, serta ketiadaan `og:site_name`, `og:locale`, `og:url`, dan `<link rel="canonical">` pada shell produksi Vite.

- **`index.html`**: menambahkan `og:site_name`, `og:locale="id_ID"`, `og:url`, `og:image` & `twitter:image` mengarah ke `https://in-torma.vercel.app/pwa-512x512.png`, menyesuaikan `twitter:card="summary"` (sesuai rasio ikon persegi 512×512), dan menambahkan `<link rel="canonical" href="https://in-torma.vercel.app/" />` (tanpa skrip inline sehingga CSP ketat tetap utuh).
- **`src/lib/seo.ts`**: memperluas `applyRouteMeta(meta, doc, pathname?)` agar menyinkronkan `twitter:title`, `twitter:description`, `<link rel="canonical">`, dan `og:url` secara dinamis per rute terindeks — serta menghapus `canonical` dan `og:url` pada rute `noindex`.
- **`src/lib/route-meta.test.ts`**: menambahkan tes penjaga metadata OG, Twitter image, dan canonical pada `index.html`.
- **Verifikasi:**
  - Uji mutasi (menghapus `og:image` di `index.html`) → **`MUTATION_EXIT=1`**, dipulihkan dan `node scripts/recovery/restore-mutations.mjs --check` → bersih.
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `route-meta.test.ts` + `route-parity.test.ts` + `server/csp.test.ts` → **17/17 lulus**.
  - `npm run build` → exit `0` (diff metadata-only `api/index.js` dikembalikan).
  - **Produksi (`GET https://in-torma.vercel.app/api/health`)**: `ok: true`, `db: "postgres"`, `latencyMs: 54`, `midtrans: true (production)`, `wa: true (gowa)`, `drive: true`, **`build.commit: "121de8fa"`**.
- **Belum terbukti / batasan jujur:**
  - Deploy produksi untuk commit baru ini belum dicek ulang di `/api/health`.
  - Pratinjau tautan di platform eksternal (WhatsApp/Telegram/X) belum diuji langsung setelah deploy.
  - Endpoint GoWA live (`/api/admin/wa/gowa/chats` & `/send`) belum diuji langsung terhadap perangkat WhatsApp produksi.

---

## Kecualikan `/sitemap.xml` & `/robots.txt` dari Fallback PWA SW + Verifikasi Live SEO (2027-01-02)

Menindaklanjuti audit Service Worker PWA pasca-penambahan `public/sitemap.xml`: `navigateFallbackDenylist` di `vite.config.ts` sebelumnya hanya mengecualikan `/^\/api\//`, sehingga browser dengan SW terpasang berisiko mencegat `/sitemap.xml` dan `/robots.txt` ke `index.html`.

- **`vite.config.ts`**: memperluas `workbox.navigateFallbackDenylist` menjadi `[/^\/api\//, /^\/sitemap\.xml$/, /^\/robots\.txt$/]`.
- **Verifikasi:**
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `npm run build` → exit `0` (diff metadata-only `api/index.js` dikembalikan).
  - `dist/sw.js` → terkonfirmasi memuat `denylist:[/^\/api\//,/^\/sitemap\.xml$/,/^\/robots\.txt$/]`.
  - **Produksi terverifikasi (`9a05a5a7`)**:
    - `GET /api/health` → `ok: true`, `db: "postgres"`, `latencyMs: 48`, `midtrans: true (production)`, `wa: true (gowa)`, `drive: true`, **`build.commit: "9a05a5a7"`**.
    - `GET /sitemap.xml` → **`HTTP 200`**, `Content-Type: application/xml`, `4508 B` (XML valid).
    - `GET /robots.txt` → **`HTTP 200`**, `Content-Type: text/plain; charset=utf-8`, memuat `Sitemap: https://in-torma.vercel.app/sitemap.xml`.
- **Belum terbukti / batasan jujur:**
  - Rollout produksi Vercel untuk commit `vite.config.ts` ini belum dicek ulang pasca-push.
  - Endpoint GoWA live (`/api/admin/wa/gowa/chats` & `/send`) belum diuji langsung terhadap perangkat WhatsApp produksi.

---

## Perbaiki `/sitemap.xml` Produksi Vite (`public/sitemap.xml`) & Selaraskan `robots.txt` (2027-01-02)

Audit SEO menemukan `GET https://in-torma.vercel.app/sitemap.xml` sebelumnya mengembalikan `index.html` (HTML) karena `public/sitemap.xml` belum tersedia untuk runtime Vite produksi (hanya ada `app/sitemap.ts` khusus Next.js, yang bahkan sempat memuat `/portal` dan `/pesan` yang bertanda `noindex`).

- **`public/sitemap.xml`**: membuat sitemap XML valid berisi **26 URL publik terindeks** (tanpa `/portal`, `/pesan`, `/favorit`, `/notifikasi`, `/masuk`, `/workspace`, atau `/admin/*`).
- **`public/robots.txt`**: menambahkan baris `Sitemap: https://in-torma.vercel.app/sitemap.xml`.
- **`app/sitemap.ts`**: menghapus `/portal` dan `/pesan` agar selaras dengan `route-meta.ts` (`noindex`).
- **`src/lib/route-parity.test.ts`**: menambahkan tes penjaga yang memvalidasi setiap `<loc>` di `public/sitemap.xml` unik, ada di `src/App.tsx`, tidak bertanda `noindex`, dan dirujuk oleh `public/robots.txt`.
- **Verifikasi:**
  - Audit tautan & keamanan (`audit-links-and-rel.mjs`): **`DEAD_LINKS=[]`**, **`UNSAFE_BLANK=[]`**.
  - Uji mutasi (menyisipkan `<loc>.../admin</loc>` ke `public/sitemap.xml`) → **`MUTATION_EXIT=1`**, dipulihkan dan `restore-mutations.mjs --check` → bersih.
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `route-parity.test.ts` + `route-meta.test.ts` → **11/11 lulus**.
  - `npm run build` → exit `0`, **`DIST_SITEMAP_EXISTS=True`** (diff metadata-only `api/index.js` dikembalikan).
  - **Produksi (`GET https://in-torma.vercel.app/api/health`)**: `ok: true`, `db: "postgres"`, `latencyMs: 76`, `midtrans: true (production)`, `wa: true (gowa)`, `drive: true`, **`build.commit: "d871599a"`**.
- **Belum terbukti / batasan jujur:**
  - Respons `https://in-torma.vercel.app/sitemap.xml` dan `robots.txt` pasca-push commit ini belum dicek ulang setelah rollout Vercel selesai.
  - Endpoint GoWA live (`/api/admin/wa/gowa/chats` & `/send`) belum diuji langsung terhadap perangkat WhatsApp produksi.

---

## Penjaga Permanen Paritas Rute `app/` vs Vite `src/App.tsx` + Alias `/admin/konversi` (2027-01-02)

Mencegah terulangnya kasus halaman hanya ada di `app/` sementara produksi Vercel men-deploy Vite SPA (`dist/`).

- **`src/lib/route-parity.test.ts`**: menambahkan 3 tes penjaga permanen:
  1. Seluruh halaman publik `app/*/page.tsx` ter-route di `src/App.tsx`.
  2. Seluruh halaman admin `app/admin/*/page.tsx` (selain alias Next.js `desain`/`owner` dan dinamis `pesanan`) ter-route di `src/App.tsx`.
  3. Seluruh 18 tautan kartu di `AlatPage.tsx` (`PUBLIC_TOOLS`) menunjuk ke rute valid di `src/App.tsx`.
- **Temuan nyata yang langsung tertangkap**: `/admin/konversi` ada di `app/admin/konversi/page.tsx` namun di Vite baru tersedia sebagai `/admin/konversi-data`.
  - `src/App.tsx`: menambahkan alias `path === '/admin/konversi'` → `AdminDataConvertPage`.
  - `src/lib/route-meta.ts`: menambahkan metadata `noindex` untuk `/admin/konversi` (ditangkap oleh `route-meta.test.ts`).
- **Verifikasi:**
  - Uji mutasi (menghapus `'/paket'` dari `src/App.tsx`) → **`MUTATION_EXIT=1`**, dipulihkan dan `node scripts/recovery/restore-mutations.mjs --check` → bersih.
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `src/lib/route-parity.test.ts` + `src/lib/route-meta.test.ts` → **10/10 lulus**.
  - `npm run build` → exit `0` (diff metadata-only `api/index.js` dikembalikan).
  - **Produksi (`GET https://in-torma.vercel.app/api/health`)**: `ok: true`, `db: "postgres"`, `latencyMs: 48`, `midtrans: true (production)`, `wa: true (gowa)`, `drive: true`, **`build.commit: "a001f576"`**.
- **Belum terbukti / batasan jujur:**
  - Commit baru ini belum diverifikasi ulang di `/api/health` produksi.
  - Endpoint GoWA live (`/api/admin/wa/gowa/chats` & `/send`) belum diuji langsung terhadap perangkat WhatsApp produksi.

---

## Migrasi 7 Pemanggilan Clipboard `app/admin/*` ke `copyText()` & Perluasan Penjaga (2027-01-02)

Menutup sisa 7 pemanggilan `navigator.clipboard.writeText()` langsung pada folder Next.js `app/admin/*` agar seluruh repo (`src/` dan `app/`) memakai satu jalur aman `copyText()` dari `src/lib/clipboard.ts`.

- **7 file `app/admin/*` diperbarui**: `konversi`, `qr`, `mesin`, `milestone-200`, `template-wa`, `wa-inbox`, `wa-parser` — semuanya memakai `const result = await copyText(...)` dan hanya menampilkan status tersalin saat `result.ok === true`.
- **`src/lib/clipboard.test.ts`**: memperluas kedua tes (`tidak ada komponen yang memakai navigator.clipboard langsung` dan `setiap pemanggilan copyText diperiksa hasilnya`) agar turut memindai direktori `app/`.
- **Verifikasi:**
  - Uji mutasi (mengembalikan `navigator.clipboard.writeText(text)` di `app/admin/qr/page.tsx`) → **`MUTATION_EXIT=1`**, lalu dipulihkan dan `node scripts/recovery/restore-mutations.mjs --check` → bersih.
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `src/lib/clipboard.test.ts` → **8/8 lulus**.
  - `npm run next:build` → exit `0` (**78/78 halaman statis terbangun**).
  - **Produksi (`GET https://in-torma.vercel.app/api/health`)**: `ok: true`, `db: "postgres"`, `latencyMs: 50`, `midtrans: true (production)`, `wa: true (gowa)`, `drive: true`, **`build.commit: "abf88f9c"`** (Hub `/alat` 18 kartu sudah live!).
- **Belum terbukti / batasan jujur:**
  - Nomor rekening hardcoded `BCA 8171 7002 13` di `src/lib/faq-search.ts` masih menunggu konfirmasi pemilik sebelum diubah.
  - Tidak ada perubahan pada bundle Vite SPA produksi (`src/`), sehingga `npm run build` tidak dijalankan ulang pada ronde ini.
  - Endpoint GoWA live (`/api/admin/wa/gowa/chats` & `/send`) belum diuji langsung terhadap perangkat WhatsApp produksi.

---

## Lengkapi Hub `/alat` Menjadi 18 Alat Publik (3×6) + Verifikasi Dual Build (2027-01-02)

Menambahkan 6 tautan halaman publik yang sebelumnya belum tercantum di Hub Alat Cetak (`/alat`) agar seluruh 18 alat/kalkulator pelanggan mudah dijangkau dari satu halaman di kedua runtime (Vite SPA & Next.js `app/`).

- **`src/pages/customer/AlatPage.tsx` & `app/alat/page.tsx`**: menambahkan 6 kartu ke `PUBLIC_TOOLS` (`/bandingkan-paket`, `/penawaran-cepat`, `/promo-musiman`, `/rekomendasi`, `/jadwal-ambil`, `/referral`) sehingga total menjadi 18 kartu simetris (grid 3×6).
- **Verifikasi:**
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - `npm run build` (Vite `dist/` + `api/index.js`) → exit `0` (diff metadata-only `api/index.js` dikembalikan).
  - `npm run next:build` (Next.js 16.5.3 Turbopack) → exit `0`, **78/78 halaman statis terbangun**.
  - Inspeksi visual `verify-vite-public9.mjs` (`1280×800`, 2× DPR): 9/9 `sw === cw = 1280`, **`ERRORS=[]`**; `pub9-alat.png` menampilkan baris awal grid 3 kolom yang rapi (`Bandingkan 3 Pilihan Cetak` terlihat sejajar).
  - **Produksi (`GET https://in-torma.vercel.app/api/health`)**: `ok: true`, `db: "postgres"`, `midtrans: true (production)`, `wa: true (gowa)`, `drive: true`, **`build.commit: "283d7a71"`** (commit perbaikan 1.590/1.590 tes sudah live!).
- **Belum terbukti / batasan jujur:**
  - Tangkapan layar `pub9-alat.png` `1280×800` hanya memperlihatkan bagian atas halaman `/alat` (tidak full-page scroll untuk seluruh 18 kartu).
  - 7 pemanggilan `navigator.clipboard.writeText()` langsung masih tersisa di folder `app/admin/*` (`konversi`, `mesin`, `milestone-200`, `qr`, `template-wa`, `wa-inbox`, `wa-parser`); versi Vite SPA produksi sudah 100% memakai `copyText()`.
  - Nomor rekening hardcoded `BCA 8171 7002 13` di `src/lib/faq-search.ts` masih menunggu konfirmasi pemilik.

---

## Perbaikan 6 Kegagalan Suite Penuh `npm test` + QA Mobile `390×844` (2027-01-02)

Menjalankan suite penuh `npm test` (1.590 tes) pasca-porting 40 halaman Vite SPA menemukan 6 kegagalan nyata yang kini seluruhnya sudah diperbaiki, plus 1 polish grid KPI mobile.

- **22 halaman admin hasil porting (`src/pages/admin/Admin*.tsx`)**: menurunkan `<h1>` ganda menjadi `<h2>` karena `AdminShell` sudah memiliki satu-satunya `<h1>` per rute (`admin-headings.test.ts`).
- **5 halaman admin clipboard**: mengganti `navigator.clipboard.writeText()` langsung ke `copyText()` dari `src/lib/clipboard.ts` (`AdminMesinPage`, `AdminMilestone200Page`, `AdminTemplateWaPage`, `AdminWaInboxPage`, `AdminWaParserPage`) dan hanya menandai tersalin saat `result.ok === true` (`clipboard.test.ts`).
- **CSS `@layer components`**: memisahkan selektor `.oc-btn-primary, .oc-btn-contrast` menjadi blok terpisah di `src/index.css` dan `app/globals.css` tanpa mengubah tampilan tombol (`obsidian-geist-v2.test.ts`).
- **Sampel gamut CMYK**: mengganti hex jingga v1 `#FE500D` pada `AdminImposisiPage.tsx` menjadi `#FF5500` (`obsidian-geist-v2.test.ts`).
- **Allowlist cetak A4**: menambahkan `src/pages/customer/PenawaranPage.tsx` ke `BOLEH_PUTIH` di `src/lib/obsidian-geist-v2.test.ts` (kembaran Next.js `app/penawaran/page.tsx` sudah terdaftar untuk `print:bg-white`).
- **Polish mobile**: mengubah grid KPI `AdminDeadlinePage.tsx` menjadi `grid-cols-2 gap-3 lg:grid-cols-4` agar kedua kartu pesanan tampil di atas lipatan layar `390×844`.
- **Verifikasi:**
  - `node scripts/recovery/restore-mutations.mjs --check` → bersih.
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - Suite penuh `npm test` → **1.590/1.590 lulus (0 gagal, 67,3 s)**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js`; diff metadata-only `api/index.js` dikembalikan).
  - QA mobile `390×844` (2× DPR, `verify-vite-mobile.mjs`): **12/12 rute `OVERFLOW=[]`, `ERRORS=[]`**, dan `mob-deadline.png` diverifikasi ulang.
  - Smoke check produksi GET-only (`https://in-torma.vercel.app`): `/api/health` → `ok: true`, `db: "postgres"`, `latencyMs: 5`, **`build.commit: "53eb70a1"`**, 22/22 rute baru mengembalikan `HTTP 200` (`index.html` SPA).
- **Belum terbukti / batasan jujur:**
  - Deploy produksi untuk commit perbaikan ini belum diverifikasi ulang di `/api/health`.
  - `HTTP 200` pada smoke check produksi hanya memastikan shell `index.html` Vite dilayani; verifikasi render client-side dilakukan lewat Chrome headless lokal terhadap `dist/`.
  - `src/lib/faq-search.ts` masih memuat nomor rekening hardcoded `BCA 8171 7002 13` (menunggu konfirmasi pemilik).
  - Pengujian GoWA live (`/api/admin/wa/gowa/chats` & `/send`) terhadap perangkat WhatsApp produksi belum dijalankan.

---

## Porting 9 Halaman Publik Terakhir ke Vite SPA (Paritas Publik 100%) + Tautan Footer (2027-01-02)

Menuntaskan porting seluruh halaman publik tersisa dari `app/*` ke Vite SPA (`dist/` produksi Vercel) sehingga tidak ada lagi rute publik khusus Next.js yang 404 di produksi (`UNPORTED_PUBLIC_COUNT=0`).

- **9 halaman baru di `src/pages/customer/`** (`Header` + `main#konten` + `Footer`, `AppLink`, token `--v2-*`, dan helper `src/lib/*`):
  - `MerchPage.tsx` → `/merch`
  - `NotaNcrPage.tsx` → `/nota-ncr`
  - `PajakPage.tsx` → `/pajak` (placeholder `Instansi / Usaha` diringkas ke `"Nama instansi / usaha"` di `PajakPage.tsx` & `app/pajak/page.tsx` agar tidak terpotong di grid 2 kolom)
  - `LoyalitasPage.tsx` → `/loyalitas`
  - `JamBukaPage.tsx` → `/jam-buka`
  - `PenawaranPage.tsx` → `/penawaran`
  - `PenawaranCepatPage.tsx` → `/penawaran-cepat`
  - `JadwalAmbilPage.tsx` → `/jadwal-ambil`
  - `ReferralPage.tsx` → `/referral`
- **Routing, SEO & navigasi:**
  - `src/App.tsx`: lazy import & route branch untuk 9 rute baru.
  - `src/lib/route-meta.ts`: metadata SEO publik (terindeks) untuk 9 rute baru.
  - `src/components/layout/Footer.tsx`: menambah tautan `Paket bundling` (`/paket`) dan `Hub alat cetak` (`/alat`) pada kolom `Layanan` (seimbang 6–6 dengan kolom `Akses & info`).
- **Verifikasi:**
  - `node scripts/recovery/restore-mutations.mjs --check` → bersih.
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - Guard subset (`route-meta`, `v2-tokens-complete`, `nav-redesign`, `bundle-contrast`) → **21/21 lulus**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js`; diff metadata-only `api/index.js` dikembalikan dengan `git checkout -- api/index.js`).
  - Paritas direktori `app/`: **`UNPORTED_PUBLIC_COUNT=0`**.
  - Inspeksi visual dari `dist/` (`verify-vite-public-b2.mjs`, 2× DPR `1280×800`): 9/9 rute `sw === cw = 1280`, **`ERRORS=[]`**, plus verifikasi ulang `pubb2-pajak.png` (`"Nama instansi / usaha"` utuh).
- **Belum terbukti / batasan jujur:**
  - Jawaban FAQ di halaman `/referral` (`src/lib/faq-search.ts`) memuat nomor rekening hardcoded (`BCA 8171 7002 13`) — sengaja tidak diubah tanpa konfirmasi pemilik karena berkaitan dengan data bisnis.
  - Deploy produksi pasca-push (`13bd2ea` dan commit baru ini) perlu diverifikasi ulang via `GET /api/health`.
  - Suite penuh `npm test` (1.580+ tes) belum dijalankan ulang sejak porting batch Vite SPA ini; yang dijalankan adalah subset penjaga + RBAC + WA yang relevan.

---

## Porting 9 Halaman Publik Pelanggan Batch 1 ke Vite SPA (2027-01-02)

Mem-porting 9 halaman publik bernilai tinggi dari folder Next.js `app/*` ke Vite SPA (`dist/` produksi Vercel) agar dapat diakses langsung di `https://in-torma.vercel.app` tanpa 404.

- **9 halaman baru di `src/pages/customer/`** (memakai `Header` + `main#konten` + `Footer`, `AppLink` dari `src/lib/router`, token `--v2-*`, dan helper `src/lib/*` yang sama):
  - `AlatPage.tsx` → `/alat` (Hub alat cetak & konverter satuan live)
  - `PaketPage.tsx` → `/paket` (Paket bundling UMKM & tabel perbandingan bahan)
  - `BandingkanPaketPage.tsx` → `/bandingkan-paket` (Perbandingan Ekonomis / Standar / Premium)
  - `EstimasiKilatPage.tsx` → `/estimasi-kilat` (Biaya prioritas & lembar stiker A3+)
  - `PreflightPage.tsx` → `/preflight` (Cek resolusi DPI file cetak)
  - `UkuranPage.tsx` → `/ukuran` (Standar ukuran kertas & estimator ongkir Kalbar)
  - `PanduanDesainPage.tsx` → `/panduan-desain` (Rasio anti-gepeng, tinggi font jarak baca, bleed 3 mm)
  - `PromoMusimanPage.tsx` → `/promo-musiman` (Simulasi cashback musiman & event)
  - `RekomendasiPage.tsx` → `/rekomendasi` (Rekomendasi produk pelengkap pintar)
- **Integrasi routing & SEO:**
  - `src/App.tsx`: lazy import & route branch untuk 9 rute baru.
  - `src/lib/route-meta.ts`: metadata SEO publik (terindeks) untuk 9 rute baru.
- **Verifikasi:**
  - `node scripts/recovery/restore-mutations.mjs --check` → bersih.
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - Guard subset (`route-meta`, `v2-tokens-complete`, `nav-redesign`, `bundle-contrast`) → **21/21 lulus**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js`; diff metadata-only `api/index.js` dikembalikan).
  - Inspeksi visual dari `dist/` (`verify-vite-public9.mjs`, 2× DPR `1280×800`): 9/9 rute `sw === cw = 1280`, judul tab SEO sesuai, **`ERRORS=[]`**.
- **Belum terbukti / batasan jujur:**
  - 9 halaman publik tersisa (`/merch`, `/nota-ncr`, `/pajak`, `/loyalitas`, `/jam-buka`, `/penawaran`, `/penawaran-cepat`, `/jadwal-ambil`, `/referral`) — sebagian sudah ditautkan dari `/alat`, `/estimasi-kilat`, dan `/paket` — belum di-porting ke Vite SPA pada ronde ini.
  - Tautan `/alat` dan halaman baru lainnya belum ditambahkan ke navigasi utama/footer Vite SPA.
  - Deploy produksi pasca-push untuk `bd68142` maupun commit baru ini perlu diverifikasi ulang melalui `GET /api/health`.

---

## Porting 3 Rute Admin API-Backed Terakhir + Paritas API GoWA Express & Polish Keuangan/WA Parser (2027-01-02)

Menuntaskan porting halaman admin tersisa dari Next.js `app/admin/*` ke Vite SPA (`dist/`) sekaligus menambahkan endpoint Express `/api/admin/wa/gowa/*` yang sebelumnya hanya ada di `app/api/admin/wa/gowa/*`.

- **Paritas API Express (`server/routes/wa.ts` + bundle `api/index.js`):**
  - Menambahkan `GET /api/admin/wa/gowa/chats` dan `POST /api/admin/wa/gowa/send` memakai helper yang sudah ada (`lookupWhatsAppStatus`, `fetchGowaChats`, `sendWhatsAppMessage`, `checkAdminPermission(req, res, 'dashboard:all')`, `writeLimiter()`, validasi Zod, `normalizeWA`, dan `storeRepo.addAudit`).
  - Memperbaiki pula tombol digest WA pada `AdminAutopilotPage` yang sebelumnya memanggil `/api/admin/wa/gowa/send` (404 di Express).
  - Menambahkan kedua endpoint ke uji akses tanpa token di `server/routes/rbac-guard.test.ts`.
- **3 halaman admin baru di `src/pages/admin/`:**
  - `AdminDeadlinePage.tsx` → `/admin/deadline` (`Radar Deadline`, memanggil `GET /api/admin/dashboard`; masuk `ADMIN` & `PRODUCTION`, tautan detail mengarah ke `/admin/pesanan`).
  - `AdminWaBroadcastPage.tsx` → `/admin/wa-broadcast` (`Broadcast WA`, khusus `OWNER` sesuai izin server `dashboard:all`).
  - `AdminWaInboxPage.tsx` → `/admin/wa-inbox` (`WA GoWA Live`, khusus `OWNER` sesuai izin server `dashboard:all`).
  - Didaftarkan di `src/App.tsx`, `src/components/layout/admin-nav.ts`, `src/lib/workspace-session.ts`, dan `src/lib/route-meta.ts` (`noindex`).
- **2 polish visual dari inspeksi ronde sebelumnya:**
  - `src/pages/admin/AdminWaParserPage.tsx` & `app/admin/wa-parser/page.tsx`: memakai helper waktu lokal `toLocalDatetimeInput()` agar nilai awal `Target Tenggat Selesai` benar-benar +24 jam waktu lokal WIB (bukan UTC `.toISOString().slice(0, 16)` yang tampil ~17 jam).
  - `src/pages/admin/AdminKeuanganPage.tsx`: menambahkan judul `1. Rasio Keuangan & Laba Bersih` agar penomoran kartu `1.`–`5.` konsisten.
- **Verifikasi:**
  - `node scripts/recovery/restore-mutations.mjs --check` → bersih (`tidak ada sisa mutasi.`).
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - Tes gabungan (`admin-nav-and-nullsafe`, `nav-redesign`, `route-meta`, `v2-tokens-complete`, `workspace-session`, `server/routes/rbac-guard.test.ts`, `server/routes/wa.test.ts`) → **46/46 lulus**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js` diperbarui karena perubahan `server/routes/wa.ts`).
  - Verifikasi visual dari `dist/` (`verify-vite-ported3.mjs`, 2× DPR `1280×800`): 5/5 rute (`deadline`, `wa-broadcast`, `wa-inbox`, `keuangan`, `wa-parser`) `sw === cw = 1280`, **`ERRORS=[]`**, dan `Status SLA: Tersisa 23 jam 59 mnt`.
  - Audit direktori `app/admin`: tersisa hanya `/admin/desain` dan `/admin/owner` yang merupakan folder khusus Next.js (di Vite terlayani melalui `/admin/studio` dan `/admin/pemilik`).
- **Belum terbukti / batasan jujur:**
  - Endpoint `/api/admin/wa/gowa/chats` dan `/api/admin/wa/gowa/send` belum diuji langsung terhadap perangkat GoWA produksi (hanya diuji guard `401` tanpa token di `rbac-guard.test.ts` dan mock CDP untuk tampilan UI).
  - Verifikasi deploy produksi Vercel pasca-push (`GET /api/health` dan `build.commit`) belum dijalankan sampai deploy selesai.
  - Halaman publik khusus Next.js (`/paket`, `/bandingkan-paket`, `/estimasi-kilat`, dll.) belum di-porting ke Vite SPA.

---

## Porting 11 Halaman Alat Admin Batch 2 ke Vite SPA + Perbaikan `textarea.oc-input` (2027-01-02)

Melanjutkan migrasi halaman khusus Next.js `app/admin/*` ke Vite SPA (`dist/` produksi Vercel) agar seluruh alat kalkulator dan utilitas operasional aktif tanpa 404.

- **11 halaman baru di `src/pages/admin/`** (memakai `AdminShell` + modul `src/lib/*` yang sama):
  - `AdminEnginePage.tsx` → `/admin/engine` (`High Engine`)
  - `AdminKeuanganPage.tsx` → `/admin/keuangan` (`Keuangan`, diringkas dari `Keuangan & Stok` agar tidak terpotong di sidebar `208px`)
  - `AdminTargetPage.tsx` → `/admin/target` (`Target BEP`)
  - `AdminKalkulatorTeknisPage.tsx` → `/admin/kalkulator-teknis`
  - `AdminKatalogCetakPage.tsx` → `/admin/katalog-cetak`
  - `AdminKertasPage.tsx` → `/admin/kertas`
  - `AdminMesinPage.tsx` → `/admin/mesin`
  - `AdminPlotterPage.tsx` → `/admin/plotter`
  - `AdminShiftPage.tsx` → `/admin/shift`
  - `AdminTemplateWaPage.tsx` → `/admin/template-wa`
  - `AdminWaParserPage.tsx` → `/admin/wa-parser`
- **Integrasi routing, sidebar, RBAC & SEO:**
  - `src/App.tsx`: lazy import & route branch untuk 11 rute baru.
  - `src/components/layout/admin-nav.ts`: tambah 11 `AdminNavKey` & item menu; label `keuangan` diringkas menjadi `Keuangan`.
  - `src/lib/workspace-session.ts`: `engine`, `keuangan`, `target` khusus `OWNER`; 8 lainnya di `ADMIN`; 5 rute produksi di `PRODUCTION`; `shift` di `INVENTORY_QC`.
  - `src/lib/route-meta.ts`: metadata `noindex` untuk seluruh 11 rute.
- **Perbaikan akar `textarea.oc-input` (berdampak pada 9 textarea di `src/` & `app/`):**
  - `src/index.css` & `app/globals.css`: menambahkan `textarea.oc-input { height: auto; min-height: 2.25rem; padding-block: 0.5rem; }` agar `<textarea rows={...} className="oc-input">` tidak tertekan menjadi 1 baris (`2.25rem`).
  - `src/lib/v2-tokens-complete.test.ts`: menambahkan penjaga `textarea.oc-input` di kedua stylesheet (uji mutasi menghapus blok di `src/index.css` → `MUTATION_EXIT=1`).
- **Verifikasi:**
  - `node scripts/recovery/restore-mutations.mjs --check` → bersih (`tidak ada sisa mutasi.`).
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - Guard subset (`admin-nav-and-nullsafe`, `nav-redesign`, `route-meta`, `v2-tokens-complete`, `workspace-session`) → **26/26 lulus**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js`; diff metadata-only `api/index.js` dikembalikan dengan `git checkout -- api/index.js`).
  - Verifikasi visual ulang dari `dist/` (`verify-vite-ported11.mjs`, 2× DPR `1280×800`): 11/11 rute `sw === cw = 1280`, **`ERRORS=[]`**. Inspeksi screenshot ulang `v11-keuangan.png` (`Keuangan` utuh di sidebar) dan `v11-wa-parser.png` (textarea menampilkan 6 baris penuh).
- **Belum terbukti / batasan jujur:**
  - Temuan visual minor yang belum diubah pada ronde ini: nilai awal `Target Tenggat Selesai` di `AdminWaParserPage.tsx` (dan `app/admin/wa-parser/page.tsx`) memakai `.toISOString().slice(0, 16)` (UTC), sehingga offset WIB tampil sebagai ~17 jam bukan 24 jam penuh; kartu teratas di `AdminKeuanganPage.tsx` belum diberi nomor `1. ...` sejajar kartu `2.`–`5.`.
  - 3 rute admin khusus Next.js yang memanggil API (`/admin/deadline`, `/admin/wa-broadcast`, `/admin/wa-inbox`) belum di-porting ke Vite SPA.
  - Deploy produksi pasca-push (`https://in-torma.vercel.app`) belum diverifikasi pada commit baru ini.

---

## Porting 8 Halaman Alat Admin ke Vite SPA (`dist/` Produksi Vercel) (2027-01-02)

Menindaklanjuti laporan 404 pada produksi (`https://in-torma.vercel.app`) karena `vercel.json` men-deploy Vite SPA (`dist/`), sementara 8 alat admin tersebut sebelumnya hanya ada di folder Next.js `app/admin/*`.

- **8 halaman baru di `src/pages/admin/`** (memakai `AdminShell` + modul kalkulator `src/lib/*` yang sama, termasuk perbaikan label `HPP (Rp)` di `AdminAutopilotPage` dan grid 2 kolom `Standing Banner` di `AdminSablonUvPage`):
  - `AdminKasirPage.tsx` → `/admin/kasir` (`Tutup Kasir & QC`)
  - `AdminHppPage.tsx` → `/admin/hpp` (`Kalkulator HPP`)
  - `AdminGrosirPage.tsx` → `/admin/grosir` (`Kalkulator Grosir`)
  - `AdminImposisiPage.tsx` → `/admin/imposisi` (`Imposisi & Roll`)
  - `AdminSablonUvPage.tsx` → `/admin/sablon-uv` (`Sablon, DTF & UV`)
  - `AdminSignageProPage.tsx` → `/admin/signage-pro` (`Signage & Lembur`)
  - `AdminMilestone200Page.tsx` → `/admin/milestone-200` (`Wave 200 Hub`)
  - `AdminAutopilotPage.tsx` → `/admin/autopilot` (`Autopilot v2`, memakai `getAdminToken()` dari `src/lib/api.ts`)
- **Integrasi routing, sidebar, RBAC & SEO:**
  - `src/App.tsx`: lazy import & route branch untuk 8 path baru.
  - `src/components/layout/admin-nav.ts`: tambah 8 `AdminNavKey` & item menu (seluruh label `<= 17` karakter).
  - `src/lib/workspace-session.ts`: `milestone-200` & `autopilot` khusus `OWNER`; 6 kalkulator operasional masuk `ADMIN`, 4 relevan ke `PRODUCTION`, dan `kasir` ke `INVENTORY_QC`.
  - `src/lib/route-meta.ts`: metadata `noindex` untuk seluruh 8 rute.
- **Verifikasi:**
  - `npm run lint` (`tsc --noEmit`) → exit `0`.
  - Guard subset (`admin-nav-and-nullsafe`, `nav-redesign`, `route-meta`, `v2-tokens-complete`, `workspace-session`) → **25/25 lulus**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js`; diff metadata-only `api/index.js` dikembalikan).
  - Screenshot langsung dari bundle produksi Vite `dist/` (Chrome headless CDP 2× DPR, `1280×800`, `sw === cw`): seluruh 8 rute merender konten asli tanpa 404 maupun overflow horizontal. *(Catatan jujur: 1 error konsol di log CDP muncul saat harness membuka `/` dengan mock `settings: {}` kosong — bukan pada 8 rute admin yang di-porting.)*
- **Belum terbukti / batasan jujur:**
  - Rute `app/admin/*` dan publik lainnya yang masih hanya ada di `app/` (mis. `/admin/deadline`, `/admin/engine`, `/admin/keuangan`, `/paket`, `/bandingkan-paket`, dll.) belum di-porting ke Vite SPA pada ronde ini.
  - Verifikasi produksi pasca-push (`GET /api/health` dan cek HTTP/visual produksi) belum dijalankan sampai deploy Vercel selesai.

---

## Polish Label `HPP (Rp)` `/admin/autopilot` & Grid Select `/admin/sablon-uv` (2027-01-02)

Menindaklanjuti dua catatan visual minor dari audit 8 alat admin khusus Next.js.

- **`app/admin/autopilot/page.tsx`:** membungkus input `45.000` pada bagian `3. Simulasi Elastisitas Margin` dengan `<label>` `HPP (Rp)` yang jelas dan `flex-wrap`.
- **`app/admin/sablon-uv/page.tsx`:** mengubah grid Standing Banner menjadi 2 kolom (`grid-cols-1 gap-3 sm:grid-cols-2`, `min-w-0` pada select, dan `Qty` `sm:col-span-2`) agar `Roll-Up 80×200`, `Albatros / Luster`, dan angka `Qty` tampil utuh tanpa terpotong atau meluber antar kartu.
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Guard `v2-tokens-complete.test.ts` → **5/5 lulus**.
  - `npm run next:build` → exit `0` (**78/78 halaman statis**).
  - Screenshot ulang Chrome headless CDP (2× DPR, `1280×800`, `sw === cw`, `ERRORS=[]`): `/admin/autopilot` dan `/admin/sablon-uv`.
- **Belum terbukti / batasan jujur:**
  - Verifikasi produksi tetap GET-only; belum diuji di perangkat fisik atau browser non-Blink.

---

## Audit Visual 8 Alat Admin Khusus Next.js (`app/admin/*`) (2027-01-02)

Melakukan audit visual Chrome headless CDP (2× DPR, `1280×800`) dengan intersepsi mock `Fetch.enable` (hanya di harness CDP, tanpa menyentuh kode/guard keamanan aplikasi) untuk 8 halaman alat admin khusus Next.js:

- **Lulus bersih (`sw === cw`, `ERRORS=[]`):**
  - `/admin/kasir` (`Tutup Kasir Harian, QC & Stok Roll`)
  - `/admin/hpp` (`Kalkulator HPP & Margin Laba`)
  - `/admin/grosir` (`Kalkulator Grosir & Produksi`)
  - `/admin/imposisi` (`Imposisi Lembar, Roll & CMYK`)
  - `/admin/sablon-uv` (`Kalkulator Sablon, DTF, UV & Standing Banner`)
  - `/admin/signage-pro` (`Neon Flex, Car Wrap, Plakat, Jersey & Lembur`)
  - `/admin/milestone-200` (`Wave 200 Command Hub`)
  - `/admin/autopilot` (`Autopilot Operasional Studio`)
- **Verifikasi guard autentikasi:** tanpa intersepsi `/api/admin/me`, kedelapan rute otomatis mengarahkan ke `/admin/login`.
- **Catatan polish minor (belum diubah):**
  - Di `/admin/autopilot`, input `45.000` pada bagian `3. Simulasi Elastisitas Margin` belum memiliki label teks yang terlihat (`HPP (Rp)`).
  - Di `/admin/sablon-uv`, select 3 kolom memotong label `Roll-Up ...` / `Albatro...`.
- **Belum terbukti / batasan jujur:**
  - Tidak ada perubahan kode sumber aplikasi pada ronde ini (hanya catatan progres).
  - Verifikasi produksi GET-only; belum diuji di perangkat fisik atau browser non-Blink.

---

## Audit Visual 11 Halaman Publik Next.js Tersisa + 3 Mobile & Perbaikan Rating Kosong `/ulasan` (2027-01-02)

Menuntaskan audit visual seluruh halaman publik Next.js (`app/`) — desktop `1280×800` dan mobile `390×844` (`next start` lokal, Chrome headless CDP 2× DPR).

- **Perbaikan kejujuran metrik (`app/ulasan/page.tsx`):**
  - Saat `reviews.length === 0`, sebelumnya nilai `average` dipatok ke `5` sehingga menampilkan `★ 5.0 / 5 (0 ulasan)`.
  - Diubah agar `average` bernilai `null` saat kosong, badge menampilkan `— / 5 (0 ulasan)` dengan ikon bintang netral.
- **Penjaga regresi (`src/lib/review-score.test.ts`):**
  - Menambah tes `app/ulasan tidak memalsukan rating 5.0 saat daftar ulasan kosong` (uji mutasi atomik `: null` → `: 5`: gagal sesuai ekspektasi `MUTATION_EXIT=1`, dipulihkan bersih).
- **QA visual (Chrome headless CDP 2× DPR, `sw === cw`, `ERRORS=[]`):**
  - 11 halaman publik desktop (`1280×800`): `/jadwal-ambil`, `/jam-buka`, `/panduan-desain`, `/penawaran`, `/penawaran-cepat`, `/pesan`, `/portal`, `/referral`, `/rekomendasi`, `/ukuran`, `/ulasan`.
  - 3 tampilan mobile (`390×844`): `/`, `/paket`, `/order`.
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Guard subset (`review-score`, `v2-tokens-complete`) → **8/8 lulus**.
  - `npm run next:build` → exit `0` (**78/78 halaman statis**).
- **Belum terbukti / batasan jujur:**
  - Halaman Next.js `app/admin/*` (padanan Next.js dari console admin Vite yang sudah diaudit penuh) belum diaudit visual satu per satu di runtime Next.js.
  - Konten dinamis SSR/API dijalankan tanpa DB Postgres lokal (verifikasi produksi tetap GET-only).
  - Belum diuji di perangkat fisik atau browser non-Blink.

---

## Audit Integritas Kelas `oc-*`, Tambahan `.comfort-target` & QA 8 Halaman Sekunder Next.js (2027-01-02)

Menjalankan pemindaian terprogram untuk seluruh kelas `oc-*` dan kelas utilitas lintas `src/` dan `app/`, ditambah audit visual 8 halaman sekunder Next.js `app/`.

- **Audit kelas `oc-*` (seluruh `src/` & `app/`):**
  - `src/index.css`: **19/19** kelas `oc-*` terdefinisi (0 hilang).
  - `app/globals.css`: **19/19** kelas `oc-*` terdefinisi (0 hilang).
  - Menambah penjaga permanen `semua kelas oc-* yang dipakai di src/ dan app/ didefinisikan di kedua stylesheet` di `src/lib/v2-tokens-complete.test.ts` (uji mutasi atomik hapus `.oc-btn-neutral` di `app/globals.css`: `MUTATION_EXIT=1`, dipulihkan bersih).
- **Perbaikan `.comfort-target` (`app/globals.css`):**
  - `app/admin/login/page.tsx` memakai `.comfort-target` yang sebelumnya hanya didefinisikan di `src/index.css`. Definisi minimal `.comfort-target` (`position: relative` + `::before` `inset: -2px`) disalin ke `app/globals.css`.
- **QA visual 8 halaman sekunder Next.js (`next start` lokal, Chrome headless CDP 2× DPR, `1280×800`, `sw === cw`, `ERRORS=[]`):**
  - `/bandingkan-paket`, `/estimasi-kilat`, `/loyalitas`, `/merch`, `/nota-ncr`, `/pajak`, `/preflight`, `/promo-musiman`.
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Guard subset (`v2-tokens-complete`, `admin-login-badges`) → **12/12 lulus**.
  - `npm run next:build` → exit `0` (**78/78 halaman statis**).
  - `GET https://in-torma.vercel.app/api/health` → `ok: true`, `db: "postgres"` (`2ms`), `build.commit: "b1788375"`.
- **Belum terbukti / batasan jujur:**
  - Halaman Next.js `app/admin/*` dan beberapa halaman publik tersisa (`/jadwal-ambil`, `/jam-buka`, `/panduan-desain`, `/penawaran`, `/penawaran-cepat`, `/pesan`, `/portal`, `/referral`, `/rekomendasi`, `/ukuran`, `/ulasan`) belum diaudit visual di browser pada sesi ini.
  - Tidak ada uji tulis ke DB/API produksi (GET-only) dan belum diuji di perangkat fisik atau browser non-Blink.

---

## Audit Visual Next.js `app/` (8 Halaman) & Perbaikan `.oc-btn-contrast` (59 Tombol) + `[object Object]` (2027-01-02)

Menjalankan server Next.js lokal sementara (`next start`) dan audit visual Chrome headless CDP (2× DPR, `1280×800`) pada 8 halaman `app/`: `/`, `/paket`, `/katalog`, `/kalkulator`, `/order`, `/admin/login`, `/faq`, dan `/download`. Audit langsung menemukan 2 bug nyata di produksi:

- **Bug 1 — Kelas `.oc-btn-contrast` belum didefinisikan (`app/globals.css`, `src/index.css`):**
  - Dipakai di **59 tempat** (55 di `app/` termasuk `/order`, `/katalog`, `/download`, `/admin/*`, serta 4 di `src/` termasuk `AdminReceivablesPage`, `AdminIncidentsPage`, `AdminSettingsPage`, `AppErrorBoundary`) sehingga tombol aksi utama tampil tanpa latar/kontras.
  - Didefinisikan identik dengan `.oc-btn-primary` (`--v2-bg-button-contrast`, `--v2-text-inverse`, `--v2-elevation-button-contrast`, hover `--v2-bg-button-contrast-hover`) di kedua stylesheet.
- **Bug 2 — `[object Object]` pada kartu `Database` di `/admin/login` (`app/admin/login/page.tsx`, `src/pages/admin/AdminLoginPage.tsx`):**
  - Endpoint Next.js `app/api/health/route.ts` mengembalikan `db` berupa objek (`{ ok, mode }`), sedangkan Express mengembalikan string (`"postgres"`). Kedua halaman login kini menormalisasi `data.db` (`string` vs objek `driver`/`mode`/`ok`) dan `latencyMs` secara aman.
- **Penjaga regresi (`src/lib/admin-login-badges.test.ts`):**
  - Menambah 2 tes: normalisasi `data.db` di kedua halaman login serta keberadaan definisi `.oc-btn-contrast` di `src/index.css` dan `app/globals.css`.
  - Uji mutasi atomik pada `app/globals.css` (hapus selector `.oc-btn-contrast`): gagal sesuai ekspektasi (`MUTATION_EXIT=1`), dipulihkan bersih.
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Guard subset (`admin-login-badges`, `v2-tokens-complete`) → **11/11 lulus**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js`; diff metadata-only `api/index.js` dikembalikan).
  - `npm run next:build` → exit `0` (**78/78 halaman statis**).
  - Screenshot ulang Chrome headless CDP (2× DPR, `1280×800`, `sw === cw`, `ERRORS=[]`): 8 halaman `app/` + 6 halaman admin Vite (`Catat Aktivitas`, `Buka Control Center`, `Kirim Laporan` kini kontras tajam).
- **Belum terbukti / batasan jujur:**
  - Server lokal Next.js dijalankan tanpa koneksi DB Postgres (`unknown` di `/admin/login`, `0 layanan` di `/katalog`), sehingga isi katalog dinamis SSR belum diverifikasi terhadap DB produksi (verifikasi produksi tetap GET-only).
  - Sisa ~70 halaman sekunder Next.js (`app/admin/*`, `/nota-ncr`, `/pajak`, dll.) belum diaudit satu per satu secara visual.
  - Belum diuji di perangkat fisik atau browser non-Blink.

---

## Migrasi Tuntas Token `--v2-*` di Helper `src/lib/*.ts` & Verifikasi `next:build` 78/78 (2027-01-02)

Menyapu sisa alias CSS v1 di berkas runtime non-test `src/lib/*.ts` dan memverifikasi ulang build Next.js setelah seluruh perbaikan sesi ini.

- **Migrasi token (`src/lib/customer-badges.ts`, `src/lib/qc.ts`, `src/lib/status.ts`):**
  - `customer-badges.ts`: `BADGE_TONE_CLASS` pindah ke `--v2-border-strong`, `--v2-bg-deep`, `--v2-text-muted`, `--v2-success-*`, `--v2-warning-*`, `--v2-danger-*`.
  - `qc.ts`: `QC_STATUS_META` pindah ke `--v2-warning-*`, `--v2-success-*`, `--v2-danger-*`, `--v2-bg-layer-02`, `--v2-text-muted`, `--v2-border-base`.
  - `status.ts`: 5 properti `color` di `STATUS_META` pindah ke `--v2-warning-fg`, `--v2-text-accent`, `--v2-success-fg`, `--v2-danger-fg`.
- **Penjaga regresi (`src/lib/v2-tokens-complete.test.ts`):**
  - Menambah tes `helper runtime src/lib/*.ts bebas alias token CSS v1` (uji mutasi atomik pada `src/lib/qc.ts`: `MUTATION_EXIT=1`, dipulihkan bersih).
  - Kini seluruh `src/**/*.tsx`, `app/**/*.tsx`, dan helper `src/lib/*.ts` dijaga otomatis bebas token CSS v1.
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Guard subset (`v2-tokens-complete`, `customer-badges`, `qc`, `qc-rework-ui`) → **30/30 lulus**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js` ikut diregenerasi karena `qc.ts` & `status.ts` dibundle server-side).
  - `npm run next:build` → exit `0` (**78/78 halaman statis**).
- **Belum terbukti / batasan jujur:**
  - Audit visual browser langsung untuk halaman runtime Next.js (`app/`) belum dilakukan (baru terverifikasi lewat `next:build` 78/78).
  - Tidak ada uji tulis ke DB/API produksi (GET-only) dan belum diuji di perangkat fisik atau browser non-Blink.

---

## Perbaikan Bintang Pecahan `AdminReviewsPage` & Migrasi Token `EVENT_TYPE_META` (2027-01-02)

Menindaklanjuti dua temuan minor dari audit batch 4 tanpa mengarang data libur SKB 2027.

- **Bintang pecahan 5-star (`src/pages/admin/AdminReviewsPage.tsx`):**
  - Sebelumnya memakai `Array.from({ length: rev.rating })` sehingga rating `4.5` terpotong menjadi 4 bintang penuh.
  - Kini merender tepat 5 bintang dengan dukungan penuh, setengah bintang (clip `w-1/2` di atas outline), bintang kosong, `aria-label` eksplisit (`Rating 4.5 dari 5`), dan angka mono `4.5` untuk rating pecahan.
- **Migrasi token `--v2-*` (`src/lib/national-events.ts`):**
  - Mengganti 4 alias CSS v1 di `EVENT_TYPE_META` (`--danger`, `--accent`, `--accent-soft`, `--warning`, `--danger-fg`, `--warning-fg`) ke token kanonik `--v2-danger-*`, `--v2-info-*`, dan `--v2-warning-*`.
  - Data acara tetap `NATIONAL_EVENTS_2026` (tidak memalsukan tanggal hari besar keagamaan 2027 tanpa acuan resmi SKB 3 Menteri).
- **Penjaga regresi (`src/lib/admin-nav-and-nullsafe.test.ts`):**
  - Menambah tes `AdminReviewsPage merender 5 bintang dengan dukungan setengah bintang pecahan` (uji mutasi atomik gagal sesuai ekspektasi, `MUTATION_EXIT=1`).
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Guard subset (`admin-nav-and-nullsafe`, `v2-tokens-complete`, `review-score`) → **9/9 lulus**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js`; diff metadata-only `api/index.js` dikembalikan).
  - Screenshot Chrome headless CDP (2× DPR, `1280×800`, `sw === cw`, `ERRORS=[]`): `/admin/ulasan` (`4.5` setengah bintang) dan `/admin/kalender` (badge `--v2-*` tajam).
- **Belum terbukti / batasan jujur:**
  - Data kalender kampanye 2027 belum tersedia karena menunggu tanggal resmi SKB 3 Menteri 2027.
  - Halaman runtime Next.js (`app/`) belum diaudit ulang secara visual di browser pada sesi ini.
  - Tidak ada uji tulis ke DB/API produksi (GET-only) dan belum diuji di perangkat fisik atau browser non-Blink.

---

## Audit Visual 4 Rute Admin Terakhir & Suite Tes Penuh 1.583/1.583 Lulus (2027-01-02)

Menuntaskan sapuan QA visual Chrome headless CDP (2× DPR, `1280×800`) untuk seluruh rute admin tersisa (`/admin/pengaturan/control-center`, `/admin/rules-spk`, `/admin/integrations`, `/admin/lapangan`) sekaligus verifikasi suite tes penuh setelah rangkaian perbaikan UI/UX, null-safety, dan kontras.

- **QA visual (Chrome headless CDP 2× DPR, `1280×800`, `sw === cw`, `ERRORS=[]`):**
  - `/admin/pengaturan/control-center` (`Pusat Kebijakan & UMK`) — rapi, badge risiko/versi & nilai `50 %` konsisten.
  - `/admin/rules-spk` (`Multi-SPK, Custom Fields & Rules`) — layout 2×2 tajam tanpa overflow.
  - `/admin/integrations` (`Integrasi & API`) — kartu 3 kolom provider (`PostgreSQL`, `WhatsApp (GOWA)`, `Midtrans Core API`), panel keamanan webhook, dan widget diagnostik tampil bersih.
  - `/admin/lapangan` (`Tim Lapangan`) — metrik status, estimasi jarak, dan kartu tugas instalasi kontras tinggi.
- **Verifikasi penuh:**
  - `npm test` → **1.583/1.583 lulus (0 gagal)**, durasi `75.6s` (unit, PGlite SQL, RBAC, CSP, kontras `--v2-*`, dan penjaga UI).
  - Tidak ada perubahan kode sumber aplikasi pada ronde ini (hanya catatan progres).
- **Belum terbukti / batasan jujur:**
  - Halaman runtime Next.js (`app/`) belum diaudit ulang secara visual di browser pada sesi ini (terakhir `next:build` 78/78 halaman statis lulus di commit `749fb90`).
  - Interaksi tulis/mutasi nyata (unggah gambar, simpan form, ekspor PDF/SVG) belum diotomatisasi terhadap backend produksi (verifikasi produksi tetap GET-only).
  - Belum diuji di perangkat fisik atau browser non-Blink.

---

## Audit Visual Alat Produksi (8 Halaman) & Perbaikan Kontras `AdminImageToolPage` (2027-01-02)

Melanjutkan QA visual Chrome headless CDP (2× DPR, `1280×800`) untuk seluruh alat produksi: `/admin/tools`, `/admin/stiker`, `/admin/batch`, `/admin/gambar`, `/admin/qr`, `/admin/fisika`, `/admin/core-engine`, dan `/admin/konversi-data`.

- **Perbaikan kontras state kosong (`src/pages/admin/AdminImageToolPage.tsx`):**
  - Panel pratinjau sebelumnya selalu menampilkan pola checkerboard terang (`#d4d4d4` / `#f5f5f5`) bahkan saat belum ada gambar, sehingga teks `--v2-text-muted` (`Unggah gambar untuk mulai.`) nyaris tak terbaca.
  - Diperbaiki agar state kosong memakai bingkai gelap `border-dashed border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)]` selaras dengan Studio Console (`AdminDataConvertPage`), dan checkerboard transparansi hanya aktif ketika `pratinjau` sudah ada.
- **Penjaga regresi (`src/lib/gambar/ui-gambar.test.ts`):**
  - Menambah tes `checkerboard terang hanya tampil setelah ada pratinjau agar kontras state kosong terjaga`.
  - Uji mutasi atomik (`pratinjau` → `true` pada `style={...}`): gagal sesuai ekspektasi (`MUTATION_EXIT=1`), dipulihkan bersih.
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Guard subset (`gambar/ui-gambar`, `gambar/operasi`, `v2-tokens-complete`) → **24/24 lulus**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js`; diff metadata-only `api/index.js` dikembalikan).
  - Screenshot Chrome headless CDP (2× DPR, `1280×800`, `sw === cw`, `ERRORS=[]`): `/admin/tools`, `/admin/stiker`, `/admin/batch`, `/admin/gambar`, `/admin/qr`, `/admin/fisika`, `/admin/core-engine`, `/admin/konversi-data`.
- **Belum terbukti / batasan jujur:**
  - Interaksi unggah gambar nyata di `/admin/gambar` (untuk menguji visual checkerboard saat `pratinjau` aktif) dan ekspor PDF/SVG belum diotomatisasi dalam harness CDP ini.
  - Halaman runtime Next.js (`app/`) dan sisa rute admin (`/admin/pengaturan/control-center`, `/admin/rules-spk`, `/admin/integrations`, `/admin/lapangan`) belum diaudit visual pada sesi ini.
  - Tidak ada uji tulis ke DB/API produksi (GET-only) dan belum diuji di perangkat fisik atau browser non-Blink.

---

## Audit Visual Admin Batch 4 (6 Halaman) & Label Bahasa Indonesia `AdminOpsExtPage` (2027-01-02)

Melanjutkan QA visual Chrome headless CDP (2× DPR, `1280×800`) untuk `/admin/kalender`, `/admin/ulasan`, `/admin/notifikasi`, `/admin/pesan`, `/admin/absen`, dan `/admin/aset-training`.

- **Perbaikan label enum (`src/pages/admin/AdminOpsExtPage.tsx`):**
  - Menambah `ACCOUNT_TYPE_LABEL` (`cash` → `Kas tunai`, `petty_cash` → `Kas kecil`, `bank` → `Rekening bank`, `gateway` → `Saldo gateway bayar`) sehingga daftar `Saldo Akun Kas & Riwayat Tutup Kas` tidak menampilkan enum mentah `(cash)`.
- **Temuan audit (dicatat jujur, belum diubah di ronde ini):**
  - `/admin/kalender` menampilkan data kalender statis tahun `2026` (`28 momen 2026`, `Januari 2026`) saat jam sistem `2027-01-02`.
  - `/admin/ulasan` merender rata-rata pecahan `4.8 / 5.0` dengan benar, namun ikon bintang baris `4.5` masih menampilkan 4 bintang penuh.
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Guard subset (`v2-tokens-complete`, `admin-v2-tokens`, `admin-nav-and-nullsafe`) → **8/8 lulus**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js`; diff metadata-only `api/index.js` dikembalikan).
  - Screenshot Chrome headless CDP (2× DPR, `1280×800`, `sw === cw`, `ERRORS=[]`): `/admin/kalender`, `/admin/ulasan`, `/admin/notifikasi`, `/admin/pesan`, `/admin/absen`, `/admin/aset-training`.
  - `GET https://in-torma.vercel.app/api/health` → `ok: true`, `db: "postgres"`, `build.commit: "b46f262c"` (sebelum deploy `da87d05` selesai).
- **Belum terbukti / batasan jujur:**
  - Halaman alat produksi (`/admin/stiker`, `/admin/batch`, `/admin/gambar`, `/admin/qr`, `/admin/fisika`, `/admin/tools`, `/admin/core-engine`, `/admin/konversi-data`) dan halaman runtime Next.js (`app/`) belum diaudit visual di sesi ini.
  - Tidak ada mutasi/uji tulis ke DB/API produksi (GET-only) dan belum diuji di perangkat fisik atau browser non-Blink.

---

## Audit Visual Admin Batch 3 (6 Halaman) & Perbaikan Kontras Gelap-di-Gelap (2027-01-02)

Melanjutkan QA visual Chrome headless CDP (2× DPR, `1280×800`) untuk `/admin/penagihan`, `/admin/pengaturan`, `/admin/insiden`, `/admin/sistem`, `/admin/vendor`, dan `/admin/promo`.

- **Perbaikan kontras gelap-di-gelap (ditemukan dari visual + grep seluruh `src/` & `app/`):**
  - `src/pages/admin/AdminVendorsPage.tsx`: monogram `CS` memakai `bg-[var(--v2-bg-layer-03)]` dengan `text-[var(--v2-text-inverse)]` (gelap di atas gelap). Diubah ke `border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]`.
  - `src/components/ui/PrintMockup.tsx`: label `Area aman` memakai `bg-[var(--v2-bg-layer-02)]` dengan `text-[var(--v2-text-inverse)]`. Diubah ke `border border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]`.
- **Perbaikan format tanggal, typo & null-safety tampilan:**
  - `src/pages/admin/AdminReceivablesPage.tsx`: kolom jatuh tempo sebelumnya menampilkan string ISO mentah (`2027-01-02T...Z`), kini diformat via `tanggal(item.dueDate)` (`2 Jan 2027 (aman)`).
  - `src/pages/admin/AdminVendorsPage.tsx`: memperbaiki copy `tepat time` → `tepat waktu`, serta menjaga `supplier.lead_days` agar tidak merender `· lead  hari` saat kosong/0.
- **Penjaga regresi (`src/lib/v2-tokens-complete.test.ts`):**
  - Menambah tes `tidak ada teks --v2-text-inverse pada permukaan gelap --v2-bg-base/deep/layer/subtle` untuk seluruh `src/**/*.tsx` dan `app/**/*.tsx`.
  - Uji mutasi atomik (`AdminVendorsPage.tsx` `text-[var(--v2-text-base)]` → `text-[var(--v2-text-inverse)]`): gagal sesuai ekspektasi (`MUTATION_EXIT=1`), dipulihkan bersih.
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Guard subset (`v2-tokens-complete`, `admin-v2-tokens`, `admin-nav-and-nullsafe`, `capacity`) → **14/14 lulus**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js`; diff metadata-only `api/index.js` dikembalikan).
  - Screenshot Chrome headless CDP (2× DPR, `1280×800`, `sw === cw`, `ERRORS=[]`): `/admin/penagihan`, `/admin/pengaturan`, `/admin/insiden`, `/admin/sistem`, `/admin/vendor`, `/admin/promo`.
- **Belum terbukti / batasan jujur:**
  - Halaman Next.js runtime (`app/`), `/admin/kalender`, `/admin/ulasan`, `/admin/notifikasi`, `/admin/pesan`, dan halaman alat produksi (`/admin/stiker`, `/admin/batch`, `/admin/gambar`, `/admin/qr`, `/admin/fisika`) belum diaudit visual dengan kontrak mock lengkap di sesi ini.
  - Tidak ada mutasi/uji tulis terhadap DB atau API produksi (verifikasi produksi GET-only).
  - Belum diuji di perangkat fisik atau browser non-Blink.

---

## Audit Visual Admin (7 Halaman) & Perbaikan `BankLogo` + KPI `AdminCustomersPage` (2027-01-02)

Melanjutkan QA visual halaman operasional admin (Chrome headless CDP 2× DPR, `1280×800`) dan perbaikan yang ditemukan langsung dari render nyata.

- **Perbaikan null-safety `BankLogo` (`src/components/ui/BankLogo.tsx`):**
  - Mencegah crash `TypeError: Cannot read properties of undefined (reading 'toLowerCase')` di `/admin/pembayaran` saat `settings.bankName` bernilai `undefined`/`null` (mengubah tipe prop ke `bank?: string | null` dan memakai `String(bank ?? '').toLowerCase()`).
  - Menambah tes penjaga `BankLogo aman terhadap prop bank undefined/null` di `src/lib/admin-nav-and-nullsafe.test.ts`.
  - Uji mutasi atomik (`String(bank ?? '').toLowerCase()` → `(bank ?? '').toLowerCase()`): gagal sesuai ekspektasi (`MUTATION_EXIT=1`), dipulihkan bersih.
- **Penyelarasan tipografi KPI (`src/pages/admin/AdminCustomersPage.tsx`):**
  - Kartu ke-4 (`Tagihan Tertunda`) sebelumnya memakai `p-3.5 sm:p-4`, `text-xs` biasa, dan `font-mono` sehingga tidak seragam dengan tiga kartu pertama (`p-4`, `font-mono text-[10px] uppercase tracking-[0.12em]`, dan `font-display`). Disatukan agar seluruh strip KPI konsisten dengan Studio Console.
- **QA visual (Chrome headless CDP 2× DPR, `1280×800`):**
  - Lulus bersih (`scrollWidth === clientWidth`, `ERRORS=[]`) pada mock kontrak API sebenarnya: `/admin/pelanggan`, `/admin/inventaris`, `/admin/pembayaran`, `/admin/layanan`, `/admin/analitik`, `/admin/hr`, `/admin/pengadaan`.
  - Catatan: `/admin/penagihan` dan `/admin/pengaturan` sempat gagal pada harness mock karena fallback mock tidak menyediakan objek `totals` dan `database.driver`; belum diaudit penuh dengan kontrak API lengkapnya.
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Guard subset (`admin-nav-and-nullsafe`, `v2-tokens-complete`, `admin-v2-tokens`, `customer-intel-ui`, `customer-followup-ui`) → **14/14 lulus**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js`; diff metadata-only `api/index.js` dikembalikan via `git checkout -- api/index.js`).
  - `GET https://in-torma.vercel.app/api/health` → `ok: true`, `db: "postgres"` (`2ms`), `midtrans: true (production)`, `wa: true (gowa)`, `drive: true`, `build.commit: "d3442533"`.
- **Belum terbukti / batasan jujur:**
  - Audit visual `/admin/penagihan`, `/admin/pengaturan`, serta halaman `app/` (Next.js runtime) belum selesai dengan mock kontrak API lengkapnya.
  - Tidak ada mutasi/uji tulis terhadap DB atau API produksi (verifikasi produksi GET-only).
  - Belum diuji di perangkat fisik atau browser non-Blink.

---

## Audit Halaman Inti (`/katalog`, `/kalkulator`, `/order`) & Perbaikan `summarizeRatings` (2027-01-02)

Menindaklanjuti audit visual halaman inti pelanggan (status produksi `GET https://in-torma.vercel.app/api/health`: `build.commit:"b4a1f05f"`, `uptimeSec:6`) dan pemindaian pembulatan helper `src/lib/`.

- **Perbaikan bug pembulatan rata-rata (`src/lib/review-score.ts`):**
  - Bug serupa dengan `review-insights.ts`: `summarizeRatings` menjumlahkan `Math.round(Number(raw))` alih-alih nilai pecahan asli ter-clamp, sehingga `[5, 4.5]` menghasilkan `5.0` bukan `4.75`.
  - Diperbaiki agar nilai non-finite (`NaN`/`Infinity`) dilewati dan `sum += clamped` memakai nilai pecahan asli (distribusi `dist[n]` tetap per bucket 1–5).
- **Tes regresi (`src/lib/review-score.test.ts`):**
  - Menambah tes `summarizeRatings mempertahankan nilai pecahan dan mengabaikan NaN` (`[5, 4.5, NaN]` → `count: 2`, `average: 4.75`).
  - Uji mutasi atomik (`sum += clamped` → `sum += n`): tes gagal (`MUTATION_EXIT=1`), lalu dipulihkan bersih.
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Guard subset (`review-score`, `upgrade-wave3-batch-cd`) → **8/8 lulus**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js`; diff metadata `api/index.js` dikembalikan).
  - Screenshot Chrome headless CDP (2× DPR) ditinjau langsung — **`ERRORS=[]`**, `scrollWidth === clientWidth`: `/katalog` (`1280×800`), `/kalkulator` (`1280×800`), `/order` (`1280×800` & `390×844`).
- **Belum terbukti / batasan jujur:**
  - Alur kirim pesanan nyata di `/order` tidak diuji terhadap API/DB produksi (verifikasi produksi GET-only).
  - Belum diuji di perangkat fisik atau browser non-Blink.

---

## QA Visual Ronde 3 (`/ulasan`, `/faq`, `/download`) & Perbaikan Rata-Rata Rating Pecahan (2027-01-02)

Audit visual halaman pelanggan ronde 3 menemukan dua perbaikan nyata (status produksi `GET https://in-torma.vercel.app/api/health`: `ok:true`, `db:"postgres"`, `latencyMs:2`, `build.commit:"962da9c9"`).

- **Bug matematika rata-rata rating (`src/lib/review-insights.ts`):**
  - Sebelumnya `sum += r` menjumlahkan nilai bulat (`Math.round(raw)`) sehingga kombinasi `[5, 4.5]` menghasilkan rata-rata palsu `5.0` alih-alih `4.8`.
  - Diperbaiki agar `NaN`/non-finite dilewati lebih dulu dan `sum += clamped` memakai nilai pecahan asli (sementara `counts[bucket]` tetap memetakan ke kolom 1–5 bintang).
- **Kerapian header `/download` (`src/pages/customer/DownloadPage.tsx`):**
  - Menghapus lockup logo `in.torma / PWA` ganda di atas breadcrumb sehingga sejajar dengan `/ulasan` dan `/faq` (logo penuh sudah tampil di header utama).
- **Tes regresi (`src/lib/upgrade-wave3-batch-cd.test.ts`):**
  - Menambah tes `computeReviewInsights mempertahankan rating pecahan dan mengabaikan NaN` (`[5, 4.5, NaN]` → `total: 2`, `average: 4.8`, `satisfactionPercent: 100`).
  - Uji mutasi atomik (`sum += clamped` → `sum += bucket`): tes gagal (`MUTATION_EXIT=1`), lalu dipulihkan.
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Guard subset (3 berkas: `upgrade-wave3-batch-cd`, `studio-console-ronde3`, `ui-ux-hardening`) → **29/29 lulus**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js`; diff metadata `api/index.js` dikembalikan).
  - Screenshot Chrome headless CDP (2× DPR) ditinjau langsung — **`ERRORS=[]`**, `scrollWidth === clientWidth`: `/ulasan` (`1280×800` menampilkan `4.8` & `390×844`), `/faq` (`1280×800`), dan `/download` (`1280×800`).
- **Belum terbukti / batasan jujur:**
  - Belum diuji terhadap data produksi pasca-push `7d6f7f8`, perangkat fisik, atau browser non-Blink.

---

## Perbaikan Crash Null-Safety `spk-intelligence` & `spk-engine` + Verifikasi `/admin/studio` (2027-01-02)

Ditemukan saat memotret `/admin/studio`, sidebar diciutkan, dan `/admin` mobile (`390×844`) pada harness mock lokal: pesanan tanpa `workflow.designer`/`folder_url`/`preflight_note`/`design_note` menyebabkan `TypeError: Cannot read properties of undefined (reading 'trim')` yang menjatuhkan seluruh `/admin/studio` ke `ErrorBoundary`.

- **Perbaikan null-safety:**
  - `src/lib/spk-intelligence.ts`: menambahkan helper `trimStr(value: unknown)` dan mengganti seluruh 13 pemanggilan langsung `wf.<field>.trim()` / `order.workflow.designer.trim()`.
  - `src/lib/spk-engine.ts`: menjaga `wf.designer.trim()` dan `order.workflow.preflight_note.trim()` dengan `String(... ?? '').trim()`.
- **Penjaga regresi (`src/lib/admin-nav-and-nullsafe.test.ts`):**
  - Diperluas untuk mencakup `src/lib/spk-intelligence.ts` dan `src/lib/spk-engine.ts`, serta melarang `(order.workflow|wf).(designer|folder_url|preflight_note|design_note).trim(` langsung.
  - Uji mutasi atomik pada `src/lib/spk-intelligence.ts`: tes gagal (`MUTATION_EXIT=1`), lalu dipulihkan bersih.
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Guard subset (4 berkas: `spk-intelligence`, `spk-engine`, `admin-nav-and-nullsafe`, `v2-tokens-complete`) → **22/22 lulus**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js`).
  - Screenshot Chrome headless CDP (2× DPR) ditinjau langsung — **`ERRORS=[]`**, `scrollWidth === clientWidth`:
    - `/admin/studio` (`1280×800`, order #3 tanpa `workflow.designer`/`folder_url`/`preflight_note`/`design_note`) → termuat bersih.
    - `/admin` (`1280×800`, `sidebarCollapsed=true`) → tombol `Cari Ctrl K` kembali tampil rapi di header.
    - `/admin` (`390×844`, mobile) → layout & navigasi bawah rapi tanpa overflow.
- **Belum terbukti / batasan jujur:**
  - Belum diuji terhadap data produksi nyata, perangkat fisik, atau browser non-Blink.

---

## Perbaikan Badge Kosong `InboxButtons` & Hapus Duplikat `Cari Ctrl K` di Header Admin (2027-01-02)

Menindaklanjuti dua temuan nyata dari screenshot header `/admin` di `1280px`.

- **Bug badge kosong (`src/components/layout/InboxButtons.tsx`):**
  - Sebelumnya `if (count <= 0) return null;` meloloskan `undefined`/`NaN` (`undefined <= 0 === false`), sehingga respons parsial tanpa `total` memunculkan kotak merah kosong pada ikon lonceng.
  - Diubah ke `if (!Number.isFinite(count) || count <= 0) return null;` dan nilai hasil API dinormalisasi dengan `Number.isFinite(...)`.
- **Header admin lebih lega (`src/components/layout/AdminShell.tsx`):**
  - Tombol `Cari Ctrl K` di header atas disembunyikan pada `lg+` saat sidebar terbuka (karena sidebar sudah memiliki `Cari... Ctrl K`); tombol tetap muncul di mobile/tablet dan saat sidebar diciutkan.
  - Menghapus `-mr-1` pada `<InboxButtons>` agar spasi ikon notifikasi ke tombol aksi seimbang.
- **Penjaga regresi (`src/lib/inbox-routes.test.ts`):**
  - Mengunci guard `Number.isFinite(count)` pada `InboxButtons.tsx` dan kondisi `sidebarCollapsed ? 'sm:inline-flex' : 'sm:inline-flex lg:hidden'` pada `AdminShell.tsx`.
  - Uji mutasi atomik pada `InboxButtons.tsx`: tes gagal (`MUTATION_EXIT=1`), lalu dipulihkan bersih.
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Guard subset (6 berkas: `inbox-routes`, `admin-nav-and-nullsafe`, `nav-redesign`, `admin-sidebar-badge`, `admin-sidebar-overlap`, `v2-tokens-complete`) → **16/16 lulus**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js`; diff metadata `api/index.js` dikembalikan).
  - Screenshot Chrome headless `1280×800` pada `/admin` dan `/admin/pemilik` ditinjau langsung → kotak merah kosong hilang, tombol `Cari Ctrl K` tidak lagi ganda, spasi header rapi, `scrollWidth === clientWidth`.
- **Belum terbukti / batasan jujur:**
  - Status sidebar diciutkan (`sidebarCollapsed = true`) dan tampilan mobile `< lg` untuk header baru belum di-screenshot pada putaran ini.
  - Belum diuji terhadap data produksi, perangkat fisik, atau browser non-Blink.

---

## Perbaikan Crash Null-Safety `workflow.designer` & Label Sidebar Terpotong (2027-01-02)

Menindaklanjuti dua temuan nyata dari audit visual & produksi (health check produksi `https://in-torma.vercel.app/api/health`: `ok:true`, `db:"postgres"`, `latencyMs:2`, `build.commit:"c6ab1c39"`).

- **Perbaikan crash (`src/pages/admin/AdminOrdersPage.tsx`, `src/pages/admin/AdminStudioPage.tsx`):**
  - Menjaga seluruh pemanggilan `order.workflow.designer.trim()` (2 lokasi di `AdminOrdersPage`, 4 lokasi di `AdminStudioPage`) dan `order.workflow.folder_url.trim()` (1 lokasi di `AdminStudioPage`) dengan `(order.workflow?.designer ?? '').trim()` / `(order.workflow?.folder_url ?? '').trim()` agar pesanan lama atau data parsial tanpa string `designer`/`folder_url` tidak menjatuhkan seluruh halaman ke ErrorBoundary.
- **Label sidebar ringkas (`src/components/layout/admin-nav.ts`):**
  - Memendekkan 4 label yang sebelumnya terpotong elipsis di sidebar 208px: `Lab Warna & Kalkulasi` → `Lab Warna`, `Batch Jersey & Roster` → `Batch Jersey`, `Laporan & Analitik` → `Analitik`, `Kas, Aset & Training` → `Kas & Aset`.
- **Penjaga regresi (`src/lib/admin-nav-and-nullsafe.test.ts`):**
  - Melarang `.workflow.designer.trim(` / `.workflow.folder_url.trim(` tanpa penjaga nullish di kedua halaman, dan membatasi seluruh label `ADMIN_NAV` maksimal 19 karakter.
  - Uji mutasi atomik pada `AdminOrdersPage.tsx`: tes gagal (`MUTATION_EXIT=1`), lalu dipulihkan.
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Guard subset (6 berkas: `admin-nav-and-nullsafe`, `nav-redesign`, `admin-sidebar-badge`, `admin-sidebar-overlap`, `admin-headings`, `v2-tokens-complete`) → **12/12 lulus**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js`; diff metadata `api/index.js` dikembalikan).
  - Screenshot Chrome headless `1280×800` pada `/admin/pemilik` dan `/admin` (dengan order #3 tanpa `workflow.designer`) ditinjau langsung → **keduanya termuat bersih**, `scrollWidth === clientWidth`, dan **0 label sidebar terpotong**.
- **Belum terbukti / temuan lanjutan:**
  - Pada header `/admin` di lebar `1280px` yang memuat `+ Order Manual`, `Tabel`, dan `Papan`, tombol ikon notifikasi/pesan di pojok kanan atas tampak rapat (bisa dirapikan pada putaran berikutnya).
  - Belum diuji terhadap data produksi nyata (`AdminStudioPage` belum di-screenshot pada putaran ini), perangkat fisik, atau browser non-Blink.

---

## Penutupan Migrasi Token `--v2-*` Next.js `app/` + Verifikasi Penuh 1.575/1.575 (2027-01-02)

Menuntaskan 6 berkas terakhir di direktori Next.js `app/` (**32 penggantian**) sehingga seluruh codebase `.tsx` (`src/` dan `app/`) memakai token kanonik **Studio Console (`obsidian-geist-nyx` v2)**, hanya menyisakan pengecualian cetak A4 dan gradien CSS eksplisit.

- **Migrasi `app/` (32 penggantian pada 6 berkas):**
  - `app/_components/NextShell.tsx` (17)
  - `app/_components/NextAdminShell.tsx` (8)
  - `app/lacak/[kode]/page.tsx` (3)
  - `app/layout.tsx` (2)
  - `app/kalkulator/page.tsx` (1)
  - `app/order/page.tsx` (1)
- **Pengecualian eksplisit yang tersisa di seluruh repo:**
  - `src/pages/customer/NotaPage.tsx` & `app/nota/[kode]/page.tsx` (gaya cetak A4 kertas putih).
  - `src/components/ui/magic/animated-gradient-text.tsx` (gradien CSS eksplisit).
- **Penjaga regresi diperluas (`src/lib/v2-tokens-complete.test.ts`):**
  - Mengunci `0` alias CSS v1 dan `0` pasangan kontras rendah `--v2-bg-accent` + `--v2-text-inverse` di seluruh `src/**/*.tsx` **dan** `app/**/*.tsx`.
  - Uji mutasi atomik pada `app/_components/NextShell.tsx`: tes gagal (`MUTATION_EXIT=1`), lalu dipulihkan dan lulus 2/2.
- **Verifikasi penuh (semua hijau):**
  - `npm run lint` → exit `0`.
  - `npm test` (penuh) → **1.575/1.575 lulus, 0 gagal**.
  - `npm run build` (Vite SPA + `api/index.js`) → exit `0` (diff metadata `api/index.js` dikembalikan).
  - `npm run next:build` (Next.js 16.5.3 Turbopack) → exit `0` (**78/78** halaman statis).
- **Belum terbukti / batasan jujur:**
  - Screenshot runtime halaman Next.js (`app/`) belum diambil pada putaran ini.
  - Verifikasi terhadap server produksi (setelah auto-deploy Vercel), perangkat fisik, dan browser non-Blink belum dijalankan.

---

## Penutupan Migrasi Token `--v2-*` Seluruh `src/` (2027-01-02)

Menuntaskan seluruh sisa alias CSS v1 di luar direktori admin/layout agar 100% berkas `.tsx` di `src/` memakai token kanonik **Studio Console (`obsidian-geist-nyx` v2)** — total **1.198 penggantian pada 45 berkas**.

- **Cakupan migrasi:**
  - `src/components/admin/*.tsx` (4 berkas): `QuickCanvasComposer` (87), `DriveFileVerifier` (59), `MockupProdukComposer` (47), `PriceSimulator` (32).
  - `src/components/ui/*.tsx` (20 berkas): `PrintMockup` (82), `OrderProofPanel` (84), `WorkflowPanel` (78), `OrderStatusTree` (54), `OrderConversation` (56), `ArtworkChecklistModal` (42), `ProductionChecklist` (45), `PrintGuideModal` (28), `GeistCalendar` (36), `QcPanel` (22), `Input` (28), `FileUploadZone` (11), `DatePicker` (18), `ReviewForm` (9), `PickupPanel` (6), `CollapsibleSection` (4), `InboxList` (2), `Mockup3D` (2), `GeistGrid` (1), `ServiceIllustration` (1).
  - `src/pages/customer/*.tsx` (8 berkas): `VariantIndex` (19), `OrderPage` (10), `HomePage` (4), `TrackPage` (5), `CatalogPage` (3), `HomeVariants` (2), `CalculatorPage` (2), `PortalPage` (1).
  - `src/App.tsx` (18), `src/components/payment/MidtransCheckoutPanel.tsx` (6), `src/components/ui/magic/{magic-card,shimmer-button}.tsx` (5), dan `src/pages/admin/stiker/*.tsx` (9 berkas, 304).
- **Perbaikan kontras & warna nyata:**
  - Memperbaiki 2 pasangan kontras rendah (`--v2-bg-accent` + `--v2-text-inverse` → `--v2-bg-button-contrast`) di `MockupProdukComposer.tsx` & `QuickCanvasComposer.tsx`.
  - Mengembalikan `Mockup3D.tsx` `accentColor()` ke `resolveThemeColor('var(--v2-bg-button-contrast)', '#fafafa')` agar aksen 3D tetap netral, bukan biru.
- **Pengecualian eksplisit:**
  - `src/pages/customer/NotaPage.tsx`: gaya cetak A4 kertas putih.
  - `src/components/ui/magic/animated-gradient-text.tsx`: gradien CSS eksplisit (`--gradient-brand/cool/warm`).
- **Penjaga regresi:**
  - Tes baru `src/lib/v2-tokens-complete.test.ts` mengunci 0 alias CSS v1 di seluruh `src/**/*.tsx` (di luar 2 pengecualian di atas).
  - 3 tes penjaga lama diselaraskan: `mockup-console-ui.test.ts`, `order-conversation-attachments.test.ts`, `ui-ux-hardening.test.ts`.
  - Uji mutasi atomik pada `ReviewForm.tsx` (`var(--v2-border-base)` → `var(--border)`): tes gagal (`MUTATION_EXIT=1`), lalu dipulihkan bersih.
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Full `npm test` sebelum perbaikan 3 assertion → **1.570/1.573 lulus** (seluruh 3 gagal hanya karena assertion token v1 lama).
  - Setelah perbaikan + `v2-tokens-complete.test.ts`: 6 berkas penjaga terdampak → **47/47 lulus**, `MUTATION_EXIT=1`, `npm run lint` exit `0`, `npm run build` exit `0` (`api/index.js` dikembalikan karena hanya metadata timestamp).
- **Belum terbukti / batasan jujur:**
  - `npm test` penuh (1.574 tes) belum dijalankan ulang setelah perbaikan 3 assertion; yang dijalankan ulang adalah 6 berkas penjaga terkait.
  - Audit visual browser per komponen (mis. `OrderProofPanel`, `WorkflowPanel`, `AdminStickerToolPage`) tidak dijalankan pada putaran ini.
  - Direktori Next.js `app/` berada di luar cakupan `src/` guard ini.

---

## Upgrade Visual Kartu Bundling (`#paket` & `/paket`) (2027-01-02)

Menindaklanjuti permintaan pengguna ("buat lebih keren") pada seksi **Paket bundling hemat.** agar tidak terlihat datar dan kotak.

- **CSS Kedalaman & Pencahayaan (`src/index.css`, `app/globals.css`):**
  - Menambahkan lapisan tab ganda (`.bundle-stack-tab-back` + `.bundle-stack-tab`) dengan animasi hover lembut yang menghormati `prefers-reduced-motion`.
  - Menambahkan kilau specular radial kiri-atas (`::before`), bayangan rim dalam, dan tekstur micro-grid cetak tipis bermask di sudut kanan-atas (`::after`) — tetap mempertahankan `background: #hex` kanonik agar `bundle-contrast.test.ts` utuh.
  - Mengangkat kartu unggulan (`.bundle-stack-featured` `translateY(-0.5rem)` pada `md+`) serta menambahkan kelas `.bundle-popular-pill`, `.bundle-savings-pill`, `.bundle-check`, dan `.bundle-cta` putih tajam (`#fafafa` → `#ffffff` dengan teks `#111111`).
- **Markup (`src/components/ui/BundleShowcase.tsx`, `app/paket/page.tsx`):**
  - Memasang tumpukan tab ganda, pill **`POPULER`** solid berikon `Sparkles`, blok harga lebih tegas (`2rem` tabular monospace + pill potongan `-Rp...`), chip centang transparan per item, dan baris metadata `N layanan termasuk · Harga tetap` agar kartu 2 item dan 3 item terasa seimbang.
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Guard subset (`bundle-contrast`, `obsidian-geist-v2`, `home-redesign`, `touch-target-44`, `hig-touch-target`, `a11y-focus`) → **38/38 lulus** (termasuk verifikasi matematis kontras AA keempat tema di `src/index.css` & `app/globals.css`).
  - `npm run build` → exit `0` (`dist/` + `api/index.js`; diff metadata `api/index.js` dikembalikan).
  - Screenshot Chrome headless CDP pada `#paket` (`1280×760` desktop & `390×844` mobile, 2× DPR) ditinjau langsung → `scrollWidth === clientWidth` di kedua ukuran.
- **Belum terbukti / batasan jujur:**
  - `next:build` dan screenshot runtime `/paket` Next.js belum dijalankan (paritas CSS & TSX dijaga oleh `bundle-contrast.test.ts` dan `tsc --noEmit`).
  - Efek hover/transisi tidak diuji di perangkat sentuh fisik atau browser non-Blink.

---

## Sesi 25 Gelombang: Migrasi Penuh Token `--v2-*` Admin & Layout (2027-01-02)

Menghapus seluruh alias CSS v1 (`--bg`, `--bg-subtle`, `--surface*`, `--border*`, `--text-primary/secondary/muted`, `--accent*`, `--on-accent`, `--success/warning/danger/info*`, `--gradient-*`, `--shadow-*`) dari **seluruh** `src/pages/admin/*.tsx` dan `src/components/layout/*.tsx` menjadi token kanonik **Studio Console (`obsidian-geist-nyx` v2)** — total **2.301 penggantian pada 34 berkas** + **26 perbaikan kontras AAA**.

- **Batch 1 (Gelombang 1–5, 136 penggantian):**
  - G1: `AdminShell.tsx` (42), `CommandPalette.tsx` (10), `Header.tsx` (3)
  - G2: `AdminDataConvertPage.tsx` (9), `AdminInboxPage.tsx` (1), `AdminNotificationsPage.tsx` (1)
  - G3: `AdminIncidentsPage.tsx` (18)
  - G4: `AdminQrBarcodePage.tsx` (30)
  - G5: `AdminBatchGeneratorPage.tsx` (22)
- **Batch 2 (Gelombang 6–10, 131 penggantian):**
  - G6: `AdminStickerToolPage.tsx` (26)
  - G7: `AdminReceivablesPage.tsx` (30)
  - G8: `AdminReviewsPage.tsx` (23)
  - G9: `AdminPaymentsPage.tsx` (27)
  - G10: `AdminPhysicsPage.tsx` (25)
- **Batch 3 (Gelombang 11–15, 194 penggantian):**
  - G11: `AdminAnalyticsPage.tsx` (32)
  - G12: `AdminDesignToolsPage.tsx` (34)
  - G13: `AdminPromosPage.tsx` (40)
  - G14: `AdminVendorsPage.tsx` (34)
  - G15: `AdminFieldPage.tsx` (54)
- **Batch 4 (Gelombang 16–20, 283 penggantian):**
  - G16: `AdminSystemPage.tsx` (42)
  - G17: `AdminInventoryPage.tsx` (62)
  - G18: `AdminImageToolPage.tsx` (48)
  - G19: `AdminV4MetaPage.tsx` (72)
  - G20: `AdminSettingsPage.tsx` (59)
- **Batch 5 (Gelombang 21–25, 1.557 penggantian):**
  - G21: `AdminAbsenPage.tsx` (93), `AdminCoreEnginePage.tsx` (84)
  - G22: `AdminOpsExtPage.tsx` (107), `AdminServicesPage.tsx` (111)
  - G23: `AdminOrdersPage.tsx` (119), `AdminStudioPage.tsx` (156)
  - G24: `AdminHrPage.tsx` (192), `AdminProcurementPage.tsx` (199)
  - G25: `AdminControlCenterPage.tsx` (271), `AdminCustomersPage.tsx` (225)
- **Perbaikan kontras (ditemukan saat audit suite tes):**
  - 26 baris yang memasangkan `bg-[var(--v2-bg-accent)]` (`#3b5cf6`) dengan `text-[var(--v2-text-inverse)]` (`#161616`, ~3.8:1) diperbaiki ke `bg-[var(--v2-bg-button-contrast)]` (`#dbdbdb`, **12.7:1 AAA**): `AdminAbsenPage` (2), `AdminControlCenterPage` (5), `AdminCoreEnginePage` (1), `AdminHrPage` (9), `AdminOpsExtPage` (5), `AdminV4MetaPage` (4).
  - Seluruh sisa pemakaian `bg-[var(--v2-bg-accent)]` hanyalah progress bar, titik indikator aktif, atau badge berteks putih (`Header.tsx`, 4.98:1 AA).
- **Penjaga regresi:**
  - Tes baru `src/lib/admin-v2-tokens.test.ts` mengunci 0 alias CSS v1 dan 0 pasangan kontras rendah `--v2-bg-accent` + `--v2-text-inverse` di seluruh `src/pages/admin/*.tsx` & `src/components/layout/*.tsx`.
  - 10 penjaga lama diselaraskan ke token `--v2-*` kanonik: `ui-nav-scrollbar`, `nav-redesign`, `customer-followup-ui`, `customer-intel-ui`, `hr-adjustment-ui`, `hr-leave-ui`, `hr-payroll-ui`, `hr-salary-ui`, `hr-schedule-ui`, `sticker/ui-qr-barcode`.
  - Uji mutasi atomik pada `AdminIncidentsPage.tsx` (`var(--v2-border-base)` → `var(--border)`): tes gagal (`MUTATION_EXIT=1`), lalu dipulihkan.
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Full `npm test` sebelum perbaikan 10 assertion lama → **1.562/1.572 lulus** (seluruh 10 gagal adalah assertion nama token v1 lama).
  - Setelah pembaruan 10 penjaga + `admin-v2-tokens.test.ts` + perbaikan 26 kontras: seluruh 14 berkas penjaga terkait lulus 100%, `MUTATION_EXIT=1`, `npm run lint` exit `0`, `npm run build` exit `0` (`api/index.js` dikembalikan karena hanya metadata timestamp).
  - Screenshot Chrome headless `1280×800` `/workspace` & `/admin/pemilik` ditinjau langsung (`scrollWidth === clientWidth`).
- **Belum terbukti / batasan jujur:**
  - `npm test` penuh (1.572+ tes) belum dijalankan ulang sekali lagi setelah perbaikan 10 assertion (yang dijalankan ulang adalah seluruh 14 berkas penjaga yang terdampak).
  - Migrasi alias v1 pada `src/components/ui/*.tsx` dan halaman pelanggan lama (`OrderPage`, `CalculatorPage`, `TrackPage`) berada di luar cakupan 25 gelombang admin/layout ini.
  - `/admin` (`AdminOrdersPage`) masih gagal di harness mock lokal karena bentuk mock `order` belum lengkap.
  - Belum diuji di server produksi, browser non-Blink, atau perangkat fisik.

---

## Polish `/workspace` & Ruang Pemilik (`/admin/pemilik`) (2027-01-02)

Lanjutan audit visual alur masuk admin setelah perombakan `/admin/login` (`a0d4ec6`).

- **Pilih Workspace (`src/pages/WorkspaceSelectorPage.tsx`):**
  - Diubah dari grid 2 kolom tinggi (memotong baris ke-3 di `1280×800`) menjadi grid 3 kolom (`lg:grid-cols-3`) sehingga seluruh 6 workspace terlihat penuh di atas lipatan layar.
  - Menyelaraskan ikon divisi dengan `/admin/login` dan sidebar (`Crown`, `ShieldCheck`, `PenTool`, `Printer`, `Boxes`, `Truck`), menambah label rute asli (`ws.href`), header sticky `h-14` + footer satu baris konsisten dengan halaman login.
- **Ruang Pemilik (`src/pages/admin/AdminOwnerPage.tsx`):**
  - Item **Fokus hari ini** kini memakai ikon semantik berbeda per jenis risiko (`PenTool` revisi desain, `AlertTriangle` QC rework, `Clock3` lewat deadline, `Boxes` stok menipis, `ClipboardList` verifikasi desain) menggantikan ikon segitiga yang sama di setiap baris.
  - Keadaan kosong **Agenda nasional** dipusatkan dengan ikon kalender dan penjelasan singkat.
- **Penjaga regresi (`src/lib/admin-login-badges.test.ts`):**
  - Menambah tes yang mengunci grid `lg:grid-cols-3` dan keselarasan 6 ikon divisi di `WorkspaceSelectorPage.tsx`.
  - Uji mutasi atomik (`lg:grid-cols-3` → `lg:grid-cols-2`): tes gagal (`MUTATION_EXIT=1`), lalu dipulihkan bersih.
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Guard subset (7 berkas: `admin-login-badges`, `workspace-login-guard`, `obsidian-geist-v2`, `a11y-focus`, `touch-target-44`, `hig-touch-target`, `studio-console-ronde3`) → **42/42 lulus**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js`; diff metadata `api/index.js` dikembalikan).
  - QA screenshot Chrome headless (CDP, data mock lokal) `1280×800` pada `/workspace` dan `/admin/pemilik` → `scrollWidth === clientWidth`, tanpa error konsol pada kedua halaman tersebut, dan screenshot ditinjau langsung.
- **Belum terbukti / temuan lanjutan:**
  - `/admin` (`AdminOrdersPage`) gagal dimuat pada mock lokal (`TypeError: Cannot read properties of undefined (reading 'trim')`) karena bentuk mock `order` belum lengkap; perlu verifikasi ulang dengan skema order penuh dari server dev nyata.
  - Di sidebar `AdminShell`, dua label terpotong (`Lab Warna & K...`, `Batch Jersey & ...`) pada lebar 208px — belum diubah agar tidak menyentuh penjaga navigasi.
  - Belum diuji terhadap data produksi, browser non-Blink, atau perangkat fisik.

---

## Redesign Halaman Login Admin (`/admin/login`) — Hapus Visual Wireframe/Slop (2027-01-02)

Menindaklanjuti umpan balik pengguna bahwa panel kiri `/admin/login` terasa "slop" dan kosong.

- **Perubahan (`src/pages/admin/AdminLoginPage.tsx`, `app/admin/login/page.tsx`):**
  - Menghapus elemen dekoratif/cliché wireframe: `CropMarks()` di sudut, titik palsu `CMYK · WIB`, label `OPS-CONSOLE` / `AUTENTIKASI / HMAC`, headline besar dua warna putih/abu-abu, dan daftar `STASIUN DIVISI` ganda yang mengulang pilihan role di kolom kanan.
  - Mengganti layout layar penuh timpang dengan komposisi terpusat (`max-w-[960px]`) di atas kanvas `#080808`, header tunggal ringkas (`BrandLogo` + pil status server + tombol kembali ke toko), dan footer satu baris.
  - Kolom kiri (desktop) kini menampilkan pratinjau dinamis divisi yang dipilih (ikon, deskripsi, serta rute tujuan nyata dari `getWorkspaceHome(selectedRole)`) dan kartu **Status layanan** 2×2 tenang dengan indikator titik semantik dari `/api/health` (tanpa tumpukan pil hijau atau label mentah `/api/health`).
  - Kolom kanan berupa kartu login `#111111` terfokus (`420px`) dengan grid kartu divisi 2×3 berikon (`aria-pressed`, border/check Royal Blue `#3b5cf6`), kolom sandi muncul setelah divisi dipilih, dan tombol utama kontras `#dbdbdb`.
  - Memperbaiki bentrok `relative absolute` pada tombol tampil/sembunyikan sandi.
- **Tes penjaga (`src/lib/admin-login-badges.test.ts`):**
  - Menambah tes yang melarang kembalinya `CropMarks`, `OPS-CONSOLE`, `CMYK · WIB`, dan `STASIUN DIVISI`, serta mengunci penggunaan `getWorkspaceHome(selectedRole)`.
  - Uji mutasi atomik pada `AdminLoginPage.tsx`: tes gagal (`MUTATION_EXIT=1`) saat `CropMarks` disuntikkan, lalu dipulihkan bersih.
- **Verifikasi:**
  - `npm run lint` → exit `0`.
  - Subset tes penjaga (`admin-login-badges`, `workspace-login-guard`, `obsidian-geist-v2`, `a11y-focus`, `touch-target-44`, `hig-touch-target`) → **38/38 lulus**.
  - `npm run build` → exit `0` (`dist/` + `api/index.js`; diff metadata `api/index.js` dikembalikan).
  - QA screenshot Chrome headless (CDP, mock `/api/health`): `1280×800` (belum dipilih & `Owner / Pemilik` aktif) dan `390×844` → `scrollWidth === clientWidth`, `0` error konsol. Screenshot ditinjau langsung.
- **Belum terbukti / batasan jujur:**
  - `next:build` dan screenshot server Next.js belum dijalankan pada putaran ini; paritas kode `app/admin/login/page.tsx` diperiksa lewat `tsc --noEmit`.
  - Alur submit login nyata terhadap server produksi / `admin_sessions` tidak diuji (screenshot memakai mock health lokal).
  - Belum diuji di browser non-Blink (Safari/Firefox) atau perangkat fisik.

---

## Polish "Studio Console" Ronde 3: Ulasan, Unduh Aplikasi, FAQ, ACC & Tracking Token (2027-01-02)

Lanjutan dari ronde 2 (`27c2a68`) untuk menyamakan sisa halaman pelanggan dan tombol legacy ke bahasa visual Studio Console (`obsidian-geist-nyx` v2).

- **Ulasan (`ReviewsPage.tsx`):**
  - Menghapus seluruh kelas tombol legacy (`btn btn-primary/outline/sm`) dan token CSS v1 (`--bg`, `--bg-subtle`, `--border`, `--border-strong`, `--surface-hover`, `--text-primary`, `--text-secondary`, `--text-muted`).
  - Memakai permukaan berlapis v2 (`--v2-bg-base`, `--v2-bg-layer-01`), border hairline `0.5px`, radius simetris `6px`/`4px`, tombol `oc-btn`, filter rating tersegmen v2, dan paginasi `oc-btn`/chip monospace `tabular-nums`.
  - Seluruh invariant `ui-ux-hardening` (`isiBintang`, pecahan setengah bintang, bar distribusi `bg-[var(--star)]`, `role="img"`, `aria-label`) dipertahankan utuh.
- **Unduh Aplikasi / PWA (`DownloadPage.tsx`):**
  - Menghapus `btn btn-*` dan token CSS v1; merapikan hero, kartu pratinjau perangkat, tab platform `role="tablist"`, daftar langkah `role="tabpanel"`, dan isi modal QR ke token v2 (`oc-btn`, hairline, `--v2-text-inverse`).
  - `bg-white` tetap hanya di pelat QR sesuai allowlist `obsidian-geist-v2.test.ts`; impor `GeistSection` tak terpakai dihapus.
- **FAQ (`FaqPage.tsx`):**
  - Menghapus `btn btn-*` dan token CSS v1; menyamakan kartu kontak studio, akordeon pertanyaan (`aria-expanded`), dan tombol reset pencarian ke `oc-btn` & border hairline v2.
- **ACC Desain & Tracking Publik Bertoken (`PublicApprovalPage.tsx`, `PublicTrackTokenPage.tsx`):**
  - Mengganti seluruh token v1 (`--bg`, `--border`, `--text-primary/secondary/muted`, `--accent`, `--success`, `--warning`, `--success-fg`, `--warning-fg`) ke token semantik WCAG AA v2 (`--v2-success-*`, `--v2-warning-*`, `--v2-info-*`, `--v2-danger-*`, `--v2-text-accent`).
- **Tombol legacy tersisa:**
  - `ChatWorkspace.tsx` ("Mulai pesanan" saat kosong) dan `MidtransCheckoutPanel.tsx` ("Tab Baru" fallback) dipindahkan ke `oc-btn oc-btn-primary` / `oc-btn oc-btn-neutral`.
- **Tes regresi baru (`src/lib/studio-console-ronde3.test.ts`):**
  - 3 tes penjaga yang melarang kelas `(?<!oc-)\bbtn-(primary|secondary|outline|ghost|danger|sm|lg)\b` dan token CSS v1 pada berkas termigrasi, serta mengunci atribut aksesibilitas utama.
  - Uji mutasi atomik pada `FaqPage.tsx` (`oc-btn oc-btn-primary` → `btn btn-primary`): tes gagal (`MUTATION_EXIT=1`), lalu dipulihkan dan lulus kembali 3/3.
- **Verifikasi akhir (lokal):**
  - `node scripts/recovery/restore-mutations.mjs --check` → tidak ada sisa mutasi.
  - `npm run lint` → exit 0.
  - `npm test` → **1.569/1.569 lulus** (1.568 tes lama lulus pada putaran penuh + perbaikan regex lookbehind pada `studio-console-ronde3.test.ts` lulus 3/3 dan diverifikasi mutasi).
  - `npm run build` → exit 0 (`dist/` + `api/index.js`); perubahan metadata timestamp `api/index.js` dikembalikan via `git checkout -- api/index.js` karena tidak ada perubahan kode server.
- **Belum terbukti / batasan jujur:**
  - QA screenshot browser (Chrome headless / perangkat fisik) untuk ronde 3 belum dijalankan pada putaran ini.
  - `NotaPage.tsx` sengaja tidak diubah agar gaya cetak A4 tetap aman.
  - Pembayaran Midtrans end-to-end, pengiriman WhatsApp nyata, dan paritas halaman Next belum diuji pada putaran ini.
  - Belum diverifikasi di produksi selain health check setelah auto-deploy Vercel.

---

## Polish "Studio Console" Ronde 2: Katalog, Pelacakan & Pembayaran, Portal, Notifikasi, Chat (2027-01-01)

Lanjutan permintaan pengguna ("lanjut") untuk halaman pelanggan dan alur pembayaran yang belum setara Studio Console.

- **Katalog (`CatalogPage.tsx`):**
  - Baris petunjuk spesifikasi kini dua baris terpisah (`2 grup opsi` lalu `price_note`) sehingga pemisah `·` tidak pernah menggantung saat teks membungkus.
  - Grup filter kategori membungkus di mobile (`flex-wrap`, bukan `overflow-x-auto`); chip "Lainnya" tidak lagi terpotong. Token guard (`font-mono text-[10px] font-medium tabular-nums`, kolom `other`) dipertahankan.
- **Lacak pesanan & pembayaran manual (`TrackPage.tsx`):**
  - Pemilih metode pembayaran manual dirombak: tiga tab sama lebar dengan label terlihat ("Transfer BCA", "QRIS", "Tunai"), pelat logo putih seragam, status aktif memakai aksen v2 (`aria-pressed` + `role="group"`), ikon Tunai tidak lagi tanpa keterangan.
  - Aksi banner pesanan dirapikan: grid 2 kolom di mobile dengan tombol WhatsApp penuh satu baris; tombol salin kode, empty state, hasil pencarian, rincian biaya/brief, status lunas, konfirmasi pembayaran, dan alur pembatalan memakai token v2 + border hairline (bukan `btn btn-*`/`--border` legacy).
  - Header kartu QRIS dirapikan; guard tetap utuh (`card p-4 sm:p-6 space-y-5`, `-mx-3.5 sm:mx-0`, `<BcaBankCard compact`).
- **Portal klien (`PortalPage.tsx`):**
  - Permukaan halaman, kartu KPI (angka monospace), tombol header (`oc-btn`), empty state, kartu pesanan mobile, dan tabel desktop (header hairline, hover baris v2, tombol `oc-btn`) dimigrasikan ke token v2; tidak ada lagi `btn btn-*` di view login maupun dasbor.
- **Notifikasi (`NotificationsPage.tsx`, `NotificationCenter.tsx`, `PushNotifications.tsx`):**
  - Lingkaran blur dekoratif `absolute -right-10 -top-16 size-40 blur-2xl` di `PushNotifications` dihapus — inilah satu-satunya elemen yang melewati viewport mobile di `/masuk`, `/portal`, `/notifikasi`, dan `/lacak/...`; tidak ada logika yang berubah.
  - `PushNotifications`: kartu, badge status, ikon, dan sakelar memakai token v2 (radius 6px, hairline, area sentuh 44px via `::before`); sakelar putih memakai hex `#ffffff` agar lolos allowlist `bg-white`.
  - `NotificationsPage` kembali selebar `.shell` (bukan `max-w-5xl`) dan memuat Footer; judul kartu diubah menjadi "Kotak masuk" agar tidak menduplikasi h1 "Notifikasi"; filter tersegmen, daftar item, preferensi, dan sakelar memakai token v2.
- **Chat (`ChatPage.tsx`, `ChatWorkspace.tsx`):**
  - Tombol CTA `ChatPage` memakai `oc-btn`.
  - Baris filter percakapan `ChatWorkspace` diubah dari tab garis bawah biru hardcoded (`#3b5cf6`) menjadi kontrol tersegmen v2 dengan permukaan terangkat; chip filter admin memakai gaya yang sama. Perilaku filter tidak berubah.
- **QA visual (Chrome headless CDP):**
  - Desktop `1296×900`: `/`, `/katalog`, `/order`, `/lacak`, `/ulasan`, `/faq`, `/masuk` (login), `/kalkulator`, `/favorit`, `/portal`, `/download`, `/notifikasi`, `/chat`, `/lacak/INT-010127001`, serta tamu `/masuk`, `/chat`, `/notifikasi`, `/lacak` — `scrollWidth === clientWidth`, `badCount = 0`, 0 error konsol.
  - Mobile `390×844`: seluruh rute yang sama + drawer + status tamu — `scrollWidth === clientWidth`, `badCount = 0`, 0 error konsol; tidak ada lagi flag elemen melewati viewport.
  - Screenshot ditinjau: filter katalog membungkus tanpa terpotong, hint dua baris rapi, pemilih metode pembayaran + kartu BCA terbaca jelas, tombol banner pesanan rapi di mobile, halaman notifikasi/chat/portal sejajar dengan halaman lain.
- **Verifikasi akhir (lokal):**
  - Blood: `blood check` ok, `blood lint` 0 temuan, `blood test --engine vm -k ui_features` 5/5 lulus (tidak ada perubahan Blood).
  - Guard subset (13 berkas, termasuk `obsidian-geist-v2`, `ui-ux-hardening`, `bundle-contrast`, `a11y-focus`, `touch-target-44`, `hig-touch-target`, `chat-inbox-ui`): 96/96 lulus.
  - `npm run lint` exit 0.
  - `npm test` **1.566/1.566 lulus, 0 gagal**.
  - `npm run build` exit 0; artefak metadata `api/index.js` dikembalikan via `git checkout -- api/index.js`.
  - `node scripts/recovery/restore-mutations.mjs --check` → tidak ada sisa mutasi.
- **Belum terbukti / batasan jujur:**
  - Pembayaran QRIS Midtrans sandbox/produksi end-to-end tetap belum diuji tanpa kredensial (`midtrans:false` lokal); `MidtransCheckoutPanel` belum terjangkau di browser lokal.
  - Daftar notifikasi berisi data dan status "belum dibaca" belum diuji visual karena penyimpanan lokal berisi 0 notifikasi; yang ditinjau hanya keadaan kosong dan preferensi.
  - Tampilan inbox admin (mode admin `ChatWorkspace` dengan tab Snap/Kontak/Media dan chip label) tidak di-screenshot karena butuh `ADMIN_SECRET`; penjaga sumber `chat-inbox-ui` lulus.
  - Semua pengukuran visual di Chrome headless (Blink); Safari/iOS, Firefox, dan perangkat fisik belum diuji. Halaman Next tidak berubah di ronde ini.

---

## Redesign "Studio Console": Beranda, Bundling Jewel-Tone, Header/Footer v2 & Paritas Next (2027-01-01, lokal, belum di-commit)

Lanjutan langsung dari polish di bawah; pengguna menilai tampilan sebelumnya masih "sangat jelek" dan meminta riset UI/UX yang benar-benar profesional.

- **Arah desain (riset):** membandingkan konsol gelap padat (referensi OpenCode Console) dengan halaman harga Linear & Stripe; hasilnya bahasa visual "Studio Console" — permukaan obsidian, border hairline, basis tipe 13px, meta monospace, aksen Royal Blue tunggal, tanpa glow berwarna, judul seksi 1.35–1.6rem, padding seksi dirapatkan, tombol putih solid untuk CTA di atas kartu berwarna.
- **Kartu bundling bertumpuk (`BundleShowcase.tsx`, `src/index.css`, `app/globals.css`, `app/paket/page.tsx`):**
  - Tema saturated ber-glow (`#0f766e` / `#3b5cf6` / `#6d28d9` / `#be123c`) diganti jewel-tone gelap dengan luminansi disetarakan: Emerald Teal `#0e5951` (tab `#0a3d38`), Royal Blue `#3b5cf6` (tab `#283c82`), Royal Violet `#5326c9` (tab `#3a1c8f`), Crimson Rose `#a60f30` (tab `#6f0a20`); bayangan netral `0 18px 36px -20px rgba(0,0,0,0.9)` + inner hairline, bukan glow warna.
  - Utilitas baru `.bundle-badge`, `.bundle-dot`, `.bundle-divider`; markup diselaraskan di beranda dan `/paket`; CTA kartu memakai `.oc-btn oc-btn-primary` putih solid (tanpa `bg-white` agar lolos guard allowlist).
  - Harga & tabular memakai monospace; `bundle-contrast.test.ts` memperbarui `THEME_HEX` ke palet baru dan tetap memverifikasi kontras AA keempat tema.
- **Beranda (`HomePage.tsx`):**
  - Hero dipadatkan (h1 maks 2.5rem, sebelumnya 3.125rem), search command bar + primary/quick shortcut; di mobile empat tombol pintasan menjadi grid 2×2 rapi.
  - Strip KPI hairline tetap `<dl>/<dt>/<dd>/<NumberTicker>`; kartu layanan jadi grid hairline 3 kolom; blok "Dirancang jelas" 2×2; seksi BCA + QRIS; ulasan; FAQ akordeon; semua string/kelas yang dikunci guard dipertahankan.
  - `StackedActionCard` Royal Blue dipertahankan sebagai aksen hero kanan.
- **Header, Footer & MobileBottomNav (`Header.tsx`, `Footer.tsx`):**
  - Sisa token v1 di header dibersihkan (`.btn .btn-primary .btn-sm`, `rounded-full`, `--gradient-warm/--gradient-brand`, `--text-primary/--surface-hover/--accent-soft`); ikon-ikon memakai tombol persegi `rounded-[6px]`, badge solid `bg-[var(--v2-bg-accent)]`, popover keranjang & drawer mobile memakai token v2.
  - Footer memakai heading monospace v2, grid 12 kolom, logo dengan `before:-inset-y-3`, `.footer-link`/`.chip` tetap untuk guard target sentuh.
  - Semua invariant guard navigasi (drawer `z-[90]`, konektor grup, pill Beranda, tautan WhatsApp `link-underline-tight`), overlay, dan target sentuh dipertahankan.
- **Paritas Next (`app/page.tsx`, `app/paket/page.tsx`, `app/globals.css`):** struktur, palet bundling, dan CTA disamakan dengan aplikasi Vite; input cari `min-w-0` + tombol `shrink-0` `Cari` tetap.
- **QA visual (Chrome headless CDP):**
  - Desktop `1296×900`: `/` (hero, layanan, paket, standar, bayar, ulasan, FAQ), `/katalog`, `/order`, `/lacak`, `/ulasan`, `/faq`, `/masuk` — `scrollWidth = 1296`, `badCount = 0`, tanpa error konsol.
  - Mobile `390×844`: semua rute di atas + drawer navigasi — `scrollWidth = 390`, `badCount = 0`, tanpa error konsol (satu-satunya elemen melewati viewport adalah lingkaran dekoratif `pointer-events-none` di `/masuk` yang terpotong dan tidak menimbulkan gulir).
- **Verifikasi akhir (lokal):**
  - Guard subset (12 berkas, 74 tes): 74/74 lulus.
  - `blood check` ok, `blood lint` 0 temuan, `blood test --engine vm -k ui_features` 5/5 lulus.
  - `npm run lint` exit 0.
  - `npm test` **1.566/1.566 lulus, 0 gagal**.
  - `npm run build` exit 0 (klien + `api/index.js`); artefak metadata `api/index.js` dikembalikan via `git checkout -- api/index.js`.
- **Belum terbukti / batasan jujur:**
  - Pembayaran QRIS Midtrans sandbox/produksi end-to-end tetap belum diuji tanpa kredensial (`midtrans:false` lokal).
  - Semua pengukuran visual di Chrome headless (Blink); Safari/iOS, Firefox, dan perangkat fisik belum diuji.
  - Halaman Next (`app/page.tsx`, `app/paket/page.tsx`) hanya diverifikasi lewat `tsc`; belum dijalankan/screenshot di server Next.
  - Perubahan belum di-commit/di-push (menunggu permintaan pengguna).

---

## Polish Lanjutan: Kontras Kartu Bundling, Label BCA & Fokus Modal QRIS (2027-01-01, lokal, belum di-commit)

> Catatan: nilai warna tema bundling di entri ini (`#0f766e`, `#6d28d9`, `#be123c`) sudah digantikan palet jewel-tone di entri "Studio Console" di atas; utilitas `.on-color-ink-*`, label BCA, dan helper fokus dialog tetap berlaku.

- **Kontras teks di atas kartu bundling & `StackedActionCard` (WCAG AA):**
  - Ditemukan `text-white/70`–`/85` hanya mencapai `3.36–4.42:1` di atas Emerald Teal `#0f766e` dan Royal Blue `#3b5cf6` (gagal AA 4.5:1 untuk teks normal).
  - Menambahkan utilitas `.on-color-ink-soft` (`rgba(255,255,255,0.95)`) dan `.on-color-ink-muted` (`rgba(255,255,255,0.9)`) di `src/index.css` dan `app/globals.css`; terendah `4.52:1` (Royal Blue, muted).
  - Mengganti seluruh opasitas sub-AA di `BundleShowcase.tsx`, `app/paket/page.tsx`, `StackedActionCard.tsx`, dan `app/page.tsx`. Diverifikasi live via browser: `getComputedStyle` kartu Emerald = `rgb(15, 118, 110)` dengan deskripsi `rgba(255, 255, 255, 0.95)`.
- **Label mikro kartu BCA:**
  - `BcaBankCard.tsx`: `bca-kicker` `text-white/50` → `text-white/65` (`5.93:1` → `6.70:1`) dan `bca-owner-label` `text-white/45` → `text-white/60` (`4.44:1` gagal → `5.93:1`) pada titik paling terang kartu obsidian.
- **Aksesibilitas modal QRIS & Snap (`MidtransCheckoutPanel.tsx`):**
  - Menambahkan helper murni `src/lib/dialog-focus.ts` (`DIALOG_FOCUSABLE_SELECTOR`, `resolveDialogTabTarget`) untuk jebakan fokus Tab/Shift+Tab.
  - Modal QRIS dan Snap kini: fokus awal ke tombol tutup (`data-dialog-initial-focus`), jebakan Tab/Shift+Tab, kunci gulir body, tombol Escape, pemulihan fokus ke pemicu semula saat ditutup, serta `tabIndex={-1}` pada kontainer dialog.
- **Tes regresi baru:**
  - `src/lib/bundle-contrast.test.ts` (menghitung rasio kontras WCAG dari CSS nyata untuk keempat tema, memindai kelas sub-AA di TSX, dan mengunci opasitas label BCA).
  - `src/lib/dialog-focus.test.ts` (kasus tepi jebakan fokus + penjaga sumber `MidtransCheckoutPanel`).
- **QA browser mobile `390×844` (Chrome headless CDP):**
  - `/`, `/katalog`, `/kalkulator`, `/order`, `/lacak`, `/lacak/INT-010127001`, `/ulasan`, `/faq`, `/masuk`, `/admin/login`: `scrollWidth = 390px` di semua halaman, tanpa error konsol. Satu-satunya elemen melewati viewport adalah lingkaran dekoratif `pointer-events-none` yang terpotong (tidak menimbulkan gulir horizontal).
- **Verifikasi akhir (lokal):**
  - Blood: `blood check` ok, `blood lint` 0 temuan, `blood test --engine vm -k ui_features` 5/5 lulus (tidak ada perubahan Blood).
  - `npm run lint` exit 0.
  - `npm test` **1.566/1.566 lulus, 0 gagal** (naik dari 1.555; +11 tes baru).
  - `npm run build` exit 0 (`api/index.js` `1.100,59 kB`; artefak metadata build dikembalikan agar diff tetap bersih).
- **Belum terbukti / batasan jujur:**
  - Modal QRIS/Snap belum diuji live di browser karena Midtrans nonaktif secara lokal (`midtrans:false`); perilaku fokus diverifikasi lewat unit test helper dan penjaga sumber.
  - Pembayaran QRIS Midtrans sandbox/produksi nyata end-to-end tetap belum diuji tanpa kredensial.
  - Perubahan belum di-commit/di-push (menunggu permintaan pengguna).

---

## Redesign Bundling Bertumpuk, Kartu BCA Obsidian, Custom QRIS & Blood Lang v0.0.26 (2027-01-01)

- **Blood Lang (`blood/src/ui_features.blood` + `c_abi.blood` + `package.blood`):**
  - Menambahkan aturan bisnis paket bundling (`bundle_discount_amount`, `bundle_final_total`, `bundle_theme_code`), validasi rekening BCA 10 digit (`bca_account_is_valid_digits`), prioritas mode checkout QRIS (`qris_checkout_mode`: `1` QR-only > `2` VA > `3` Snap fallback), urgensi timer (`qris_urgency_level`), dan EMVCo CRC16-CCITT (`qris_crc16_ccitt`).
  - `blood check` ok, **`blood lint` 0 findings**, `blood test --engine vm -k ui_features` **5/5 lulus**, kompilasi `public/wasm/intorma_core.wasm` (**21 simbol ekspor**, `6.773` B).
  - Seluruh 6 ekspor baru terhubung di `server/lib/blood-wasm.ts` dan dikunci paritasnya lewat `src/lib/ui-features-blood-parity.test.ts`.
- **UI/UX Paket Bundling / Langganan bertumpuk warna-warni:**
  - `src/components/ui/BundleShowcase.tsx` (SPA) dan `app/paket/page.tsx` (Next.js) menggunakan model *stacked card* seperti `StackedActionCard` dengan tiga warna: Emerald Teal (`#0f766e`), Royal Blue (`#3b5cf6`, populer), dan Royal Violet (`#6d28d9`).
- **UI/UX Kartu BCA:**
  - `src/components/ui/BcaBankCard.tsx` + `src/index.css`: permukaan obsidian-titanium dengan pantulan biru safir halus, badge `KODE 014`, pill `Terverifikasi · BI-FAST · IDR`, tata letak nomor rekening dan tombol `Salin`/`Balik` lebih rapi; tetap menjaga ukuran fisik `8,7 × 5,5 cm`, chip emas, tanda Mastercard, target sentuh `44px`, dan skala `zoom`.
- **Custom Checkout QRIS-only:**
  - `src/components/payment/MidtransCheckoutPanel.tsx`: modal fokus QRIS-only gelap dengan piringan putih kontras tinggi berbingkai sudut *viewfinder* scan, tombol salin nominal, progress bar timer + hitung mundur, overlay kedaluwarsa, tombol `Simpan QRIS`, `Perbesar QR`, `Cek Status`, dan auto-polling 5 detik.
  - `server/gateways/midtrans.ts`: fallback Snap kini mengunci `enabled_payments` ke `['other_qris', 'gopay']` saat metode `qris` (dan `[method]` untuk VA).
  - `src/lib/qris.ts` & `StudioQrisCard` (`TrackPage.tsx`): QR manual diseragamkan dengan bingkai scan QR putih dan CRC16-CCITT valid.
- **Verifikasi visual browser (`1280×800` & `390×844` via `vite preview`):**
  - Hero `StackedActionCard`, 3 kartu bundling sejajar (`476px` tinggi di desktop), kartu BCA depan/belakang (flip `Balik`/`Depan`), dan mobile `390px` tanpa horizontal overflow (`scrollWidth = 390px`).
- **Belum terbukti / batasan jujur:**
  - Pembayaran QRIS Midtrans sandbox/produksi nyata end-to-end belum diuji di sesi ini (hanya uji unit & mock fetch).
  - SPA/Next.js + Express tetap menjadi runtime web; Blood Lang dijalankan sebagai mesin WebAssembly sisi server.

---

## Sprint Inbox Studio WA Web, Blood WASM & Integration Center (2026-12-31)

- **Commit yang sudah di-push ke `main`:**
  - `fab80d0`: Blood WASM guard monotonik `intorma_wa_receipt_transition_allowed` & `intorma_inbox_can_send_remote` (terhubung langsung ke `storeRepo.applyWaReceipt`), fix bug pemisah tanggal pill mengambang + wallpaper `.oc-chat-wallpaper` + `extractLinkPreview()` nol-SSRF di `ChatWorkspace.tsx`, registri kapabilitas `GET /api/chat/capabilities`, Integration Center (`/admin/integrations` + `GET/POST /api/admin/integrations*`), serta `docs/inbox-*.md`.
  - `b46f1c2`: Paritas daftar chat & panel WA Web — preview media berikon (`Foto`, `Video`, `Dokumen`, `Pesan suara`, `Stiker`), ringkasan album media beruntun (`24 foto, 1 video`), prefiks staf (`Anda: ` / `<staf>: `), format jam baris (`09:27` / `Kemarin` / `DD/MM/YYYY`), scrollbar tipis `.oc-chat-scrollbar`, filter chip + dropdown `▾`, tab Galeri Media & tombol Aksi Cepat di rail kiri, panel Info kontak + Catatan pelanggan + Tema obrolan + strip thumbnail 4-up + toggle Bisukan/Favorit/Label + zona Bersihkan/Hapus, tombol hover Teruskan, kartu intro kontak/keamanan jujur, dan grid album `2×2` ber-overlay `+N`.
  - `d3e5289`: Fix `GatewayFlags.waProvider` (`'gowa'`), hapus kunci `eslint` deprecated di `next.config.mjs`, paritas `providers` di `app/api/admin/integrations/route.ts`, tombol **Masuk Admin** saat `401`, Blood Lang `shipping.blood` (`intorma_chargeable_weight_g`, WASM `5.833` B), serta adapter/endpoint **Biteship** jujur (`503 unconfigured` tanpa `BITESHIP_API_KEY`).
  - `5e2861c`: Silensi penuh warning Turbopack pada `blood-wasm.ts`, adapter **Resend** (escape HTML), **Google Cloud Vision OCR + parser draft roster jersey wajib review**, **Cloudflare R2 SigV4 presigned URL** (zero dependency), tool interaktif di `/admin/integrations`, dan full `npm test` **1.540/1.540 lulus** (`next:build` 0 warning).
- **Batch 3 (`7f535a1`), Batch 4 (`c58584d`), Batch 5 (`53d738f`) — sudah di-push ke `main`:**
  - Adapter ringan **Sentry Envelope API** (`server/lib/sentry.ts`, validasi DSN & auto-redaksi secret/token) + `POST /api/integrations/sentry/test`.
  - Builder template resmi **Meta WhatsApp Cloud API** (`server/gateways/meta-wa-templates.ts`) + `POST /api/integrations/wa/template-preview`.
  - Perbaikan impor bernama `import { rateLimit }` di `server/lib/rate-limit-store.ts`.
  - Diagnostik live **Blood Lang WASM** (`getBloodWasmDiagnostics()`, `GET /api/admin/blood-status`), panel runtime & pratinjau template Meta WA di `AdminIntegrationsPage.tsx`, serta tombol tautan cepat di `AdminSystemPage.tsx`.
  - Paritas penuh **Next.js App Router**: `app/admin/integrations/page.tsx`, `app/api/admin/integrations/test/[provider]/route.ts`, `app/api/admin/blood-status/route.ts`, dan link di `NextAdminShell.tsx` (`78/78` halaman statis, `0` warning).
  - Verifikasi langsung: `blood test --engine native --release` **45/45 lulus**; `GET https://in-torma.vercel.app/api/health` melaporkan `ok:true`, `db:"postgres"`, `latencyMs:50`, `midtrans:true` (`production`), `wa:true` (`gowa`), `drive:true`, `build.commit:"c58584d4"`, `node:"v26.15.1"`.
  - Full `npm test` pada `7f535a1`: **1.541/1.541 lulus, 0 gagal**.
- **Batch 7 & 8 (lokal pada entri ini):**
  - Blood Lang `intorma_est_prod_days` (`blood/src/shipping.blood`, WASM **6.017** B, **14** ekspor, `45/45` VM + native `--release`) + `bloodEstimateProductionDays()` + `GET /api/integrations/sla-estimate`.
  - Komponen pelanggan `src/components/ui/ShippingEstimatorCard.tsx` terpasang di `/kalkulator` (`CalculatorPage.tsx`) untuk hitung berat volumetrik live & tarif kurir Biteship otomatis saat env aktif.
  - Adapter ERP §3 `rekomendasi-api-in-torma.md`: **Google Maps Routes API + Haversine lokal** (`server/gateways/maps-routes.ts`, `POST /api/integrations/maps/route`), **Accurate Online invoice mapper** (`server/gateways/accurate.ts`, `POST /api/integrations/accurate/preview-invoice`, `sourceOfTruth: 'intorma'`), terdaftar jujur di `/admin/integrations`, beserta tes `server/routes/erp-ext.test.ts`.
  - Full `npm test` pada `1d20bd7`: **1.544/1.544 lulus, 0 gagal** (`0` warning `WRN_ERL_DEPRECATED_DEFAULT_EXPORT`, `0` warning `next:build`).
- **Batch 10–11 (`d96399c`) — sudah di-push ke `main`:**
  - Blood Lang `webhook_backoff_sec` / `intorma_webhook_backoff_sec` (branch O(1) bebas loop, WASM **6.102** B, **15** ekspor, `45/45` VM + native `--release`).
  - `storeRepo.listWebhookEvents()`, `GET /api/admin/webhooks/events` (SPA + Next parity `app/api/admin/webhooks/events/route.ts`), dan panel **Log Webhook & Jadwal Exponential Backoff** di `AdminIntegrationsPage.tsx`.
  - Helper **PostHog** (anti-PII sanitizer) & **Cloudinary** (URL preview terpisah dari file master cetak) di `server/gateways/media-analytics.ts`, terdaftar jujur di `/admin/integrations`, plus tes `server/routes/webhook-monitor.test.ts`.
  - Full `npm test` pada `d96399c`: **1.547/1.547 lulus, 0 gagal** (`78/78` halaman statis Next.js, `0` warning).
- **Batch 12 (`365501e`) — sudah di-push ke `main`:**
  - `src/pages/admin/AdminFieldPage.tsx`: kartu lipat **Estimasi Jarak & Rute Lapangan** terhubung ke `POST /api/integrations/maps/route` (Google Maps Routes saat key tersedia, fallback Haversine garis lurus `estimateOnly: true` saat `GOOGLE_MAPS_API_KEY` belum diisi).
  - `src/pages/customer/OrderPage.tsx`: menyematkan `ShippingEstimatorCard` di ringkasan pesanan untuk hitung berat volumetrik Blood WASM & cek tarif kurir Biteship langsung saat memesan.
  - Paritas penuh Next.js `app/admin/integrations/page.tsx`: daftar simbol ekspor Blood WASM + panel **Log Webhook & Jadwal Exponential Backoff** (`GET /api/admin/webhooks/events?limit=12`, query `?limit=` ter-clamp `1..100` di `app/api/admin/webhooks/events/route.ts`).
- **Batch 13 (`32e35b7`) — sudah di-push ke `main`:**
  - Timestamp **Webhook terakhir diterima** (`lastReceivedByProvider`) tampil langsung pada setiap kartu provider di `AdminIntegrationsPage.tsx` dan `app/admin/integrations/page.tsx` (termasuk alias `gowa` → `whatsapp`/`wa`).
  - Kartu tool **Pratinjau Faktur Accurate Online (Read-Only)** di `AdminIntegrationsPage.tsx` terhubung ke `POST /api/integrations/accurate/preview-invoice` dengan format nominal rupiah bertitik (`formatIdInput`/`digitsOnly`, `DD/MM/YYYY`, `sourceOfTruth: 'intorma'`).
  - Full `npm test` Batch 13: **1.547/1.547 lulus, 0 gagal** (`71,4` dtk); `npm run lint` exit 0; `npm run build` exit 0 (`api/index.js` `1.084,57` kB); `npm run next:build` exit 0 (`78/78` halaman statis, `0` warning).
- **Batch 14 (`920dbf2`) — sudah di-push ke `main`:**
  - `src/components/chat/ChatWorkspace.tsx`: menyembunyikan tab bar horizontal ganda di desktop (`lg:hidden`) agar ruang daftar chat lebih lega (`+36px`), merapikan lebar kolom laptop `1280px` (`lg:grid-cols-[52px_304px_minmax(0,1fr)] xl:grid-cols-[52px_320px_minmax(0,1fr)]` + drawer Info kontak `xl:w-[276px] 2xl:w-[316px]` tanpa mengubah penjaga `xl:static`), menyelaraskan tinggi header 3 kolom ke `h-14` (`56px`, sebelumnya drawer `h-16`), mengganti indikator aktif ke Royal Blue `w-[2px] bg-[var(--v2-bg-accent)]`, menstandarkan radius permukaan (`rounded-[10/12/14/18px]` → `rounded-[6/8px]`), mengganti token `amber-*`/`sky-*`/`rose-*` destruktif ke `--v2-warning-*`/`--v2-info-*`/`--v2-danger-*`, menaikkan badge mikro `8px`/`8.5px` ke `9.5px`, merapatkan action bar hover bubble (`gap-3` → `gap-1`), memberi padding vertikal chip filter (`py-1 pr-1`), menambah `width={130} height={28}` pada `/int.svg`, serta menambah petunjuk `Ctrl+Alt+M` di empty state.
  - `src/pages/admin/AdminChatPage.tsx`: merapikan ruang vertikal mobile (`mb-1.5`, `calc(100dvh-9.75rem-...)` / desktop `calc(100dvh-5.75rem)`).
- **Batch 15 (`ad9993f`) — sudah di-push ke `main`:**
  - Menghapus cincin gradien pink-ungu bergaya Meta AI di rail kiri (`Aksi Cepat Studio`) dan menggantinya dengan tombol Obsidian Geist Nyx v2 bertitik Royal Blue (`--v2-bg-accent`) + popover `backdrop-blur-md`.
  - Menyeragamkan seluruh tombol ikon rail kiri ke `size-9` agar ritme vertikal konsisten, menaikkan badge jumlah media rail (`text-[8.5px]` → `text-[9.5px]`).
  - Mengubah toggle `Favorit` di drawer Info kontak dari teks `"Ya"/"Tidak"` menjadi switch `role="switch"` seragam dengan `Bisukan notifikasi`.
  - Menstandarkan sisa `rounded-[5px]` (checkbox multi-select, chip label, chip tema) ke `rounded-[4px]` dan menyelaraskan timestamp inline bubble (`relative top-[2px]`).
- **Batch 16 (`2c511f5`) — sudah di-push ke `main`:**
  - `src/components/chat/ChatWorkspace.tsx`: menghapus backtick Markdown mentah pada empty state Status/Snap (`GET /status/list` & `message.ack` jadi `font-mono`), memperbaiki banner percakapan ditutup agar admin melihat **Buka kembali** (`toggleConversationStatus`) alih-alih pesan instruksi pelanggan, merapikan tombol 4-up `Salin nomor` → `Salin` (dengan `aria-label="Salin nomor"` agar baris sejajar satu baris di laptop `1280px`), membetulkan `rounded-[7px]` yang menonjol di tablist Info kontak ke `rounded-[4px]` + `tabular-nums`, membatasi query lompat pesan berbintang ke `scrollRef.current` + menutup drawer di layar `<1280px`, menaikkan meta lampiran `text-[9px]` → `text-[10px]`, dan menambah `oc-chat-scrollbar` pada strip balasan cepat.
  - `app/admin/pesan/page.tsx`: menyelaraskan Next.js `/admin/pesan` ke Obsidian Geist Nyx v2 (`.oc-chat-wallpaper`, `.oc-chat-scrollbar`, indikator aktif Royal Blue, bubble keluar `#121929` bertepi `--v2-info-border`, header `h-14`, radius `6/8px`, `0.5px` hairline).
- **Batch 17 (`07a8b63`) — sudah di-push ke `main`:**
  - `src/components/chat/ChatWorkspace.tsx`: menambahkan fokus keyboard `focus-visible:outline-2` pada slider seek audio (`AudioMessageCard`) dan `tabular-nums` pada kecepatan putar `{rate}x`, `formatWaDisplay`, serta jumlah pesan dimuat di `<dl>` Info kontak; mengganti seluruh utility `rose-400/500/600` yang tersisa pada kontrol destruktif & perekaman (hapus suara stiker, rekam audio stiker, indikator & tombol rekam video singkat, serta konfirmasi Bersihkan/Hapus obrolan) ke token kanonik `--v2-danger-*` (`rose-400` dipertahankan khusus ikon hati `Favorit`).
- **Batch 18 (`47c54e1`) — sudah di-push ke `main`:**
  - `src/components/chat/ChatWorkspace.tsx`: memindahkan **9 modal** (`shortcutsOpen`, `infoMessage`, `editingMessage`, `forwardMessage`, `contactModalOpen`, `waMediaDraft`, `cameraOpen`, `pollModal`, `eventModal`) dari `absolute inset-0 z-50` (terpotong `overflow-hidden` di layar pendek/ponsel) ke `fixed inset-0 z-[70]`; menambahkan `max-h-[85dvh] overflow-y-auto oc-chat-scrollbar` pada modal Pintasan Keyboard & Info pesan; mengganti sisa `text-rose-300` tombol hapus Snap ke `text-[var(--v2-danger-fg)]`; menambah `tabular-nums` pada meta dokumen & timestamp Info pesan, `backdrop-blur-xs` pada tombol perbesar video, serta perluasan area sentuh `before:-inset-1.5` pada tombol lepas sematan pesan.
  - Verifikasi penuh Batch 18: `npm run lint` exit 0, **full `npm test` 1.547/1.547 lulus, 0 gagal** (`68,8` dtk), `npm run build` exit 0 (`api/index.js` `1.084,57` kB), `npm run next:build` exit 0 (`78/78` halaman statis, `0` warning).
- **Batch 19 (`9673b60`) — sudah di-push ke `main`:**
  - `src/components/chat/ChatWorkspace.tsx`: memperluas area sentuh (`before:-inset-1.5`/`before:-inset-2`) pada 4 tombol `size-6`/`size-7` (menu baris chat, chevron menu bubble, edit nama kontak, edit catatan pelanggan), menambahkan `focus-visible:ring-2` pada textarea catatan pelanggan, serta mengganti 3 sisa `rounded-[16px]` ke `rounded-[8px]` sehingga seluruh **117** kelas radius arbitrer di `ChatWorkspace.tsx` berada tepat pada skala v2 `2/3/4/6/8px`.
- **Batch 20 (`c7ca085`) — sudah di-push ke `main`:**
  - `app/admin/wa-inbox/page.tsx`: menghapus nomor telepon pribadi hardcoded (`'6289617607952'` / `'089617607952'`) dari default input tujuan dan fallback perangkat (diganti `''` + `'belum terhubung'`), menambahkan banner error `role="alert"` + tautan **Masuk Admin** saat token kosong / API gagal alih-alih tabel kosong diam-diam, serta menyelaraskan gaya ke Obsidian Geist Nyx v2 (`oc-card`, `oc-input`, `oc-btn`, `oc-chat-scrollbar`, `tabular-nums`, `0.5px` hairline).
- **Batch 21 (`839ae2b`) — sudah di-push ke `main`:**
  - `app/admin/wa-broadcast/page.tsx`: menghapus nomor telepon pribadi hardcoded `'089617607952'` dari state awal `rawNumbers` & placeholder (mencegah broadcast tidak sengaja), menambahkan guard token admin + banner `role="alert"` + tautan **Masuk Admin**, serta menyelaraskan tampilan ke Obsidian Geist Nyx v2 (`oc-card`, `oc-btn`, `oc-chat-scrollbar`, `tabular-nums`, `0.5px` hairline, `focus-visible:ring-2`).
- **Batch 22 (`8dab78d`) — sudah di-push ke `main`:**
  - `src/components/layout/AdminShell.tsx`: menambahkan prop opsional `fullBleed?: boolean` (`data-full-bleed="true"` → panel locked `h-dvh`/`md:h-[calc(100dvh-1rem)] overflow-hidden`, `<main>` `p-0 pb-[calc(60px+env(safe-area-inset-bottom,0px))] lg:pb-0`) sambil menjaga seluruh kelas statis `obsidian-geist-v2.test.ts` tetap utuh dan seluruh halaman admin lain tidak terpengaruh.
  - `src/components/chat/ChatWorkspace.tsx`: menambahkan prop opsional `frameless?: boolean` untuk menghilangkan border ganda & shadow luar saat dirender di dalam panel berbingkai `#111111` `AdminShell`.
  - `src/pages/admin/AdminChatPage.tsx`: mengaktifkan `fullBleed` + `frameless` dan menghapus caption mobile ganda.
- **Batch 23 (`ac03507`) — sudah di-push ke `main`:**
  - `src/pages/admin/AdminOrdersPage.tsx` & `src/components/layout/AdminShell.tsx`: mencegah header `48px` membungkus di laptop `1280px` (`actions` `flex shrink-0` non-wrap, label `Papan Produksi` & `Core Engine` tampil penuh mulai `2xl:`), menghapus `mt-0.5`/`mt-1` bawaan pada `ChecklistMini`/`QcOrderBadge`/`WorkflowOrderBadge` agar sejajar `4px` seragam, mencegah potensi awalan ganda `++62` pada tampilan WA (`+{String(o.wa).replace(/^\+/, '')}`), serta menstandarkan hairline KPI `0.5px`.
  - `src/components/admin/ReportExportBar.tsx`: menstandarkan divider mobile ke `border-t-[0.5px]`.
- **Batch 24 (`355c76f`) — sudah di-push ke `main`:**
  - `src/pages/customer/NotaPage.tsx`: mencegah potensi awalan ganda `++62` pada invoice pelanggan (`+{String(order.wa).replace(/^\+/, '')}`) + `tabular-nums`.
  - `app/admin/autopilot/page.tsx`: menghapus pengiriman WA ke nomor pribadi hardcoded `'6289617607952'`, menambahkan input nomor tujuan eksplisit + guard token admin, memberi label jelas `(Simulasi)` pada digest, serta memperbaiki bug status error yang sebelumnya tampil hijau menjadi `{ ok, text }` dengan `role="alert"`.
  - `app/admin/sistem/page.tsx`: menghapus nomor hardcoded `(089617607952)` dari judul kartu GoWA (membaca `gowaPanel?.status?.device` aktual) + menambahkan tombol tautan **`Integrasi & API`** (`/admin/integrations`).
  - `app/admin/engine/page.tsx` & `app/pajak/page.tsx`: mengganti nomor/nama pribadi hardcoded dengan placeholder netral / nilai kosong + gaya input v2.
  - Verifikasi penuh Batch 24: `npm run lint` exit 0, **full `npm test` 1.547/1.547 lulus, 0 gagal** (`70,2` dtk), `npm run build` exit 0 (`api/index.js` `1.084,57` kB), `npm run next:build` exit 0 (`78/78` halaman statis, `0` warning).
- **Batch 25 (`568b4f6`) — sudah di-push ke `main`:**
  - `app/admin/page.tsx`: menambahkan guard token admin + banner tunggal `role="alert"` ber-tombol **`Masuk Admin`** (menghapus duplikat `<p>{error}</p>`), menambahkan UTF-8 BOM pada ekspor CSV agar rapi di Excel, menambahkan empty state tabel, serta menyelaraskan wrapper/thead/`tabular-nums` ke Obsidian Geist Nyx v2.
  - `app/admin/sistem/page.tsx`: mengganti kegagalan diam-diam pada `checkDrive()`, `loadGowaQr()`, dan `load()` dengan pemeriksaan token admin dan pelaporan error HTTP yang jelas.
  - Audit dependensi produksi (`npm audit --omit=dev --audit-level=high`): **0 kerentanan**.
- **Batch 26 (`a70345c`) — sudah di-push ke `main`:**
  - `server/lib/blood-wasm.ts`: membungkus 6 simbol WASM tersisa (`intorma_spanduk_area_total`, `intorma_impose_sheets`, `intorma_rfm_total`, `intorma_thr_allowance`, `intorma_churn_score`, `intorma_runway_tenths`) dengan fallback TS matematis identik sehingga seluruh **15/15** ekspor `public/wasm/intorma_core.wasm` aktif di runtime Node.js.
  - `server/routes/erp-ext.ts` & `erp-ext.test.ts`: menambahkan endpoint terautentikasi `POST /api/integrations/blood/compute` + uji paritas langsung terhadap 6 simbol baru (`engine: 'blood-wasm'`).
  - `app/admin/deadline/page.tsx`: memperbaiki kegagalan diam-diam `!res.ok` + menambahkan guard token admin, banner `role="alert"` ber-tombol **`Masuk Admin`**, serta kartu `oc-card` + `tabular-nums`.
- **Batch 27 (`8d6cb90`) — sudah di-push ke `main`:**
  - `src/pages/admin/AdminIntegrationsPage.tsx`: menambahkan pemilih & tombol **`Uji WASM`** di panel `Runtime Blood Lang WebAssembly` yang memanggil `POST /api/integrations/blood/compute` (`thr_allowance`, `spanduk_area_total`, `impose_sheets`, `rfm_total`, `churn_score`, `runway_tenths`) dengan readout engine aktif (`blood-wasm`).
  - `blood/README.md`: disinkronkan bahwa seluruh **15/15** ekspor `@export` sudah terhubung penuh ke Node.js dan endpoint compute.
  - Verifikasi penuh Batch 27: `npm run lint` exit 0, **full `npm test` 1.547/1.547 lulus, 0 gagal** (`66,7` dtk), `npm run build` exit 0 (`api/index.js` `1.092,00` kB), `npm run next:build` exit 0 (`78/78` halaman statis, `0` warning).
- **Batch 28–31 (`783b37e`..`31829e2` + batch aktif) — sudah di-push ke `main`:**
  - `783b37e` & `30ec30f`: dukungan penuh media **sekali lihat (view-once)** lintas provider (`server/routes/wa.ts`, `server/gateways/whatsapp.ts`, `server/routes/chat.ts`, `server/lib/messaging-capabilities.ts`, `src/lib/chat-inbox.ts`, `ChatWorkspace.tsx`) dengan fallback jujur saat WhatsApp membatasi unduhan di perangkat tertaut; redesain konsol split `/admin/login` (SPA + Next, endpoint `/api/admin/auth-status`).
  - `5e4ecbf`, `e443bbc`, `4003614`: rombak `Inbox Studio` (`/admin/pesan`) dan `AdminShell.tsx` ke konsol 2-panel `obsidian-geist-nyx` v2 yang tajam (hapus wallpaper polka-dot, tombol panah scrollbar Windows, tabung ikon ganda, dan balok putih aktif menyilaukan; tambah tutup menu `Escape` dan status `401` jujur).
  - `8a77781`, `e0a8415`, `b3b807e`: kartu lampiran berbadge format cetak (`fileFormatBadge`), tautan nomor telepon WA klik-langsung (`wa.me`), deteksi `Diteruskan` (webhook + sinkron riwayat GoWA), avatar pengirim masuk, tombol reaksi cepat saat hover, overlay waktu media, dan penyatuan dock composer.
  - `fbceeb8`, `d10f362`, & batch aktif (`app/admin/page.tsx`, `app/admin/loading.tsx`): penyelarasan **13 halaman admin Next.js** (`pelanggan`, `pembayaran`, `layanan`, `inventaris`, `analitik`, `lapangan`, `owner`, `pengaturan`, `promo`, `studio`, `ulasan`, `vendor`, plus `page.tsx` & `loading.tsx`) ke `obsidian-geist-nyx` v2 dengan banner `role="alert"` + tautan `Masuk Admin` saat `401/403`, guard `try/catch` + status `busy`, serta state `loading`/kosong.
  - `31829e2`: guard `Array.isArray` di `ChatWorkspace.tsx` (`loadConversations`, `loadWaContacts`) terhadap respons non-JSON/HTML fallback, serta paritas `fileFormatBadge`, `parseViewOnceMarker`, `parseForwardedMarker`, dan `parseWaText` di `app/admin/pesan/page.tsx`.
  - `9c4520b`: migrasi `app/admin/page.tsx` ke `obsidian-geist-nyx` v2 + guard `401/403`/`try/catch`/`Array.isArray`/`encodeURIComponent`, dan penyelarasan `src/lib/nav-redesign.test.ts` ke gaya aktif v2 (`border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)]`).
  - `5e0908b`, `69a711b`, `c1a89b7`: migrasi v2 untuk `kasir`, `keuangan` (fix `<option value="1.000">` → `"1000"`), `penagihan`, `insiden`, `sistem`, `desain`, `deadline`, `batch`, `autopilot`; serta penggantian `<input type="date">` native terakhir (`AdminCustomersPage.tsx:921`) ke `<DatePicker />` (0 input date/time native tersisa di `src/` & `app/`).
  - `ba86138`, `61966f4`, `f0702a9`, `468ed1e`, `3d28bb4`: penyelesaian **100% migrasi v2 di `app/admin/**/*.tsx`** (`aset-training`, `engine`, `grosir`, `hpp`, `imposisi`, `kalender`, `kalkulator-teknis`, `katalog-cetak`, `kertas`, `konversi`, `mesin`, `milestone-200`, `plotter`, `qr`, `rules-spk`, `sablon-uv`, `shift`, `signage-pro`, `target`, `template-wa`, `wa-parser` [hapus nomor WA hardcoded], `hr`, `pengaturan/control-center`, `pesanan/[code]`). Audit `app/admin/**/*.tsx` untuk kelas/token legacy = `0`.
  - `c28b80c`: menyelaraskan 2 regex usang di `src/lib/next-hr-parity-ui.test.ts` (`digitsOnly(srBasic/srFixed/srNonFixed)` + token v2 `rounded-[4px] border border-[var(--v2-success-border)]`/`v2-danger-border`) serta memigrasi `app/error.tsx`, `app/loading.tsx`, `app/not-found.tsx`, dan `app/_components/NextMobileNav.tsx` (+ tutup menu `Escape`) ke v2.
  - `3ba1dad`: menyelesaikan **100% migrasi `app/` ke `obsidian-geist-nyx` v2** — 33 berkas (`app/_components/`, `app/page.tsx`, 25 halaman publik Next.js) + format titik ribuan rupiah, `STUDIO_DEFAULT_WA`, `min-h-11`, `tabular-nums` (`0` token CSS/kelas legacy tersisa di `app/`; full `npm test` **1.551/1.551 lulus**).
  - `d7bc2f5`: migrasi SPA `src/` Batch 1 (**16 komponen/halaman bersama** + penyelarasan `src/lib/ui-nav-scrollbar.test.ts` ke chip aktif v2; `39/39` tes terkait, `20/20` v2+a11y, `tsc` 0 error, `vite build` exit 0).
  - `add0b0a`: migrasi SPA `src/` Batch 2 (`Footer`, `ContextCard`, `FileUploadZone`, `PickupPanel`, `QcPanel`, `WorkspaceSelectorPage`; `52/52` tes terkait, `20/20` v2+a11y, `tsc` 0 error).
  - `996b151`: migrasi SPA `src/` Batch 3 (`AdminPromosPage`, `AdminSystemPage`, `AdminDataConvertPage`, `AdminReviewsPage`, `AdminCalendarPage`, `AdminDesignToolsPage`; `20/20` v2+a11y, `tsc` 0 error).
  - Batch aktif (SPA `src/` Batch 4): memigrasi **7 halaman admin SPA** (`AdminInventoryPage`, `AdminPhysicsPage`, `AdminSettingsPage`, `AdminPaymentsPage`, `AdminReceivablesPage`, `AdminIncidentsPage`, `AdminVendorsPage`) ke token kanonik `obsidian-geist-nyx` v2 (`--v2-bg-*`, `--v2-border-*`, `0.5px` hairline, radius `4/6px`, `oc-btn-contrast`/`oc-btn-neutral`, `tabular-nums`, semantic `--v2-success/warning/danger/info-*`). Verifikasi: `20/20` v2+a11y lulus, `tsc --noEmit` 0 error, `npm run build` exit 0 (`api/index.js` `1.100,52` kB). Sisa berkas legacy di `src/`: **58** berkas (turun dari 92).
- **Batasan jujur:** seluruh adapter eksternal tanpa API key (Biteship, Meta Cloud WA, Cloudflare R2, Resend, Vision OCR, Sentry) mengembalikan status `503 unconfigured` secara jujur tanpa tarif/kirim palsu. Fitur panggilan suara/video WA, kunci E2EE pribadi, pesan sementara, dan blokir/laporkan WA tetap `platform_limited`.

---

## Ekspor Obrolan ke Berkas Teks ala WhatsApp (2026-12-30, lanjutan 2)

- **Helper murni (`src/lib/chat-inbox.ts`):**
  - `formatChatExportTime(value)` → stempel lokal `DD/MM/YYYY HH.mm.ss` (tanggal tidak valid → string kosong).
  - `chatExportFilename(conversation, mode, now)` → `obrolan-intorma-<slug-nama>-<digit-wa>-YYYY-MM-DD.txt`; slug dinormalkan NFKC, karakter non-huruf/angka jadi `-`, tanpa `..`, garis miring, atau karakter terlarang sistem berkas; fallback `obrolan`/`wa`.
  - `buildChatExport({ conversation, messages, mode, exportedAt, truncated })` → teks arsip UTF-8 (dipisah `\n`): judul, `Dengan: nama (+62 …)` khusus admin, tanggal ekspor, jumlah pesan, catatan jujur bila ada pesan lebih lama yang tidak ikut, lalu baris `[DD/MM/YYYY HH.mm.ss] Pengirim: isi`. Pesan diurutkan kronologis; pesan terhapus diganti `Pesan ini telah dihapus` tanpa membocorkan isi; lampiran dicatat `[Lampiran: nama (mime, ukuran)]`; pengirim kosong memakai fallback `Studio in.torma`/`Anda`/`Pelanggan`; tanpa pesan → `Belum ada pesan.`.
- **UI `ChatWorkspace.tsx`:** tombol `Ekspor obrolan (.txt)` (`min-h-11`, ikon Download, spinner Loader2, disabled saat kosong/mengekspor) di tab Info panel detail percakapan. Handler `exportActiveConversation()` menarik halaman pesan lama via kursor `api.chatMessages(id, { before, limit: 60 })` sampai habis atau batas aman 40 halaman (2.400 pesan), membatalkan bila pengguna berpindah percakapan, mengabaikan pesan lokal optimistic `local-`, lalu mengunduh `text/plain;charset=utf-8` dengan BOM lewat `unduhBlob` (`src/lib/sticker/zip.ts`). Toast melaporkan jumlah pesan atau bahwa ekspor dipotong.
- **Tes baru (+3, total 1.528):** 2 tes unit di `src/lib/chat-inbox.test.ts` (stempel waktu/filename aman; isi ekspor, urutan, lampiran, pesan terhapus tidak bocor, catatan pemotongan, mode pelanggan, kosong); 1 penjaga sumber di `src/lib/chat-inbox-ui.test.ts` (helper, kursor/limit, pembatalan pindah percakapan, Blob UTF-8, `unduhBlob` + nama berkas, tombol disabled/min-h-11/status).
- **Uji mutasi (M429–M433, semuanya menggigit, `restore-mutations --check` bersih):** M429 detik stempel tanpa padding nol; M430 `deleted_at` diabaikan sehingga isi pesan terhapus ikut terekspor; M431 kursor halaman diubah `before: null`; M432 MIME Blob diubah `application/octet-stream`; M433 tombol ekspor tidak lagi `disabled` saat kosong/sibuk.
- **Verifikasi penuh:** `npm run lint` exit 0; `npm test` **1.528/1.528 lulus, 0 gagal**; `npm run build` exit 0 (`api/index.js` 1.019,27 kB); `npm run next:build` exit 0. Commit fitur `e913cae`, metadata build `a1d6fb9` (`build.commit:"e913caef"` di `api/index.js`).
- **Deploy:** di-push ke `main` (`79052a0..5e07b9f`); `GET https://in-torma.vercel.app/api/health?cb=...` (GET-only) setelah deploy melaporkan `ok:true`, `db:"postgres"`, `gateways.midtrans:true` (`midtransEnv:"production"`), `wa:true` (`gowa`), `drive:true`, `build.commit:"5e07b9f4"`, `builtAt:"2026-12-30T13:43:47.967Z"`, `mode:"production"`. Addendum dokumentasi ini di-push setelahnya dan hanya mengubah dokumen.
- **Belum terbukti / batasan jujur:**
  - Tombol, unduhan nyata, dan tampilan berkas **belum dibuka di browser nyata**; verifikasi baru tes unit murni, penjaga sumber, build, dan mutasi.
  - Ekspor dibatasi 2.400 pesan terbaru (40 halaman × 60); bila percakapan lebih panjang, berkas memuat catatan pemotongan dan toast menyebut batasnya. Ekspor tidak menyertakan berkas media (hanya nama/mime/ukuran di baris lampiran) — setara arsip "tanpa media" ala WhatsApp.
  - Pesan yang dikirim/diterima saat proses ekspor berlangsung mungkin tidak ikut tersalin; ekspor memakai snapshot pesan yang dimuat plus halaman lama yang ditarik.
  - Baris ekspor mempertahankan penanda format WhatsApp mentah (`*tebal*`, `_miring_`) dan kutipan balasan `> ...` apa adanya; tidak ada format ulang.
  - Ekspor hanya membaca pesan (`GET`), tanpa mutasi data server. Paritas WhatsApp Web tetap belum 100%: blokir/laporkan kontak, grup/channel/komunitas/broadcast, mention, disappearing, lihat sekali belum ada.

---

## Pemisah Pesan Belum Dibaca ala WhatsApp Web (2026-12-30, lanjutan)

- **Helper murni:** `findUnreadDivider(messages, unreadCount, ownSender)` di `src/lib/chat-inbox.ts` menghitung pesan lawan bicara pertama yang belum terbaca dari jendela pesan yang dimuat; meniru hitungan server (mengabaikan pesan sendiri dan pesan sistem `ord-`), mengurutkan kronologis, dan bila jumlah belum dibaca melebihi pesan lawan bicara yang termuat, pemisah diletakkan sebelum pesan lawan bicara paling awal di jendela (tidak pernah menunjuk pesan sendiri). Mengembalikan `null` untuk hitungan 0/negatif atau tanpa pesan masuk.
- **UI `ChatWorkspace.tsx`:** saat `GET /api/chat/conversations/:id/messages` dimuat, `page.conversation.unread_count` (diambil sebelum `POST /read` dijalankan) dipakai untuk menyimpan `unreadDivider` berisi `firstUnreadId` + `count` + `conversationId`. Pemisah dirender sebagai `<li role="separator" aria-label="N pesan belum dibaca">` dengan garis & pil token `--v2-success-bg`/`--v2-success-fg`/`--v2-success-border` tepat di atas pesan pertama yang belum dibaca (dibungkus `Fragment key={message.id}`), dan dibersihkan saat berpindah percakapan, mengirim balasan teks, mengirim media WA, atau mengirim ulang outbox.
- **Tes baru (+2, total 1.525):** 1 tes unit `findUnreadDivider` di `src/lib/chat-inbox.test.ts` (batas pesan, pengecualian `ord-`, pesan sendiri, mode pelanggan, hitungan melebihi jendela, urutan masukan acak); 1 penjaga sumber di `src/lib/chat-inbox-ui.test.ts` (pemakaian helper dengan `unread_count`, role/label aksesibel, token warna, pembersihan saat pindah/kirim, kunci Fragment).
- **Uji mutasi (M425–M428, semuanya menggigit, `restore-mutations --check` bersih):** M425 filter pengirim diabaikan (`chat-inbox.test.ts` gagal: `own-2` vs `cust-2`); M426 state pemisah selalu `null`; M427 `role="separator"` diubah jadi `role="note"`; M428 `setUnreadDivider(null)` dihapus dari jalur kirim (ketiganya menggagalkan `chat-inbox-ui.test.ts`).
- **Verifikasi penuh:** `npm run lint` exit 0; `npm test` **1.525/1.525 lulus, 0 gagal**; `npm run build` exit 0 (`api/index.js` 1.019,27 kB); `npm run next:build` exit 0. Commit fitur `c289d0d`, metadata build `1d1ba7f` (`build.commit:"c289d0d8"` di `api/index.js`).
- **Deploy:** di-push ke `main` (`b614574..a66bd44`); `GET https://in-torma.vercel.app/api/health?cb=...` (GET-only) setelah deploy melaporkan `ok:true`, `db:"postgres"`, `gateways.midtrans:true` (`midtransEnv:"production"`), `wa:true` (`gowa`), `drive:true`, `build.commit:"a66bd449"`, `builtAt:"2026-12-30T13:19:50.793Z"`, `mode:"production"`. Addendum dokumentasi ini di-push setelahnya dan hanya mengubah dokumen.
- **Belum terbukti / batasan jujur:**
  - Pemisah hanya diuji lewat tes unit murni, penjaga sumber, build, dan mutasi; **belum dirender/dibuka di browser nyata** pada 320/390/768/1280 px, jadi posisi visual dan perilaku scroll belum dibuktikan.
  - Perhitungan bergantung pada `unread_count` respons server saat percakapan dibuka dan jendela 30 pesan terakhir. Bila belum dibaca lebih banyak daripada pesan lawan bicara yang termuat, pemisah diletakkan sebelum pesan lawan bicara paling awal di jendela; setelah "Muat pesan lama" batas tidak dihitung ulang.
  - Pemisah bertahan sampai pengguna mengirim balasan atau berpindah/menyinkronkan ulang percakapan; tidak hilang otomatis hanya karena menggulir atau setelah `POST /read` selesai. Ini berbeda dari WhatsApp Web asli yang menghilangkan pemisah setelah pesan dibaca.
  - Paritas WhatsApp Web tetap belum 100%: blokir/laporkan kontak, ekspor obrolan, grup/channel/komunitas/broadcast, mention, pesan hilang sementara, dan lihat sekali belum ada.
  - Verifikasi produksi terbatas `GET /api/health` (GET-only), tanpa sesi admin atau perubahan data.

---

## Blood Lang + Format Teks WhatsApp Web + Perbaikan Gerbang Chat (2026-12-30)

- **Konteks repo:** `git pull --ff-only origin main` membawa repo ke `fe380eb`; putaran ini tidak menyentuh `android/`, `skills-lock.json`, maupun cabang `wip/0029-verified-absences`. Catatan: deretan commit WA/Blood sebelumnya (`6f98c7b`, `37b52cd`, `6c54f8c`, `4ea2101`, `5852c77`..`fe380eb`) belum tercatat di dokumen progres; entri ini hanya mengklaim hasil yang benar-benar dijalankan pada putaran ini.
- **Blood Lang (compiler v0.0.26 + LLVM/clang 23.1.7):**
  - `blood check` ok; `blood lint` **0 findings** (sebelumnya 1 saran pada `wa_receipt_code` karena 3 parameter `bool`; fungsi dijadikan `priv fn` di `blood/src/wa_contacts.blood` dan tetap dipakai C-ABI `intorma_wa_receipt_code` serta property test).
  - `blood test --engine vm` dan `blood test --engine native --release` sama-sama **45/45 lulus** setelah LLVM dipasang (`winget install LLVM.LLVM`, clang 23.1.7); `blood test --engine vm --fuzz 250 -k property:` 12 properti × 250 = **3.000 kasus lulus**; `blood bench --samples 15 --warmup-ms 100 --min-ms 250` **7 benchmark** (-O3) termasuk `bench_wa_receipt` (`2,25 ns/iter` median, p95 `2,64`).
  - Build: `.wasm` **5.443 B** (`public/wasm/intorma_core.wasm`, SHA-256 `90679E4B...D4CC1`; isi berkas tidak berubah byte karena perubahan `priv` hanya internal), `.dll` **70.656 B**, `.exe` **297.984 B**; README Blood disinkronkan (29 file sumber, 45 tes, 10 ekspor, 12 properti).
  - Bridge `server/lib/blood-wasm.ts` kini juga membungkus `intorma_wa_receipt_code` sebagai `bloodWaReceiptCode()` dengan fallback TS identik `resolveMessageReceipt`; tes paritas di `server/routes/wa.test.ts` menguji seluruh 32 kombinasi `(pending, receipt_status, hasWaId, createdLePeerRead)` dan mewajibkan engine `blood-wasm`.
- **Format teks WhatsApp Web di aplikasi:**
  - Helper murni baru di `src/lib/chat-inbox.ts`: `parseWaFormatting`, `parseWaText`, `stripWaFormatting` — mendukung `*tebal*`, `_miring_`, `~coret~`, ```mono```, format bersarang, penanda tanpa pasangan ditampilkan literal, penjagaan batas kata (`2 * 3 * 4`, `snake_case_name`), serta tautan aman hanya `http://`/`https://`/`www.` (tanda baca akhir & kurung berpasangan dipangkas, tidak ditautkan di dalam mono). `conversationPreview` membersihkan penanda format.
  - `ChatWorkspace.tsx`: komponen `FormattedText` merender segmen sebagai node teks React (`<strong>`, `<em>`, `<s>`, `<code>`, `<a target="_blank" rel="noopener noreferrer">`) **tanpa `dangerouslySetInnerHTML`**; penyorotan pencarian tetap berjalan per segmen; dipakai di gelembung pesan dan modal "Info pesan"; daftar pintasan keyboard menjelaskan penanda format.
- **Gerbang merah yang sudah ada di HEAD diperbaiki:** sebelum perubahan ini `npm test` menjalankan 1.519 tes dengan **5 gagal** di `ChatWorkspace.tsx` (a11y `outline-none` tanpa pengganti fokus; `navigation-guards` menuntut `onError` pratinjau lampiran; `obsidian-geist-v2` menemukan `#f97316`, `bg-white`, radius/bayangan terlarang). Perbaikan kode: 18 input mendapat `focus-visible:ring-2`, warna Audio memakai `--v2-warning-fg`, bayangan memakai token elevasi / arbitrary `[filter:drop-shadow(...)]`, `bg-white/opasitas` diganti `bg-[rgba(255,255,255,...)]`, tipe props `MessageAttachmentCard` dipisah agar penjaga membaca badan fungsi, dan teks pengganti diselaraskan ("Pratinjau tidak tersedia").
- **Tes baru (+4 tes node:test):** 2 tes format teks & tautan di `src/lib/chat-inbox.test.ts`, 1 penjaga render sumber di `src/lib/chat-inbox-ui.test.ts`, 1 paritas Blood di `server/routes/wa.test.ts`; plus 1 property test Blood (total tes Blood 45).
- **Uji mutasi (M419–M424, semuanya menggigit):** M419 linkify `parseWaText` dimatikan; M420 bold `*` diabaikan; M421 pratinjau tidak membersihkan penanda; M422 `FormattedText` tidak memakai `parseWaText`; M423 `bloodWaReceiptCode` mengabaikan `isPending`; M424 Blood `wa_receipt_code` mengembalikan 1 untuk pending (`blood test --engine vm` 43 lulus / 2 gagal pada mutasi). Catatan jujur: percobaan pertama M424 sempat memberi exit 0 palsu karena path executable berisi spasi gagal dijalankan shell; diulang lewat wrapper `.cmd` tanpa spasi dan kegagalan tes Blood benar-benar terlihat. Semua dipulihkan otomatis; `restore-mutations.mjs --check` exit 0.
- **Verifikasi penuh:** `restore-mutations --check` exit 0 → `npm run lint` exit 0 → `npm test` **1.523/1.523 lulus, 0 gagal** (sebelumnya 5 gagal) → `npm run build` exit 0 (`api/index.js` 1.019,27 kB) → `npm run next:build` exit 0. Commit fitur `99acf5c`, commit metadata build `53aa1b2` (`build.commit:"99acf5c7"` di `api/index.js`).
- **Deploy:** di-push ke `main` (`fe380eb..3ea4a83`); `GET https://in-torma.vercel.app/api/health?cb=...` (GET-only) setelah deploy melaporkan `ok:true`, `db:"postgres"`, `gateways.midtrans:true` (`midtransEnv:"production"`), `wa:true` (`gowa`), `drive:true`, `build.commit:"3ea4a83b"`, `builtAt:"2026-12-30T13:00:04.093Z"`, `mode:"production"`. Addendum dokumentasi ini di-push setelahnya dan hanya mengubah dokumen.
- **Belum terbukti / batasan jujur:**
  - **Paritas WhatsApp Web belum 100%.** Yang ditambahkan putaran ini baru format teks + tautan aman; fitur WA Web yang belum ada antara lain pemisah belum dibaca (unread divider), blokir/laporkan kontak, ekspor obrolan, grup/komunitas/channel/broadcast, mention, pesan hilang sementara (disappearing), dan lihat sekali. Fitur WA yang sudah ada dari stream sebelumnya (inbox, balasan, media, stiker, Snap, polling, dll.) tidak diverifikasi ulang di browser nyata pada putaran ini.
  - Render `FormattedText` hanya diuji lewat tes unit murni, penjaga sumber, build, dan mutasi; **belum dibuka/diklik di browser** (tidak ada tangkapan layar/console bersih untuk bubble berformat di 320–1280px).
  - `bloodWaReceiptCode` belum dipanggil di jalur runtime (`applyWaReceipt` masih berbasis status string `sent/delivered/read`); ia tersedia sebagai bridge teruji paritas, bukan pengganti `resolveMessageReceipt` klien. Bukti build native/wasm berasal dari mesin Windows lokal dengan LLVM 23.1.7, belum di CI.
  - Parser format mengikuti aturan konservatif (batas kata, tanpa parsing mention/emoji khusus); bisa berbeda di kasus tepi dari aplikasi WhatsApp resmi.
  - Verifikasi produksi hanya `GET /api/health` (GET-only); tidak ada sesi admin atau mutasi data di produksi.

---

## Migrasi Desain Obsidian Geist Nyx v2 (OpenCode Console Dark) (2026-12-29)

- **Cakupan & perubahan utama (commit fitur `9ea728a`, 124 berkas, +2164/−1154):**
  - **Token & CSS v2 dark-only** di `src/index.css` dan `app/globals.css`: blok `:root` dan `html.dark` identik dengan token kanonik skill v2 (`#080808` → `#111111` → `#1a1a1a` → `#232323` → `#2f2f2f`, hairline 0.5px, radius `2/4/6/8px`, 5 elevasi, easing `--ease-out-console`/`--ease-drawer`, font sans/mono, semantik `--v2-success/warning/danger/info-*` WCAG AA). Legacy mapping dipertahankan (`--accent:#dbdbdb`, `--on-accent:#161616`, `--danger:#f17471`, dst.) dan seluruh kelas reusable `.oc-card/.oc-input/.oc-btn-*/.oc-tag/.oc-switch-*` dibungkus `@layer components`.
  - **Aturan wajib:** `::selection { background-color: var(--v2-bg-accent); color: #ffffff; }`, `:focus-visible { outline: 2px solid var(--v2-border-focus); outline-offset: 2px; border-radius: 4px; }`, scrollbar tersembunyi, `prefers-reduced-motion`, tanpa aksen jingga v1 (`#fe500d`/`#f97316`/`#ea580c`/`#c2410c`) dan tanpa `rounded-bl-none`/radius asimetris/`rounded-xl|2xl|3xl`/bayangan berat di chrome UI. Tombol primer netral `#dbdbdb`/`#eeeeee` dengan teks `#161616`; Royal Blue `#3b5cf6` hanya fokus/seleksi/kartu aksi bertumpuk.
  - **Dark-only:** `public/theme-init.js` selalu menambah kelas `dark`, `themeColor:'#080808'`, `colorScheme:'dark'`, `index.html` + manifest Vite `#080808`; toggle tema dihapus dari `Header`, `Footer`, `AdminShell`, `CommandPalette`, dan `router.tsx` (toggle kenyamanan Footer dipertahankan).
  - **Logo resmi:** `BrandLogo` memakai `/int.svg` (default/`dark`) dan `/int-dark.svg` (`light`) dengan rasio viewBox `11811:2545`; `NextShell` dan `NextAdminShell` memakai wordmark `/int.svg` dengan `width`/`height` intrinsik eksplisit (bukan placeholder teks `in.torma`), monogram `/icon.svg` di rail sempit/seluler dan favicon; halaman auth memakai wordmark horizontal.
  - **Komponen signature:** `StackedActionCard` Royal Blue `#3b5cf6` (strip atas `#283c82`/90, `rounded-[8px]`, `p-5`, bayangan `0 12px 32px -10px rgba(59,92,246,0.45), inset 0 1px 0 rgba(255,255,255,0.22)`) dipakai satu kali di `HomePage.tsx` bagian "Fokus hari ini" (`AppLink` 3 aksi, masing-masing `min-h-11`); `CrownRosette` 10 kelopak emas `#d9b44a`/`#6e5718` (`aria-hidden`) menimpa kiri-atas avatar workspace `AdminShell` (`-left-1.5 -top-1.5 size-[18px]`).
  - **Shell v2:** `AdminShell` luar `flex min-h-dvh bg-[#080808] md:gap-2 md:p-2`, sidebar datar `w-[208px]`/rail `w-10`, panel utama `bg-[#111111]` berbingkai `md:rounded-[6px] md:border-[0.5px] md:border-[var(--v2-border-muted)]`, header sticky 48px; `Header` publik sticky 48px `#080808`; `Footer`/`MobileBottomNav` datar `#080808`; `NextShell`/`NextAdminShell` memakai token/radius v2. `NextAdminShell` sengaja mempertahankan tata letak lama yang dipatok tes (`shell grid gap-6 py-6 md:grid-cols-[220px_1fr]`, `aside flex min-w-0 flex-col gap-2`).
  - **Konservasi karya/cetak:** berkas mockup produk, engine desain, sampel warna di `AdminCoreEnginePage`, QR putih, pelat logo bank, dan CSS cetak tetap dikecualikan dari pembersihan jingga/palet (allowlist terdokumentasi di tes penjaga); migrasi massal 94 berkas / 615 penggantian dilanjutkan perbaikan manual 0 sisa kelas `dark:`/`rounded-bl-none`/spasi ganda.
  - **Temuan browser yang diperbaiki:** form pencarian `app/page.tsx` (Next home) meluber 9px di 320px → input diberi `min-w-0` dan tombol `shrink-0`; tautan aksi `StackedActionCard` semula 31,5px → `min-h-11` (44px).
- **Tes penjaga baru (`src/lib/obsidian-geist-v2.test.ts`, 16 tes):** blok token v2 identik di kedua CSS, kontras semantik WCAG AA, aturan `::selection`/`:focus-visible`/scrollbar/`prefers-reduced-motion`/`@layer components` + `.oc-*`, transisi `.oc-btn` 4 properti 150ms, scan jingga di luar pengecualian, scan `dark:`/radius asimetris/radius besar/bayangan berat, variabel CSS tak terdefinisi, allowlist `bg-white`, logo resmi + dimensi intrinsik + tanpa placeholder `in`, spesifikasi & batas 1 per halaman `StackedActionCard` + target 44px, `CrownRosette` + posisi overlay, shell AdminShell (luar/sidebar/panel/header 48px), form pencarian Next home anti-overflow 320px, dan dark-only `theme-init` tanpa `onaccent`.
- **Uji mutasi (setelah commit `9ea728a`):** 30 spesifikasi `MUTASI-M389`–`MUTASI-M418` dijalankan dengan `scripts/recovery/run-mutation.mjs <spec> -- node --import tsx --test src/lib/obsidian-geist-v2.test.ts`. Hasil akhir **30/30 menggigit, exit 0, otomatis pulih**; `node scripts/recovery/restore-mutations.mjs --check` exit 0 ("tidak ada sisa mutasi"). Cakupan: M389–M396 token/reset wajib CSS (`--v2-bg-base`, `--v2-text-base`, warna `::selection`, `:focus-visible`, scrollbar, `.oc-btn-primary`, `.oc-btn`, `.oc-card`), M397–M400 `StackedActionCard`/penggunaan di HomePage/rosette emas & overlay, M401–M405 `BrandLogo`/rasio & placeholder NextShell/token & fokus Next, M406–M410 `Button` (jingga, `rounded-bl-none`, `var(--text)`, `bg-white`) & Footer `dark:`, M411 `theme-init`, M412–M415 shell/header/ikon NextAdminShell, M416 durasi motion `.oc-btn`, M417 `min-w-0` form pencarian Next, M418 `min-h-11` tautan `StackedActionCard`. Putaran pertama menemukan 3 mutasi belum menggigit (M391 `::selection` tertipu `textarea::selection`, M395/M416 transisi `.oc-btn` tertipu aturan motion lain); penjaga diperketat dengan regex batas selektor + ekstraksi blok `.oc-btn` dan kesetaraan deklarasi ternormalisasi, lalu seluruh 30 mutasi diulang dan menggigit.
- **Verifikasi browser nyata (Chromium headless/CDP lokal):** server produksi terisolasi SPA `tsx server.ts` (`127.0.0.1:5299`, `dist/`) dan Next `next start` (`127.0.0.1:3455`), `INTORMA_DATA_DIR` sementara terpisah, `DATABASE_URL=''`, `INTORMA_ALLOW_EPHEMERAL_STORE=1`, `ADMIN_SECRET`/`ADMIN_PASSWORD` lokal sementara yang sudah dibersihkan, login admin lewat `POST /api/admin/login` + token di `sessionStorage`. **10 skenario** (`/` dan `/admin` untuk SPA & Next pada 320/390/1280px; 12 tangkapan layar termasuk 2 interaksi seleksi/fokus): setelah perbaikan **overflow horizontal 0 di semua skenario** (`scrollWidth === clientWidth`), 0 `console.error`, 0 exception, 0 respons/gagal jaringan.
- **Bukti terukur di browser:** kelas `dark` selalu aktif; `body` `rgb(17,17,17)` / teks `rgb(250,250,250)` / `13px`; `::selection` terhitung `rgb(59,92,246)` teks `rgb(255,255,255)`; `:focus-visible` terhitung `outline-style: solid`, lebar `2px`, warna `rgb(162,188,255)`/`rgb(189,207,253)`, offset `2px`–`3px`; aturan `@layer components` dan `prefers-reduced-motion` ada di kedua bundle. `StackedActionCard` SPA home: latar `rgb(59,92,246)`, radius `8px`, strip atas `oklab(... / 0.9)`, 3 aksi, tautan ≥44px. Rosette SPA admin desktop `18×18` `position:absolute` `-left-1.5 -top-1.5` pada tombol ganti workspace (tersembunyi di 390px karena avatar ada di drawer tertutup). Shell SPA admin desktop: luar `rgb(8,8,8)`, panel `rgb(17,17,17)`, border `1px rgba(255,255,255,0.067)` (dari 0.5px), radius `6px`, sidebar `208px` `rgb(8,8,8)`, header `48px`. Next admin: tata letak lama dipertahankan (sidebar 220px / drawer), `/icon.svg` `28×28` di 390px dan `/int.svg` `93×20` di 1280px, header `49px` (`h-12` + border 1px).
- **Verifikasi penuh:** `restore-mutations --check` exit 0 → `npm run lint` exit 0 → `npm test` **1.478/1.478 lulus, 0 gagal** (16 tes penjaga v2) → `npm run build` exit 0 (`api/index.js` 855,22 kB) → `npm run next:build` exit 0. `api/index.js` hasil build pasca-amend menyematkan `build.commit:"9ea728a0"`; berkas `android/` dan `skills-lock.json` tidak di-stage; cabang `wip/0029-verified-absences` (`0ed9d46`) tidak disentuh.
- **Deploy:** belum di-push pada commit dokumentasi ini; commit fitur + metadata build API + dokumen akan di-push ke `main`, lalu diverifikasi `GET https://in-torma.vercel.app/api/health` (GET-only).
- **Belum terbukti / batasan jujur:**
  - Verifikasi browser hanya Chromium headless lokal dengan data sementara (bukan WebKit/Firefox, perangkat sentuh nyata, atau pembaca layar); SPA admin 320px dan Next admin 320px tidak masuk skenario, dan Next home tidak merender `StackedActionCard`.
  - `NextAdminShell` belum memakai shell berbingkai penuh/rosette seperti `AdminShell` karena markup-nya dipatok tes; Next juga belum punya kartu aksi Royal Blue.
  - Audit koordinat target sentuh menemukan kontrol padat pra-ada yang masih <44px: SPA home input/Cari 36px, tombol "Mulai pesan" 40px, tab pratinjau 32px; SPA admin chip filter/aksi tabel 25–40px; Next footer link 16px; Next admin kontrol padat 13–42px. Tautan baru `StackedActionCard` sudah 44px dan `touch-target-44.test.ts` tetap lulus sesuai cakupannya, tetapi kontrol padat lama itu tidak diubah pada putaran ini.
  - `AdminCoreEnginePage` sengaja masih memuat nilai sampel jingga `#f97316` sebagai data gamut warna produk; output cetak/ekspor dan berkas mockup tidak diverifikasi ulang secara visual.
  - Verifikasi produksi hanya `GET /api/health`; tidak ada sesi admin atau mutasi data di produksi. `StackedActionCard` berada di bagian CTA penutup "Fokus hari ini", bukan viewport pertama hero.

---

## Parity Form HR di Halaman Next `/admin/hr`: Cuti, Koreksi Absensi, Jadwal Khusus, Revisi Gaji, Penyesuaian Payroll, Reopen (2026-12-28)

- **Celah yang ditutup:**
  - `app/admin/hr/page.tsx` sebelumnya hanya punya tambah karyawan, clock-in/out cepat, lembur, preview payroll, dan kunci periode. Snapshot `/api/admin/ops/hr` sudah mengirim `attendanceAdjustments`, `leaveRequests`, `leaveBalances`, `workSchedules`, `salaryRevisions`, dan `payrollAdjustments`, tetapi halaman Next belum menampilkan/memakai form-nya.
  - `app/api/admin/ops/hr/actions/route.ts` belum punya aksi `leave_request` dan `attendance_adjustment`; enum event absensi hanya `clock_in`/`clock_out` sehingga `break_start`/`break_end` ditolak 400.
- **Perubahan UI (`app/admin/hr/page.tsx`):**
  - Tipe `HrSnapshot` diperluas memakai tipe record resmi dari `server/lib/ops-store.ts`; periodisasi daftar penyesuaian mengikuti bulan terpilih.
  - Form cuti: saldo cuti tahunan (jatah/carryover/catatan), pengajuan cuti (4 tipe, tanggal, jumlah hari, alasan), daftar cuti + tombol Setujui/Tolak hanya untuk status `pending` dengan catatan keputusan; `maxLength` disamakan dengan schema aksi (`alasan 300`, `catatan 200`).
  - Kartu absensi: event masuk/istirahat mulai/istirahat selesai/pulang + catatan; form pengajuan koreksi absensi (waktu lokal → ISO, alasan min 5) dan daftar koreksi dengan tombol Setujui/Tolak hanya untuk `pending`.
  - Jadwal kerja khusus per karyawan (jam masuk/pulang, istirahat, toleransi telat) dengan prefill dari override saat karyawan dipilih dan tombol "Pakai Jadwal Global"; form memakai `employee_schedule`/`employee_schedule_clear`.
  - Revisi gaji: pilih karyawan → prefill dari revisi efektif terbaru atau data master, simpan, daftar revisi, tombol hapus; penyesuaian payroll per periode dengan 10 jenis, nominal, catatan, daftar periode terpilih, tombol hapus.
  - Payroll: input alasan reopen dan tombol "Reopen Beralasan" mengirim `REOPENED_WITH_APPROVAL`; seluruh tombol/kontrol `min-h-11` (≥44px) dan grid form memakai `grid-cols-1` di layar sempit.
- **Perubahan aksi Next (`app/api/admin/ops/hr/actions/route.ts`):**
  - Schema `attendance` kini menerima `break_start`/`break_end`; `attendance_adjustment` memvalidasi karyawan, event type, `adjustedEventAt` yang dapat di-parse, dan alasan 5–300 karakter (handler memanggil `opsRepo.requestAttendanceAdjustment`); `leave_request` memvalidasi tipe cuti, tanggal `YYYY-MM-DD`, jumlah hari 1–90, alasan ≤300 (handler memanggil `opsRepo.createLeaveRequest`).
  - Otorisasi: aksi cuti/koreksi/schedule/revisi gaji absensi memakai `hr:manage`; status payroll/lembur tetap `payroll:approve`; penyesuaian dan preview payroll tetap `payroll:manage`/`payroll:approve`. Respons pembuatan 201.
- **Tes baru (+4, total 1.456):** `src/lib/next-hr-parity-ui.test.ts` — (1) snapshot memuat seluruh koleksi & filter periode; (2) form/aksi cuti, koreksi absensi, jadwal, revisi gaji, penyesuaian, reopen + guard `pending` + payload; (3) target sentuh ≥44px (tanpa `min-h-9`/`min-h-10`) dan grid `grid-cols-1`; (4) schema & pemanggilan repo pada actions Next dengan `hr:manage` + status 201.
- **Uji mutasi:** M359–M388 (30 mutasi: 18 pada halaman Next, 12 pada actions route) semuanya menggigit — termasuk guard pending, catatan keputusan, filter periode, prefill, target sentuh, enum break/unpaid, validasi tanggal/alasan/hari, izin, status 201, dan payload repo. `restore-mutations --check` bersih.
- **Verifikasi browser nyata (Chromium/CDP lokal, server Next produksi terisolasi):** port `3433`, `INTORMA_DATA_DIR` sementara, `DATABASE_URL=''`, `INTORMA_ALLOW_EPHEMERAL_STORE=1`, `ADMIN_SECRET`/`ADMIN_PASSWORD` khusus lokal yang sudah dibersihkan. Dua karyawan sintetis (`EMP-VERIFY-1` Rp4.000.000, `EMP-VERIFY-2` Rp5.000.000). Terbukti lewat klik UI nyata (bukan panggilan API langsung): saldo cuti 12+2 → sisa 14; ajukan cuti 2 hari `2026-12-29..30` → Setujui + catatan "Disetujui atasan" → saldo terpakai 2/sisa 12; event `break_start` tercatat; ajukan koreksi `clock_in` `2026-12-28T08:15` → Setujui → event `clock_in` baru muncul; jadwal khusus 09:00–18:00/60/15 tersimpan, prefill saat pilih ulang karyawan, lalu "Pakai Jadwal Global" menghapus override; revisi gaji Rp4.500.000/250.000/50.000 efektif `2026-12-01` tersimpan, prefill, tampil, lalu terhapus; penyesuaian bonus Rp300.000 periode `2026-12` tersimpan di daftar periode lalu terhapus; preview → kunci (`LOCKED`) → reopen beralasan (`REOPENED_WITH_APPROVAL`, alasan "Koreksi data lembur" tersimpan). Validasi runtime actions: tanpa token 401; alasan koreksi <5, tanggal koreksi tidak valid, cuti 91 hari, tipe cuti asing, event absensi asing semuanya 400.
- **Pengukuran layout 1280/768/390/320px:** `document.documentElement.scrollWidth === clientWidth` (1265/753/375/305); 64 kontrol dalam `main` (tombol, combobox, input non-checkbox, summary, tautan) semuanya target efektif ≥44px (termasuk `comfort-target` Select +4px); 0 exception runtime, 0 `console.error`, 0 respons HTTP ≥400 selain probe `/favicon.ico`.
- **Verifikasi penuh:** `restore-mutations --check` exit 0 → `npm run lint` exit 0 → `npm test` **1.456/1.456 lulus, 0 gagal** → `npm run build` exit 0 (`api/index.js` 855,27 kB) → `npm run next:build` exit 0. Commit: `1301b9b` (fitur), `e23f4ce` (batas panjang catatan + tes), `ec86611` (perketat asersi payload), `52e799e` (metadata build API).
- **Deploy:** belum di-push pada commit dokumentasi ini; akan diverifikasi lewat `GET /api/health` setelah push.
- **Belum terbukti:** verifikasi browser hanya Chromium headless lokal dengan data sintetis 2 karyawan, bukan produksi/perangkat nyata/WebKit/Firefox; jalur tolak (`REJECTED`) cuti dan koreksi, event `break_end`, serta tombol Clock-in/Clock-out baris hanya diuji lewat tes sumber + mutasi, belum diklik di browser; daftar saldo cuti di UI hanya menampilkan tahun berjalan (tahun lain bisa disimpan lewat form tetapi tidak tampil sampai tahun berjalan); snapshot HR dari `getHrSnapshot()` masih memotong `attendanceEvents`/`attendanceAdjustments`/`leaveRequests`/`overtimeRequests` ke 100 baris terbaru sehingga item `pending` lama bisa tidak terlihat di UI; aksi payroll hanya diuji dengan role OWNER, belum dengan role divisi terbatas; tidak ada perubahan skema DB.

---

## Parity Halaman Next HR: Rincian Preview Payroll + Rekap Kehadiran, Perbaikan Overflow 320–390px (2026-12-28)

- **Celah yang ditutup:**
  - `app/admin/hr/page.tsx` belum menampilkan rincian baris preview payroll (`snapshot_json.rows`) maupun `attendanceSummary`; anomali dipotong 4 baris; tombol Clock-in/Clock-out/Approve masih `min-h-9` (36px, di bawah 44px).
  - Verifikasi Chromium/CDP menemukan dua overflow horizontal nyata: shell admin Next (`app/_components/NextAdminShell.tsx`) melebar 5.144px pada 390px karena `<aside>` di grid `.shell` tanpa `min-w-0` sementara 50 tautan nav `shrink-0`; halaman `/admin/hr` melebar 353px pada 320px karena grid base tanpa `grid-cols-1` memakai track auto dan Select berisi nama karyawan panjang memaksa lebar.
- **Perubahan UI:**
  - `app/admin/hr/page.tsx`: total Bruto/Potongan/Beban; `<details>` "Rincian N karyawan" berisi Bruto/Potongan/THP per karyawan dan baris `Kehadiran: hadir ... · telat ... · pulang awal ... · kerja bersih ...` + penanda belum absen pulang; guard `{r.attendanceSummary && (...)}` agar snapshot periode lama tidak membuat halaman crash; seluruh anomali ditampilkan (tanpa `slice(0, 4)`); tombol Clock-in/Clock-out/Approve menjadi `inline-flex min-h-11`; form karyawan, grid lembur, dan grid payroll mendapat `grid-cols-1` (`minmax(0,1fr)`) di layar sempit.
  - `app/_components/NextAdminShell.tsx`: `<aside>` diberi `min-w-0`; halaman mengikuti lebar viewport di 320–390px dan menu nav tetap dapat digeser horizontal (`overflow-x-auto`).
- **Tes baru (+4, total 1.452):**
  - `src/lib/hr-payroll-ui.test.ts` (+3 tes): halaman Next menampilkan rincian baris payroll + rekap kehadiran + guard `attendanceSummary` + total Bruto dan anomali tanpa potongan; target sentuh 44px (Clock-in/Clock-out/Approve, tanpa `min-h-9`); tiga grid base wajib `grid-cols-1`.
  - `src/lib/next-admin-shell-layout.test.ts` (+1 tes): grid shell, `<aside>` `min-w-0`, `<main>` `min-w-0`, dan `<nav>` `overflow-x-auto`.
- **Uji browser nyata (Chromium/CDP lokal):** server Next produksi lokal terisolasi `127.0.0.1:3411` (`INTORMA_DATA_DIR` sementara, `INTORMA_ALLOW_EPHEMERAL_STORE=1`, `DATABASE_URL=''`, `ADMIN_SECRET`/`ADMIN_PASSWORD` khusus lokal yang tidak dipakai di produksi dan sudah dibersihkan). Alur: login API → buat karyawan `EMP-VERIFY-1` (Rp4.000.000) → `clock_in` + `clock_out` lewat route aksi Next → `payroll_preview` periode `2026-12` → buka `/admin/hr` dengan token sesi browser → klik "Rincian 1 karyawan". Terbukti: `details.open=true`, teks total `Bruto Rp4.000.000 · Potongan Rp0 · Beban Rp4.000.000`, teks baris `Kehadiran: hadir 1 hari · telat 1 hari (741 mnt) · pulang awal 0 hari (0 mnt) · kerja bersih 0j 0m`. Pengukuran 1280/768/390/320px: `scrollWidth === clientWidth` (1265/753/375/305), 12 `main button, main summary` semuanya target efektif ≥44px (`small=[]`; Select `comfort-target` 42px + `::before` 2px tiap sisi = 46px). Satu-satunya entri error jaringan adalah probe otomatis `/favicon.ico` 404 (`/icon.svg` 200); 0 error aplikasi di console.
- **Uji mutasi:** M345–M352 (8 mutasi halaman Next: label rincian, label hadir, penanda belum absen pulang, potongan anomali 4 baris, Clock-in 36px, Approve 36px, label Bruto, guard `attendanceSummary`) dan M353–M358 (6 mutasi layout: `min-w-0` aside, `min-w-0` main, `overflow-x-auto` nav, tiga `grid-cols-1`) semuanya menggigit. `restore-mutations --check` bersih.
- **Verifikasi penuh:** `restore-mutations --check` exit 0 → `npm run lint` exit 0 → `npm test` **1.452/1.452 lulus, 0 gagal** → `npm run build` exit 0 (`api/index.js` 855,27 kB) → `npm run next:build` exit 0.
- **Deploy:** di-push ke `main` (`2a9c317..75d7894`); `GET https://in-torma.vercel.app/api/health` setelah deploy melaporkan `ok:true`, `db:"postgres"`, gateway midtrans/wa(gowa)/drive `true`, `build.commit:"75d78945"`, `builtAt:"2026-12-28T13:26:28.830Z"`.
- **Belum terbukti:** halaman Next `/admin/hr` masih belum memiliki form cuti, jadwal khusus, koreksi absensi, revisi gaji, dan penyesuaian payroll (baru ada di SPA `/admin/hr` + route aksi Next); `attendanceSummary` hanya tampil pada periode yang preview-nya dihitung setelah fitur (snapshot lama tidak memilikinya); uji browser hanya Chromium headless lokal dengan data sintetis satu karyawan dan belum mencakup WebKit/Firefox maupun perangkat sentuh nyata; angka telat 741 menit berasal dari clock-in pukul 20.xx WIB, bukan jam kerja normal; `/favicon.ico` masih 404; verifikasi produksi hanya `GET /api/health` (belum menguji data HR nyata di produksi).

---

## Fitur: Rekap Absensi di Preview Payroll + Sumber Data per Periode (2026-12-28)

- **Celah yang ditutup:**
  - `generatePayrollPreview()` membaca `getHrSnapshot()` yang memotong `attendanceEvents`/`overtimeRequests`/`leaveRequests` ke 100 baris terbaru (JSON `.slice(0, 100)`, SQL `limit 100`). Periode lama atau data dengan >100 entri bulan berikutnya bisa kehilangan lembur/cuti sehingga upah salah hitung.
  - Event absensi (`clock_in`/`clock_out`/`break_start`/`break_end`) belum pernah dibaca oleh preview payroll.
  - `requestAttendanceAdjustment()` menerima `original_event_id` apa pun tanpa memeriksa kepemilikan karyawan (JSON maupun SQL).
- **Fungsi murni baru (`src/lib/attendance-recap.ts`):**
  - `summarizeAttendancePeriod()` mengelompokkan event per tanggal kalender WIB (UTC+7) dan per karyawan/periode, menggugurkan event asli bila ada koreksi `approved` dengan `original_event_id` yang cocok, lalu menghitung `presentDays`, `lateDays`, `lateMinutes`, `earlyLeaveDays`, `earlyLeaveMinutes`, `missingClockOutDays`, `breakMinutes`, dan `netWorkMinutes` (jam bersih = pulang terakhir − masuk pertama − istirahat; hari tanpa `clock_out` tidak menambah jam kerja).
  - `lateDays` hanya menghitung keterlambatan di atas `lateToleranceMinutes`; `lateMinutes` tetap mencatat total menit terlambat. Timestamp tidak valid diabaikan.
- **Store (`server/lib/ops-store.ts`):**
  - `loadPayrollPeriodSources(periodKey)` memuat absensi, koreksi `approved` atas event periode itu, lembur (`work_date`), dan cuti (`start_date`) yang dibatasi ke periode berjalan (batas hari WIB di SQL, `wibDateOf` di JSON), sehingga tidak terpotong 100 baris terbaru. Snapshot HR tetap dipakai untuk daftar karyawan, revisi gaji, dan penyesuaian payroll.
  - `generatePayrollPreview()` memakai sumber per periode untuk lembur, cuti, dan rekap absensi; setiap baris preview mendapat `attendanceSummary` dan anomali `terlambat ...`, `pulang lebih awal ...`, serta `belum absen pulang ...`. Nominal upah tidak diubah (rekap bersifat informatif).
  - Jadwal kerja per karyawan diambil dari `workSchedules` snapshot lewat `applyEmployeeScheduleOverride()` (tanpa query N+1); `resolveWorkSchedule()` memakai helper yang sama.
  - `requestAttendanceAdjustment()` menormalkan `originalEventId` kosong menjadi `null` dan menolak 404 bila ID itu tidak ada atau milik karyawan lain (JSON dan SQL).
- **UI (`src/pages/admin/AdminHrPage.tsx`, tab Payroll):** rincian tiap baris payroll kini menampilkan `Kehadiran: hadir X hari · telat Y hari (N mnt) · pulang awal ... · kerja bersih Xj Ym` dan penanda `... hari belum absen pulang` bila ada.
- **Tes baru:**
  - `src/lib/attendance-recap.test.ts` (6 tes): batas tanggal WIB, hari hadir/telat/pulang awal/istirahat/jam bersih, toleransi telat, hari tanpa clock_out, koreksi disetujui vs ditolak, pemisahan karyawan/periode dan timestamp tidak valid.
  - `server/payroll-attendance.test.ts` (3 tes): API JSON (rekap absensi + koreksi disetujui di preview, lembur & absensi Maret tetap terbaca setelah >100 event/lembur April, `originalEventId` karyawan lain ditolak 404 tanpa menyimpan koreksi); PGlite dengan seluruh migrasi (query periode SQL, >100 baris April, lembur & cuti unpaid Maret tetap dihitung, jadwal khusus 09:00–18:00 dipakai rekap, `originalEventId` hantu 404).
  - `src/lib/hr-payroll-ui.test.ts` (+1 tes): penjaga tampilan rekap kehadiran per baris payroll.
- **Uji mutasi:** M328–M344 (17 mutasi) semuanya menggigit. Catatan jujur: percobaan pertama M336 hanya mengganti `paidLeaveDays` dan **tidak menggigit** karena `calculatePayrollItem()` tidak memakai `paidLeaveDays`; M336 diperluas ke `unpaidDays` (yang memengaruhi potongan cuti unpaid) lalu menggigit. `restore-mutations --check` bersih.
- **Verifikasi penuh:** `restore-mutations --check` exit 0 → `npm run lint` exit 0 → `npm test` **1.448/1.448 lulus, 0 gagal** → `npm run build` exit 0 (`api/index.js` 855,27 kB) → `npm run next:build` exit 0.
- **Deploy:** di-push ke `main` (`b41ce1a..dbda00f`); `GET https://in-torma.vercel.app/api/health` setelah deploy melaporkan `ok:true`, `db:"postgres"`, gateway midtrans/wa(gowa)/drive `true`, `build.commit:"dbda00f9"`, `builtAt:"2026-12-28T13:01:44.951Z"`.
- **Belum terbukti:** rekap memakai jadwal kerja yang aktif saat preview dihitung (riwayat perubahan jadwal per tanggal belum disimpan), jadi mengubah jadwal dapat mengubah rekap periode lampau; shift lintas hari belum didukung di rekap (dikelompokkan per hari kalender WIB); cuti yang mulai di periode lain tetapi beririsan dengan periode ini tidak dihitung (filter `start_date`, sama seperti perilaku sebelumnya); rekap tidak memotong upah (tidak ada sanksi telat/pulang awal); payroll period lama yang tersimpan sebelum fitur tidak memiliki `attendanceSummary`; belum diuji browser nyata/matriks lebar 320–1280px untuk tampilan rekap di `AdminHrPage`; halaman Next.js `app/admin/hr/page.tsx` belum menampilkan rekap absensi; belum diuji pada database produksi nyata (verifikasi produksi hanya `GET /api/health`).

---

## Fitur & Skema `0028`: Revisi Gaji Berkala per Karyawan (2026-12-28)

- **Celah yang ditutup:** gaji pokok dan tunjangan karyawan hanya bisa diubah dengan menimpa data master `employees`, tanpa tanggal efektif dan tanpa riwayat; satu perubahan langsung memengaruhi semua periode.
- **Skema baru (`db/migrations/0028-employee-salary-revisions.sql` + `.down.sql`):** tabel aditif `employee_salary_revisions` (PK `id`, `employee_id` FK `employees`, `effective_date date`, `basic_salary bigint` check 1–1.000.000.000, `fixed_allowances` dan `non_fixed_allowances` check 0–500.000.000, `reason`, `created_by`, `created_at`, `updated_by`, `updated_at`, unik `(employee_id, effective_date)`), indeks `idx_employee_salary_revisions_emp_date (employee_id, effective_date desc)`. `ensureOpsSchema()` di `server/lib/ops-store.ts` membuat tabel/indeks yang sama. Rollback `.down.sql` menolak bila masih ada revisi, lalu menghapus tabel bila kosong.
- **Store (`server/lib/ops-store.ts`):**
  - `SalaryRevisionRecord`; `getHrSnapshot()` mengembalikan `salaryRevisions` di jalur JSON dan SQL (urut karyawan lalu tanggal efektif terbaru).
  - `setSalaryRevision()`: validasi tanggal kalender nyata (`isValidIsoDate`) dan rentang 2000–2100, nominal bilangan bulat dalam batas, alasan dibersihkan `sanitizeText`; karyawan hantu 404; upsert per `(employee_id, effective_date)` (JSON & SQL `on conflict do update`) mempertahankan `id` dan `created_at`; audit `SALARY_REVISION_SET`.
  - `clearSalaryRevision()`: id tak dikenal 404; hapus baris di JSON/SQL; audit `SALARY_REVISION_DELETED`.
  - `generatePayrollPreview()` memilih revisi terbaru per karyawan dengan `effective_date <= ${periodKey}-28` (tanggal acuan periode) dan memakainya untuk cek UMK, dasar lembur, serta `calculatePayrollItem` (gaji pokok, tunjangan tetap, tunjangan tidak tetap); bila tidak ada revisi memakai data master. Baris preview mencatat `salaryRevisionId` dan `salaryEffectiveDate` (`null` bila memakai master). Revisi tidak mengubah tabel `employees`.
- **Route & aksi Next:** `PUT /api/admin/ops/hr/salary-revisions` dan `DELETE /api/admin/ops/hr/salary-revisions/:id` (`hr:manage`) di `server/routes/ops.ts`; aksi Next `salary_revision` dan `salary_revision_clear` di `app/api/admin/ops/hr/actions/route.ts`.
- **UI (`src/pages/admin/AdminHrPage.tsx`, tab Karyawan):** form "Revisi Gaji Karyawan" (pilih karyawan dengan prefill gaji master/revisi terakhir, tanggal efektif, gaji pokok, tunjangan tetap, tunjangan tidak tetap, alasan; upsert), daftar revisi, dan tombol Hapus (44px, `DELETE` tanpa body).
- **Tes baru:**
  - `server/salary-revisions.test.ts`: migrasi 0028 idempoten, check nominal/FK/unique, rollback ditolak saat berisi lalu sukses setelah kosong; API JSON (validasi 400 tanggal/nominal/alasan, karyawan hantu 404, RBAC PRODUCTION 403, upsert mempertahankan id, preview Desember 2026 memakai master, Januari 2027 memakai revisi 15 Jan hanya untuk karyawan terkait, revisi 29 Jan belum berlaku di Januari tapi berlaku Februari, hapus revisi mengembalikan Januari ke master); PGlite dengan seluruh migrasi (validasi, upsert SQL, snapshot, preview, hapus).
  - `src/lib/hr-salary-ui.test.ts`: penjaga sumber UI dan aksi Next/route Express.
- **Uji browser nyata (Chromium/CDP lokal):** server produksi lokal terisolasi (`127.0.0.1:3410`, `INTORMA_DATA_DIR` direktori sementara, `INTORMA_ALLOW_EPHEMERAL_STORE=1`, `DATABASE_URL=''`, build `dist` + API lokal) — bukan data produksi. Alur di `/admin/hr`: (1) tab Karyawan, simpan revisi gaji `Rp6.500.000` efektif 2026-12-28 → notice muncul, API `salaryRevisions` berisi 1 baris, klik tombol **Hapus revisi gaji** → baris hilang, pesan "Belum ada revisi gaji" muncul, API `salaryRevisions: []`, 0 error console; (2) tab Payroll, simpan penyesuaian Bonus Rp750.000 periode 2026-12 → daftar "1 baris", klik **Hapus** → daftar "0 baris", pesan "Belum ada penyesuaian untuk periode 2026-12.", API `payrollAdjustments: []`, 0 error console.
- **Uji mutasi:** M303–M327 (25 mutasi) semuanya menggigit (M322 izin aksi Next dan M325 method DELETE tombol hapus awalnya lolos karena irisan penjaga terlalu longgar; penjaga diperketat di `07382f0` lalu keduanya menggigit); `restore-mutations --check` bersih.
- **Verifikasi penuh:** `restore-mutations --check` exit 0 · `npm run lint` exit 0 · `npm test` **1.438/1.438 lulus, 0 gagal** · `npm run build` exit 0 (`api/index.js` 846,77 kB) · `npm run next:build` exit 0.
- **Belum terbukti:** halaman Next.js `app/admin/hr/page.tsx` belum menampilkan form revisi gaji (baru SPA + route aksi Next); revisi tidak mengubah data master karyawan sehingga gaji master di daftar karyawan tetap nilai lama; tanggal acuan periode dibakukan ke tanggal 28 sehingga revisi efektif tanggal 29–31 baru berlaku di periode berikutnya; preview payroll tetap belum membaca event absensi; migrasi 0028 belum dijalankan manual di database staging/produksi; uji browser hanya pada lebar 800px (bukan matriks 320–1280px) dan belum menguji tampilan error jaringan/409.

---

## Fitur & Skema `0027`: Penyesuaian Payroll per Karyawan & Periode (2026-12-28)

- **Celah yang ditutup:** mesin payroll (`calculatePayrollItem`) sudah menerima bonus, komisi, pendapatan lain, penyesuaian pendapatan, BPJS pekerja/pemberi, PPh 21, kasbon, potongan lain, dan beban pemberi kerja lain, tetapi `generatePayrollPreview()` selalu mengirim semua nilai itu `0` dan belum ada cara admin mengisinya per karyawan/periode.
- **Skema baru (`db/migrations/0027-payroll-adjustments.sql` + `.down.sql`):** tabel aditif `payroll_adjustments` (PK `id`, `employee_id` FK `employees`, `period_key` check `^[0-9]{4}-(0[1-9]|1[0-2])$`, `kind` check 10 jenis, `amount bigint > 0`, `note`, `updated_by`, `updated_at`, unik `(employee_id, period_key, kind)`), indeks `idx_payroll_adjustments_period_emp (period_key, employee_id)`. `ensureOpsSchema()` di `server/lib/ops-store.ts` membuat tabel/indeks yang sama. Rollback `.down.sql` menolak bila masih ada baris penyesuaian, lalu menghapus tabel bila kosong.
- **Store (`server/lib/ops-store.ts`):**
  - `PAYROLL_ADJUSTMENT_KINDS` (10 jenis) + `PayrollAdjustmentRecord`; `getHrSnapshot()` mengembalikan `payrollAdjustments` di jalur JSON dan SQL.
  - `setPayrollAdjustment()`: validasi periode `YYYY-MM`, jenis dikenal, nominal bilangan bulat 1–500.000.000, catatan dibersihkan `sanitizeText`; karyawan hantu 404; periode berstatus terkunci/dibayar menolak 409 lewat `assertPayrollEditable`; upsert per `(employee_id, period_key, kind)` (JSON & SQL `on conflict do update`) sehingga tidak menggandakan baris; audit `PAYROLL_ADJUSTMENT_SET`.
  - `clearPayrollAdjustment()`: id tak dikenal 404; periode terkunci 409; hapus baris di JSON/SQL; audit `PAYROLL_ADJUSTMENT_DELETED`.
  - `generatePayrollPreview()` mengelompokkan penyesuaian per karyawan+periode ke input `calculatePayrollItem` (penghasilan menambah bruto, potongan pekerja mengurangi THP, beban pemberi kerja menambah total biaya) dan mencatat ringkasan `adjustmentEarnings`/`adjustmentDeductions`/`adjustmentEmployerCosts` per baris preview.
- **Route & aksi Next:** `PUT /api/admin/ops/payroll/adjustments` dan `DELETE /api/admin/ops/payroll/adjustments/:id` (`payroll:manage` atau `payroll:approve`) di `server/routes/ops.ts`; aksi Next `payroll_adjustment` dan `payroll_adjustment_clear` di `app/api/admin/ops/hr/actions/route.ts`.
- **UI (`src/pages/admin/AdminHrPage.tsx`, tab Payroll):** form "Penyesuaian Payroll per Karyawan" (pilih karyawan, jenis, nominal, catatan; simpan upsert), daftar penyesuaian periode terpilih dengan tombol Hapus (44px), ringkasan bruto/potongan/beban periode, dan rincian per karyawan pada riwayat periode.
- **Tes baru:**
  - `server/payroll-adjustments.test.ts`: migrasi 0027 idempoten, check periode/jenis/nominal/FK/unique, rollback ditolak saat berisi data lalu sukses setelah kosong; API JSON (validasi 400, karyawan hantu 404, RBAC PRODUCTION 403, upsert tanpa duplikat, preview 2027-01 hanya terpengaruh karyawan+periode terkait, kunci periode 409 untuk tambah/ubah/hapus, reopen lalu hapus dan preview ulang); PGlite dengan seluruh migrasi (jalur SQL upsert, lock/reopen, clear, snapshot, preview).
  - `src/lib/hr-payroll-ui.test.ts`: penjaga sumber UI (label, filter periode, PUT/DELETE, tombol 44px, ringkasan) dan aksi Next/route Express (`payroll:manage`/`payroll:approve`, validasi nominal/kind).
- **Verifikasi penuh:** `npm run lint` exit 0 · `npm test` **1.432/1.432 lulus, 0 gagal** · `npm run build` exit 0 · `npm run next:build` exit 0.
- **Belum terbukti:** uji browser/CDP nyata untuk form penyesuaian di `/admin/hr` belum dijalankan; halaman Next.js `app/admin/hr/page.tsx` belum menampilkan form penyesuaian (baru SPA + route aksi Next); nominal penyesuaian hanya positif 1–500.000.000 (koreksi turun dilakukan dengan menghapus/menurunkan baris, bukan nominal negatif); penyesuaian tidak memengaruhi periode lain; preview payroll tetap belum membaca event absensi; migrasi 0027 belum dijalankan manual di database staging/produksi.

---

## Fitur & Skema `0026`: Jadwal Kerja Khusus per Karyawan (2026-12-28)

- **Celah yang ditutup:** jadwal kerja (jam masuk/pulang, durasi istirahat, toleransi telat) hanya global lewat Config Registry (`hr.shift_*`), sehingga karyawan dengan shift berbeda tidak bisa dinilai telat/pulang awal maupun melihat jadwalnya sendiri secara benar.
- **Skema baru (`db/migrations/0026-employee-work-schedules.sql` + `.down.sql`):** tabel aditif `employee_work_schedules` dengan PK `employee_id` (FK `employees`), `shift_start_time`/`shift_end_time` berformat `HH:mm` (check regex), `break_duration_minutes` 0–240 (default 90), `late_tolerance_minutes` 0–60 (default 10), `updated_by`, `updated_at`. `ensureOpsSchema()` di `server/lib/ops-store.ts` membuat tabel yang sama. Rollback `.down.sql` menolak bila masih ada baris jadwal khusus, lalu menghapus tabel bila kosong.
- **Store (`server/lib/ops-store.ts`):**
  - `resolveWorkSchedule(employeeId?)`: memakai baris `employee_work_schedules` bila ada dan valid; bila tidak ada/tidak valid jatuh ke konfigurasi global (`hr.shift_start_time`, `hr.shift_end_time`, `hr.break_duration_minutes`, `hr.late_tolerance_minutes`, fallback `08:00`/`17:00`/`90`/`10`).
  - `getMyAttendance()` mencari karyawan tertaut lebih dulu lalu memakai `resolveWorkSchedule(emp.id)`; karyawan tak tertaut tetap memakai jadwal global.
  - `recordAttendance()` memakai `resolveWorkSchedule(input.employeeId)` untuk menghitung telat dan pulang awal.
  - `setEmployeeWorkSchedule()` memvalidasi `HH:mm`, `end > start` (shift lintas hari belum didukung), rentang menit, menolak karyawan hantu 404, upsert `on conflict (employee_id)` di SQL, audit `EMPLOYEE_SCHEDULE_UPDATED`.
  - `clearEmployeeWorkSchedule()` menolak karyawan hantu 404, menghapus baris (SQL/JSON), audit `EMPLOYEE_SCHEDULE_CLEARED` hanya bila ada yang dihapus, mengembalikan `cleared`.
  - `getHrSnapshot()` mengembalikan `workSchedules`.
- **Route & aksi Next:** `PUT`/`DELETE /api/admin/ops/hr/employees/:id/schedule` (`hr:manage`) di `server/routes/ops.ts`; aksi Next `employee_schedule` dan `employee_schedule_clear` di `app/api/admin/ops/hr/actions/route.ts` (`hr:manage`).
- **UI (`src/pages/admin/AdminHrPage.tsx`, tab Absensi):** form "Jadwal Kerja Khusus per Karyawan" (pilih karyawan, jam masuk/pulang, istirahat, toleransi; prefill dari jadwal khusus atau global), tombol **Simpan Jadwal Khusus** dan **Pakai Jadwal Global** (DELETE, 44px), penanda "Jadwal khusus aktif" vs "memakai jadwal global". Helper `send()` kini menerima metode `DELETE` tanpa body.
- **Tes baru:**
  - `server/employee-schedule.test.ts`: migrasi 0026 idempoten, check regex jam/rentang, FK hantu, rollback ditolak saat berisi data lalu sukses setelah kosong; API JSON (400 validasi jam/urutan/rentang, 404 karyawan hantu, 403 role PRODUCTION, upsert tanpa duplikat, 08:15 WIB tidak telat untuk karyawan shift 09:30 tapi telat untuk karyawan global, 17:30 WIB pulang awal untuk shift 18:30 tapi tidak untuk global, absensi mandiri `/me/attendance` memakai jadwal khusus, DELETE mengembalikan ke global); PGlite dengan seluruh migrasi (upsert, override, fallback karyawan lain/tak dikenal, `recordAttendance` memakai jadwal khusus, snapshot, clear).
  - `src/lib/hr-schedule-ui.test.ts`: penjaga sumber UI (form, DELETE tanpa body, tombol 44px, status override) dan aksi Next (`employee_schedule`, `employee_schedule_clear`, `hr:manage`).
- **Verifikasi penuh:** `npm run lint` exit 0 · `npm test` **1.426/1.426 lulus, 0 gagal** · `npm run build` exit 0 · `npm run next:build` exit 0.
- **Belum terbukti:** uji browser/CDP nyata untuk form jadwal khusus di `/admin/hr` belum dijalankan; halaman Next.js `app/admin/hr/page.tsx` belum menampilkan form jadwal khusus (baru SPA + route aksi Next); shift lintas hari (jam pulang ≤ jam masuk) sengaja ditolak; event absensi lama tidak dihitung ulang saat jadwal khusus diubah/dihapus; migrasi 0026 belum dijalankan di database produksi/staging.

---

## Fitur & Skema `0025`: Persetujuan Cuti + Saldo Cuti Tahunan (2026-12-28)

- **Celah yang ditutup:** `leave_requests` sudah punya kolom `status`, `approved_by`, `decided_at` dan payroll hanya menghitung cuti berstatus `approved`, tetapi tidak ada endpoint/UI untuk memutuskan cuti maupun batas saldo tahunan — semua pengajuan tertahan `pending` selamanya dan cuti tahunan tidak dibatasi.
- **Skema baru (`db/migrations/0025-leave-approval-balance.sql` + `.down.sql`):**
  - Kolom aditif `decision_note text not null default ''` pada `leave_requests`.
  - Tabel baru `leave_balances` (PK `id`, `employee_id` FK, `year` 2000–2100, `entitlement_days` 0–365, `carryover_days` 0–365, `note`, `updated_by`, `updated_at`, unik `(employee_id, year)`).
  - Indeks `idx_leave_requests_emp_status_year` untuk pengecekan pemakaian cuti per tahun.
  - `ensureOpsSchema()` di `server/lib/ops-store.ts` ikut membuat kolom/tabel/indeks yang sama agar database yang belum menjalankan migrasi tetap sinkron.
  - Rollback `.down.sql` menolak bila sudah ada keputusan cuti, `decision_note` terisi, atau baris saldo; bila bersih menghapus indeks, tabel, dan kolom.
- **Registry (`src/lib/config-registry.ts`):** kunci baru `hr.annual_leave_days` (integer, default `12`, validasi 0–365, scope `company`/`department`) sebagai jatah cuti tahunan bawaan bila karyawan belum punya saldo khusus.
- **Store & API (`server/lib/ops-store.ts`, `server/routes/ops.ts`, `app/api/admin/ops/hr/actions/route.ts`):**
  - `opsRepo.getHrSnapshot()` kini mengembalikan `leaveBalances` (ringkasan tahun berjalan: jatah, carryover, terpakai dari cuti tahunan `approved`, sisa) dan setiap cuti membawa `decision_note`.
  - `opsRepo.upsertLeaveBalance()` (JSON + SQL upsert `on conflict (employee_id, year)`), `PUT /api/admin/ops/hr/leave/balances` (`hr:manage`), dan aksi Next `kind: 'leave_balance'`; karyawan hantu ditolak 404, angka di luar rentang 400.
  - `opsRepo.decideLeaveRequest()` (JSON + SQL transaksi dengan `select ... for update` pada baris cuti dan baris karyawan): `APPROVED`/`REJECTED`, keputusan kedua 409, id tak dikenal 404; cuti tahunan yang disetujui ditolak 409 bila melebihi saldo tahun tanggal mulai; cuti sakit/izin/unpaid tidak memakai saldo tahunan; audit `LEAVE_DECIDED`.
  - `PATCH /api/admin/ops/hr/leave/:id` (`hr:manage`, `{ decision, note? }`) dan aksi Next `kind: 'leave_decision'`.
  - `createLeaveRequest()` kini memvalidasi tanggal kalender nyata (menolak `2026-02-31`), urutan `startDate <= endDate`, rentang hari 1–90, dan keberadaan karyawan (404) di jalur JSON maupun SQL; mengembalikan union `{ ok, leave }` / `{ ok: false, status, error }`.
- **UI (`src/pages/admin/AdminHrPage.tsx`, tab Cuti):** ringkasan saldo tiap karyawan untuk tahun berjalan, form atur saldo (karyawan, tahun, jatah, carryover, catatan), input catatan keputusan, serta tombol **Setujui**/**Tolak** 44px pada pengajuan `pending`; status akhir dan catatan ditampilkan berwarna.
- **Tes baru:**
  - `server/leave-approval.test.ts`: migrasi 0025 idempoten + check constraint + rollback ditolak saat ada data; API JSON (validasi 400/404, 403 untuk role PRODUCTION, keputusan 200/409, saldo awal 12, saldo khusus 10+2, penolakan kuota 409 tanpa mengubah status `pending`, cuti sakit tidak memakai saldo, nilai bawaan config `hr.annual_leave_days` berlaku); PGlite dengan seluruh migrasi (transaksi keputusan, saldo, keputusan ulang, penolakan kuota, ringkasan snapshot).
  - `src/lib/hr-leave-ui.test.ts`: penjaga sumber UI (saldo, form saldo, tombol 44px, dua panggilan keputusan).
- **Verifikasi penuh:** `npm run lint` exit 0 · `npm test` **1.421/1.421 lulus, 0 gagal** · `npm run build` exit 0 (`api/index.js` 819,85 kB) · `npm run next:build` exit 0.
- **Belum terbukti:** uji browser/CDP nyata untuk tab Cuti di `/admin/hr` belum dijalankan; halaman Next.js `app/admin/hr/page.tsx` belum menampilkan form/keputusan cuti (baru SPA + route aksi Next); cuti yang melewati batas tahun hanya dibebankan ke tahun `start_date`; belum ada uji konkurensi dua persetujuan bersamaan (kunci baris SQL ada tetapi belum diuji paralel); migrasi 0025 belum dijalankan di database produksi/staging.

---

## Perbaikan Absensi: Karyawan Tak Dikenal Ditolak 404 & Validasi Tanggal di `opsRepo` (2026-12-28)

- **Bug yang diperbaiki:** `opsRepo.recordAttendance()` dan `requestAttendanceAdjustment()` pada jalur SQL (produksi) tidak memeriksa apakah `employeeId` ada; insert langsung melempar error foreign key → 500. Di jalur JSON lokal, `requestAttendanceAdjustment()` justru menerima karyawan hantu dan mengembalikan 201 (data yatim). Pemanggilan langsung `opsRepo` dengan tanggal tidak valid juga masih melempar `RangeError`.
- **Perbaikan di `server/lib/ops-store.ts`:**
  - `recordAttendance()` dan `requestAttendanceAdjustment()` memeriksa keberadaan karyawan di kedua jalur (JSON & SQL) dan mengembalikan `404` "Karyawan tidak ditemukan." sebelum menyentuh data.
  - Keduanya memvalidasi tanggal lebih dulu dan mengembalikan `400` untuk tanggal tidak valid (sebelumnya `toISOString()` melempar).
  - `requestAttendanceAdjustment()` kini mengembalikan union `{ ok: true; adjustment } | { ok: false; status; error }`; `selfRequestAdjustment()` dan route `POST /api/admin/ops/hr/attendance/adjustments` di `server/routes/ops.ts` ikut menangani hasil gagal (404/400).
- **Tes baru:** `server/attendance-employee-validation.test.ts` (API JSON: absensi & koreksi karyawan hantu → 404, koreksi karyawan valid tetap 201, snapshot bebas koreksi hantu; `opsRepo` tanggal invalid → 400; PGlite: jalur SQL mengembalikan 404 alih-alih error FK, lalu alur valid tetap sukses).
- **Verifikasi penuh:** `npm run lint` exit 0 · `npm test` **1.417/1.417 lulus, 0 gagal** · `npm run build` exit 0 (`api/index.js` 805,34 kB) · `npm run next:build` exit 0.
- **Belum terbukti:** uji browser/CDP belum dijalankan; `originalEventId` pada koreksi yang menunjuk event tak dikenal belum divalidasi khusus (masih mengandalkan FK di SQL dan tidak dicek di JSON).

---

## Perbaikan Absensi: Tanggal Tidak Valid Dibalas 400, Bukan 500 (2026-12-28)

- **Bug yang diperbaiki:** `POST /api/admin/ops/hr/attendance` (`eventAt`), `POST /api/admin/ops/hr/attendance/adjustments` dan `POST /api/admin/ops/me/attendance/adjustments` (`adjustedEventAt`) hanya memeriksa panjang string. Nilai seperti `"bukan-tanggal"` lolos validasi lalu membuat `new Date(...).toISOString()` melempar `RangeError: Invalid time value` → respons 500.
- **Perbaikan:** schema zod di `server/routes/ops.ts` kini memakai refine `Number.isFinite(Date.parse(value))` untuk `adjustedEventAt` (wajib) dan `eventAt` (string kosong tetap diterima seperti sebelumnya). Schema paralel di `app/api/admin/ops/me/attendance/route.ts` ikut diselaraskan.
- **Tes diperluas:** `server/self-attendance.test.ts` (koreksi mandiri bertanggal tidak valid → 400 dan jumlah koreksi tetap 1) dan `server/attendance-adjustment-decision.test.ts` (absensi manual & koreksi HR bertanggal tidak valid → 400).
- **Verifikasi penuh:** `npm run lint` exit 0 · `npm test` **1.415/1.415 lulus, 0 gagal** · `npm run build` exit 0 (`api/index.js` 804,21 kB) · `npm run next:build` exit 0.
- **Belum terbukti:** route Next.js `app/api/admin/ops/me/attendance/route.ts` hanya diverifikasi lewat typecheck/next build, belum ada tes HTTP langsung untuk route Next; `opsRepo` yang dipanggil langsung (di luar HTTP) masih akan melempar bila diberi tanggal tidak valid.

---

## Fitur: Persetujuan Koreksi Absensi HR (Setujui/Tolak) (2026-12-28)

- **Celah yang ditutup:** `attendance_adjustments` sudah punya kolom `status`, `approved_by`, `decided_at`, dan pengajuan koreksi bisa dibuat lewat `POST /api/admin/ops/hr/attendance/adjustments` maupun `POST /api/admin/ops/me/attendance/adjustments`, tetapi tidak ada endpoint maupun UI untuk memutuskannya — semua pengajuan tertahan `pending` selamanya.
- **Yang ditambahkan:**
  - `opsRepo.decideAttendanceAdjustment()` di `server/lib/ops-store.ts` (jalur JSON lokal + jalur SQL dalam transaksi dengan `select ... for update`). `APPROVED` menambah event baru di `attendance_events` bersumber `adjustment` (tabel tetap append-only; event asli tidak diubah), `REJECTED` tidak menambah event. Keputusan kedua atas baris yang sama ditolak `409`; id tidak dikenal `404`; audit `ATTENDANCE_ADJUSTMENT_DECIDED` dicatat.
  - `PATCH /api/admin/ops/hr/attendance/adjustments/:id` di `server/routes/ops.ts` (izin `hr:manage`, keputusan `APPROVED`/`REJECTED`); padanan aksi Next.js `kind: 'attendance_adjustment_decision'` di `app/api/admin/ops/hr/actions/route.ts`.
  - UI tab Absensi di `src/pages/admin/AdminHrPage.tsx`: pengajuan `pending` kini menampilkan tombol **Setujui** / **Tolak** (44px) dan status akhir berwarna; waktu koreksi ditampilkan dalam format lokal.
- **Tes baru:** `server/attendance-adjustment-decision.test.ts` (izin `hr:manage`, validasi 400/404/409, event hanya dibuat sekali, tidak dibuat saat ditolak; jalur SQL PGlite dengan migrasi penuh) dan `src/lib/hr-adjustment-ui.test.ts` (penjaga sumber UI).
- **Verifikasi penuh:** `restore-mutations --check` exit 0 · `npm run lint` exit 0 · `npm test` **1.415/1.415 lulus, 0 gagal** · `npm run build` exit 0 (`api/index.js` 803,92 kB) · `npm run next:build` exit 0.
- **Belum terbukti:** uji browser/CDP nyata untuk tombol Setujui/Tolak di `/admin/hr` belum dijalankan putaran ini; halaman Next.js `app/admin/hr/page.tsx` belum menampilkan daftar koreksi (UI baru ada di SPA `/admin/hr`); event koreksi belum dihitung ulang ke preview payroll (preview payroll belum membaca `attendance_events`).

---

## Perbaikan Absensi: Tolak `clock_in` Kedua Setelah Pulang (2026-12-28)

- **Bug yang diperbaiki:** `opsRepo.selfClock()` hanya menolak `clock_in` saat status `sudah_masuk`/`istirahat`. Setelah `clock_out` (`sudah_pulang`), staf bisa menekan `clock_in` lagi di hari WIB yang sama — bertentangan dengan dokumentasi `self-attendance` yang menyatakan double `clock_in` ditolak `409`. UI `/admin/absen` juga jatuh ke cabang `else` sehingga menampilkan tombol "Absen Masuk Kerja" lagi setelah shift selesai.
- **Perbaikan:**
  - `server/lib/ops-store.ts`: `clock_in` ditolak `409` bila `todayStatus !== 'belum_masuk'`; pesan khusus untuk `sudah_pulang` ("Absen masuk hanya sekali per hari kerja.").
  - `src/pages/admin/AdminAbsenPage.tsx`: tombol `clock_in` hanya untuk status `belum_masuk`; status `sudah_pulang` menampilkan panel "Absensi hari ini selesai".
- **Tes baru:** `server/self-attendance.test.ts` menambah kasus `clock_in` setelah `clock_out` wajib `409` dan jumlah event tetap 2; `src/lib/absen-page-guard.test.ts` mengunci sumber UI agar tidak ada fallback tombol `clock_in`.
- **Verifikasi penuh:** `restore-mutations --check` exit 0 · `npm run lint` exit 0 · `npm test` **1.412/1.412 lulus, 0 gagal** · `npm run build` exit 0 (`api/index.js` 799,33 kB) · `npm run next:build` exit 0.
- **Belum terbukti:** uji browser/CDP untuk `/admin/absen` di 320–1280px belum dijalankan putaran ini (penjaga UI masih tes sumber); jalur SQL `selfClock` tidak diuji terpisah dengan PGlite (logika status dipakai bersama jalur JSON/PG).

---

## Perbaikan Latensi Ping Kesehatan Postgres (`/admin/sistem`) (2026-12-28)

- **Akar masalah:**
  1. `getReadySql()` di `server/store.ts` memanggil `createPgSql(databaseUrl)` (`new Pool(...)`) pada **setiap** pemanggilan alih-alih memakai ulang singleton `getPgSql()`, sehingga koneksi bocor dan memicu handshake TCP/TLS berulang.
  2. `storeRepo.checkHealth()` menyalakan timer sebelum memanggil `getReadySql()`, yang turut memicu ratusan DDL idempoten `ensureNeonSchema()` saat cold start sehingga latensi membengkak (teramati `29709 ms` di produksi).
- **Perbaikan (`server/store.ts` & `src/pages/admin/AdminSystemPage.tsx`):**
  - Menambahkan `idleTimeoutMillis: 30_000` dan `connectionTimeoutMillis: 8_000` pada `createPgSql()`.
  - Mengubah `getReadySql()` agar memakai ulang pool bersama `getPgSql()` (endpoint data tetap menjalankan `ensureNeonSchema()` sekali per `DATABASE_URL` per proses).
  - Memisahkan `storeRepo.checkHealth()` agar langsung menjalankan `select 1` lewat `sqlOverrideForTests ?? getPgSql()` tanpa memicu DDL `ensureNeonSchema()`.
  - Memperbarui indikator `Latensi` di `src/pages/admin/AdminSystemPage.tsx` menjadi hijau (`<= 300 ms`), kuning (`301–800 ms`), dan merah (`> 800 ms`).
- **Tes baru (`server/health-latency.test.ts`, +2 tes):** memverifikasi `checkHealth()` hanya mengeksekusi `select 1` tanpa DDL serta `getPgSql()` mengembalikan instance pool bersama untuk `DATABASE_URL` yang sama.
- **Verifikasi penuh:** `restore-mutations --check` exit 0 · `npm run lint` exit 0 · `npm test` **1.411/1.411 lulus, 0 gagal** (49,6 detik) · `npm run build` exit 0 (`api/index.js` `799,25 kB`) · `npm run next:build` exit 0 (Next.js 16.5.3).

---

## Jadwal Kerja & Istirahat Fleksibel Editable Owner + Migrasi `0024` (2026-12-28)

- **Configuration Registry (`src/lib/config-registry.ts`):** menambah `hr.shift_start_time` (default `'08:00'` WIB, validasi `HH:mm`), `hr.shift_end_time` (default `'17:00'` WIB, validasi `HH:mm`), dan `hr.break_duration_minutes` (default `90` menit / 1,5 jam, `0`–`240`).
- **Migrasi `0024` (`db/migrations/0024-attendance-breaks.sql` + `.down.sql` aman)** & `ensureOpsSchema()`: memperluas CHECK `event_type` pada `attendance_events` & `attendance_adjustments` menjadi `('clock_in', 'clock_out', 'break_start', 'break_end')`.
- **Store & API (`server/lib/ops-store.ts`, `server/routes/ops.ts`, `app/api/admin/ops/me/attendance/route.ts`):**
  - `resolveWorkSchedule()` membaca jadwal aktif dari Registry.
  - `recordAttendance()` mengevaluasi keterlambatan terhadap `hr.shift_start_time` (bukan hardcode `08:00`) dan pulang awal terhadap `hr.shift_end_time`.
  - `getMyAttendance()` menghitung `todayStatus` (`belum_masuk`/`sudah_masuk`/`istirahat`/`sudah_pulang`) serta `todaySummary` (`actualBreakMinutes`, `breakCount`, `breakOverMinutes`, `netWorkMinutes`).
  - `selfClock()` mengizinkan alur fleksibel `clock_in` → `break_start` / `break_end` → `clock_out` (tetap bisa `clock_out` meski istirahat dilewati/kendala lapangan!).
- **UI (`/admin/hr` & `/admin/absen`):**
  - `src/pages/admin/AdminHrPage.tsx`: panel **Pengaturan Jam Masuk, Istirahat & Pulang (Khusus Owner)** inline di tab `Absensi` (menyimpan & mempublikasikan langsung lewat Config Registry berversi) + opsi event `Mulai istirahat` / `Selesai istirahat`.
  - `src/pages/admin/AdminAbsenPage.tsx`: jadwal aktif di hero card, ringkasan `Istirahat hari ini (X / 90 mnt)` & `Durasi kerja bersih`, serta tombol dinamis `Mulai Istirahat`, `Selesai Istirahat`, dan `Absen Pulang Kerja`.
- **Tes baru (`server/attendance-schedule.test.ts`, +2 tes):** migrasi `0024` PGlite (idempoten, constraint, rollback guard), validasi jam/durasi tidak valid (`400`), evaluasi telat & pulang awal terhadap jadwal kustom `09:00–18:00 WIB`, serta siklus istirahat mandiri & penolakan double `break_start` (`409`).
- **Verifikasi penuh:** `restore-mutations --check` exit 0 · `npm run lint` exit 0 · `npm test` **1.409/1.409 lulus, 0 gagal** (50,9 detik) · `npm run build` exit 0 (`api/index.js` `799,17 kB`) · `npm run next:build` exit 0 (Next.js 16.5.3).

---

## Absensi Mandiri Staf In-App (`/admin/absen`) & Migrasi `0023` (2026-12-28)

- **Migrasi `0023` (`db/migrations/0023-employee-user-link.sql` + `.down.sql` aman)** & `ensureOpsSchema()`: menambahkan kolom aditif `employees.linked_username` dengan indeks unik parsial case-insensitive.
- **Repository & API least-privilege (`server/lib/ops-store.ts`, `server/routes/ops.ts`, `app/api/admin/ops/me/attendance/route.ts`):**
  - `PATCH /api/admin/ops/hr/employees/:id/link-user` (`hr:manage`) — Owner menautkan/melepas karyawan ↔ username akun login.
  - `GET /api/admin/ops/me/attendance`, `POST /api/admin/ops/me/attendance`, dan `POST /api/admin/ops/me/attendance/adjustments` (`dashboard:own`, seluruh 6 role) — **identitas karyawan selalu diturunkan dari `auth.actor` server**, anti-spoofing, menolak double `clock_in`/`clock_out` pada hari WIB yang sama (`409`), dan menerapkan toleransi keterlambatan `hr.late_tolerance_minutes` (`08:00 WIB`).
- **UI Mobile-First (`/admin/absen`):** `src/pages/admin/AdminAbsenPage.tsx` (jam live WIB, batas tepat waktu, status hari ini, tombol besar `Absen Masuk Kerja` / `Absen Pulang Kerja`, pengajuan koreksi terlipat, riwayat pribadi), dipasang di `App.tsx`, `route-meta.ts`, `admin-nav.ts`, dan dibuka untuk semua 6 role di `workspace-session.ts`.
- **UI Tautkan Akun di `/admin/hr`:** input username login + tombol `Tautkan` langsung per baris karyawan pada tab `Karyawan` (`src/pages/admin/AdminHrPage.tsx`).
- **Tes baru (`server/self-attendance.test.ts`, +3 tes):** akses `canAccessNavKey` untuk 6 role, migrasi `0023` PGlite (idempoten, unik case-insensitive, rollback guard), isolasi akun belum tertaut (`409`), least privilege `PRODUCTION` (`403` pada HR/link), dan alur `clock_in` → tolak duplikat (`409`) → `clock_out` → koreksi mandiri.
- **Verifikasi penuh:** `restore-mutations --check` exit 0 · `npm run lint` exit 0 · `npm test` **1.407/1.407 lulus, 0 gagal** (49,0 detik) · `npm run build` exit 0 (`api/index.js` `793,06 kB`) · `npm run next:build` exit 0 (Next.js 16.5.3).

---

## Penghapusan Studio Desainer, Pengetatan CSP `frame-src`, & Fix SW `/api/` (2026-12-28)

- Menghapus halaman `src/pages/admin/AdminStudioDesainerPage.tsx` dan `app/admin/studio-desainer/page.tsx` beserta seluruh rute, link sidebar, tombol pintas header, command palette, `route-meta`, `workspace-session`, dan entri `next-routes-integrity.test.ts` (aset PNG & helper `designer-engine.ts` tetap dipertahankan karena masih dipakai `MockupProdukComposer` / tes).
- Mengetatkan CSP `frame-src` pada `server/lib/csp.ts` dan `vercel.json` menjadi `'self'` saja (menghapus `photopea.com`, `excalidraw.com`, `app.diagrams.net`, `svgomg.net`).
- Memperbaiki `vite.config.ts`: menambahkan `navigateFallbackDenylist: [/^\/api\//]` agar Service Worker tidak mencegat navigasi ke `/api/health` dan menghapus `AdminStudioDesainerPage` dari `globIgnores`.
- Verifikasi penuh: `next:build` exit 0 (77 halaman, `.next` bersih) · `restore-mutations --check` exit 0 · `npm run lint` exit 0 · `npm test` **1.404/1.404 lulus, 0 gagal** (49,1 detik) · `npm run build` exit 0 (`api/index.js` `784,21 kB`).

---

## Merge ke `main` — Blueprint v4 (Gelombang 1–9) + Upgrade Next 16.5.3 / CRM / Tauri 2 (2026-12-28)

- Menggabungkan `origin/main` (`3bb0c48`: Next `16.5.3`, Helmet `9`, Three `0.188`, Motion `15`, Geist `6`, `@types/node` `26`, CRM Intelijen Pelanggan + jurnal follow-up, aplikasi desktop Tauri 2 + Rust) ke `feat/nextjs-migration` (`61ceba3`: Blueprint v4 Gelombang 1–9 + redesign Pusat Kebijakan & UMK).
- Resolusi konflik: `src/lib/rbac.ts` mempertahankan `customers:followup` + `payroll:view_own` pada `ADMIN`, `docs/INTORMA_IMPLEMENTATION_PROGRESS.md` menggabungkan kedua riwayat, dan `api/index.js` dibangun ulang penuh (`784,33 kB`).
- Catatan migrasi: terdapat dua berkas SQL aditif berawalan `0019-` (`0019-customer-followups.sql` dari `main` dan `0019-config-registry.sql` dari Blueprint v4); keduanya terpisah, aman dieksekusi berurutan sesuai nama berkas, dan juga dibuat idempoten saat runtime oleh `ensureNeonSchema()`.
- Verifikasi gabungan: `restore-mutations --check` exit 0 · `npm run lint` exit 0 · `npm test` **1.404/1.404 lulus, 0 gagal** (55,2 detik) · `npm run build` exit 0 · `npm run next:build` exit 0 (Next.js 16.5.3 Turbopack).

---

## UI/UX Polish — Redesign Pusat Kebijakan & UMK (Owner Control Center) (2026-12-28)

### Ringkasan Perubahan

- **Merombak [AdminControlCenterPage.tsx](file:///C:/Users/Deskprint/.gemini/antigravity/scratch/intorma-upgrade/src/pages/admin/AdminControlCenterPage.tsx)** mengikuti estetika `AdminOwnerPage.tsx`:
  - **Header eksekutif & 4 kartu KPI klik-langsung:** `Total Kebijakan`, `Draf Tertunda`, `Dikunci Sistem`, dan `UMK Perlu Cek SK`.
  - **Navigasi disederhanakan menjadi 4 tab utama:** `Kebijakan`, `Acuan UMK`, `Riwayat Audit`, dan `Belum Tersedia` (menggantikan deretan 11 tombol filter padat).
  - **Layout master-detail 2 kolom pada tab `Kebijakan`:** rail kategori vertikal lengkap seluruh domain (termasuk `Persediaan`, `Notifikasi`, dan `HR & Absensi` yang sebelumnya belum muncul di filter), indikator titik draf per kategori, toggle `Hanya ada draf`, dropdown mobile, dan fokus aksesibel `focus-visible:ring-2` pada kolom pencarian.
  - **Kartu kebijakan ringkas (accordion):** nilai aktif, tingkat risiko, status `Bawaan`/`Kustom vX`, dan badge `Ada draf` tampil rapi; form edit (`<Select>` Ya/Tidak untuk boolean, angka untuk integer/desimal) dan riwayat versi hanya terbuka saat tombol `Ubah` / `Tinjau` / `Detail` diklik.
  - **Tab `Acuan UMK`:** banner peringatan verifikasi SK, form tambah/verifikasi SK terlipat default (otomatis terbuka saat klik `Verifikasi SK` / `Edit Aturan`), serta grid kartu bersih 3 kolom.
  - **Tab `Riwayat Audit`:** tabel responsif dengan waktu, badge aksi, kunci kebijakan, aktor, dan alasan.
  - **Tab `Belum Tersedia`:** grid 2 kolom berbatas putus-putus dengan badge `Perlu pengembangan`.

### Verifikasi (dijalankan)

```
node scripts/recovery/restore-mutations.mjs --check -> tidak ada sisa mutasi (exit 0)
npm run lint       -> exit 0
npm test           -> 1.370/1.370 lulus, 0 gagal (46,5 detik)
npm run build      -> exit 0 (dist/ + api/index.js 774,03 kB)
npm run next:build -> exit 0 (Next.js 15.5.12)
```

---

## Blueprint v4 — Gelombang 9: Paritas Label Next.js Control Center & Penyederhanaan Kalkulator (2026-12-28)

### Ringkasan Perubahan

1. **Paritas Copywriting Next.js Pusat Kebijakan & UMK (`app/admin/pengaturan/control-center/page.tsx`):**
   - Menyelaraskan seluruh label ke bahasa Indonesia operasional (`Pusat Kebijakan & UMK`, `Ekspor Pengaturan`, `UMK`, `Riwayat Audit`, `Belum Tersedia`, `Perlu verifikasi SK`, `Terverifikasi SK`, `Versi cache`) agar identik dengan halaman Vite SPA (`AdminControlCenterPage.tsx`).
   - Catatan: halaman Next.js sebelumnya sudah memiliki unduhan Blob terautentikasi `handleExportConfig`, tab `audit`, dan form verifikasi SK per kartu UMK.
2. **Penyederhanaan Panel Pratinjau Kalkulator (`src/components/ui/PrintMockup.tsx`):**
   - Menyembunyikan kontrol animasi, kecepatan, easing, latar, garis ukuran, dan gerak halus di balik toggle `Atur animasi & pratinjau 3D` (`aria-expanded`, default tertutup) sambil mempertahankan tombol cepat `Model 3D` dan opsi `Sisi depan / Sisi belakang` tetap mudah diakses.

### Verifikasi (dijalankan)

```
node scripts/recovery/restore-mutations.mjs --check -> tidak ada sisa mutasi (exit 0)
npm run lint       -> exit 0
npm test           -> 1.370/1.370 lulus, 0 gagal (49,6 detik)
npm run build      -> exit 0 (dist/ + api/index.js 774,03 kB)
npm run next:build -> exit 0 (Next.js 15.5.12)
```

### Belum terbukti

- Eksekusi migrasi `0019`–`0022` pada Postgres staging/produksi belum dijalankan (baru terbukti di PGlite/WASM lokal).
- Uji interaksi visual panel kalkulator terlipat & form UMK pada side browser lokal.
- Keputusan pemilik mengenai konsolidasi runtime tunggal (`vite/express` vs `next`), penyelarasan cron `/api/cron/notifications` di `vercel.json`, penambahan role baru di `ROLE_KEYS`, verifikasi SK Gubernur UMK Kalbar 2027, serta `UPLOAD_TOKEN_SECRET` / OTP pelanggan.

---

## Blueprint v4 — Gelombang 8: Form Verifikasi UMK, Fix Export Auth, Tab Audit & Toleransi Hadir (2026-12-28)

### Ringkasan Perubahan

1. **Pusat Kebijakan & UMK (`src/pages/admin/AdminControlCenterPage.tsx`):**
   - **Perbaikan bug `401` pada tombol `Ekspor Pengaturan`:** mengganti `<a href="/api/admin/config/export">` (tanpa header auth) menjadi unduhan Blob melalui `adminFetch()`.
   - **Form interaktif `UMK`:** tambah, edit (`Muat ke Form`), dan verifikasi SK Gubernur lengkap (`decree_number` & `source_document_url` wajib saat status `Terverifikasi SK resmi`, ditegakkan server-side dan constraint DB).
   - **Tab `Riwayat Audit`:** menampilkan `auditLogs` konfigurasi langsung dari `GET /api/admin/config`.
2. **Metadata Produksi (`src/lib/route-meta.ts`, `src/lib/route-meta.test.ts`):**
   - Menghapus entri metadata `/varian`, `/varian/a`, `/varian/b`, `/varian/c` agar produksi benar-benar menampilkan judul `Halaman Tidak Ditemukan — in.torma`.
   - Menyelaraskan judul `/admin/pengaturan/control-center` menjadi `Pusat Kebijakan & UMK — Admin in.torma`.
   - `route-meta.test.ts` memindai rute produksi (mengabaikan blok `if (import.meta.env.DEV)`).
3. **Consumer Toleransi Kehadiran (`server/lib/ops-store.ts`):**
   - `recordAttendance()` membaca `hr.late_tolerance_minutes` dari `configRepo.resolveValue()` untuk menghitung `attendanceCheck` (`lateToleranceMinutes`, `lateMinutes`, `isLate`) terhadap `08:00 WIB` dan mencatat keterlambatan pada log audit.
4. **Tes Baru (`server/v4-wave8.test.ts`):**
   - Verifikasi metadata `/varian` & Pusat Kebijakan, `hr.late_tolerance_minutes` (`08:18 WIB` tepat waktu vs `08:25 WIB` terlambat pada toleransi 20 menit), penolakan `UMK verified` tanpa nomor SK/URL (`400`) & sukses dengan SK lengkap (`201`), serta proteksi auth pada `/api/admin/config/export` (`401` tanpa token, `200` dengan token).

### Verifikasi (dijalankan)

```
node scripts/recovery/restore-mutations.mjs --check -> tidak ada sisa mutasi (exit 0)
npm run lint       -> exit 0
npm test           -> 1.370/1.370 lulus, 0 gagal (51,3 detik)
npm run build      -> exit 0 (dist/ + api/index.js 774,03 kB)
npm run next:build -> exit 0 (Next.js 15.5.12)
```

### Belum terbukti

- Eksekusi migrasi `0019`–`0022` pada Postgres staging/produksi belum dijalankan (baru terbukti di PGlite/WASM lokal).
- Uji klik langsung form `UMK` & tombol `Ekspor Pengaturan` pasca-login pada side browser menunggu Anda masuk ulang setelah restart server.
- Konsolidasi runtime tunggal (`vite/express` vs `next`), penyelarasan cron `/api/cron/notifications` di `vercel.json`, penambahan role baru di `ROLE_KEYS`, verifikasi SK Gubernur UMK Kalbar 2027, dan `UPLOAD_TOKEN_SECRET` / OTP pelanggan masih menunggu keputusan pemilik.

---

## Blueprint v4 — Gelombang 7: Remediasi Audit Remote (Guard 401, `/varian` Dev-Only, Font Lokal, Ruang Pemilik & Copywriting) (2026-12-28)

### Ringkasan Perubahan

1. **Guard Sesi `401` Terpusat (`src/lib/api.ts`, `src/pages/admin/useAdminData.ts`):**
   - Menambahkan `ApiHttpError`, `isAdminAuthError()` (membaca HTTP `401` + pesan `"token admin"`/`"kedaluwarsa"`/`"sesi"`/`"unauthorized"`), serta `adminFetch()` yang tidak pernah mengirim `Bearer null` dan langsung membersihkan token + mengarahkan ke `/admin/login` saat `401`.
   - Dipasang di `useAdminData.ts` serta seluruh halaman operasional baru: `AdminOwnerPage`, `AdminControlCenterPage`, `AdminHrPage`, `AdminReceivablesPage`, `AdminOpsExtPage`, `AdminV4MetaPage`, dan `AdminIncidentsPage`.
2. **Penutupan Rute Eksperimen & Pembersihan Font Eksternal:**
   - `src/App.tsx`: `/varian`, `/varian/a`, `/varian/b`, `/varian/c` kini hanya aktif pada `import.meta.env.DEV` agar tidak terekspos publik dengan iframe terblokir CSP `frame-ancestors 'none'`.
   - `index.html`: menghapus `<link>` Google Fonts eksternal karena `@fontsource-variable/geist` sudah dibundel lokal di `src/main.tsx`.
3. **Upgrade Ruang Pemilik (`src/pages/admin/AdminOwnerPage.tsx`):**
   - Menambahkan 4 kartu KPI operasional live: Piutang lewat tempo (AR), Saldo kas & bank, Insiden terbuka (P0/P1), serta Stok kritis & mesin perawatan.
   - Memprioritaskan tautan `Aksi cepat` ke Pusat Kebijakan & UMK, Piutang & Penagihan, HR & Payroll, Kas/Aset/Training, Multi-SPK & Aturan, dan Insiden & Masalah (menghapus label teknis `(culori)`).
4. **Pembersihan Istilah Teknis & Enum Mentah:**
   - `src/components/layout/admin-nav.ts`: `Core Engine` → `Lab Warna & Kalkulasi`, `Studio Desain` → `Alat Desainer`.
   - Seluruh halaman admin baru (`AdminControlCenterPage`, `AdminHrPage`, `AdminReceivablesPage`, `AdminOpsExtPage`, `AdminV4MetaPage`, `AdminIncidentsPage`) membersihkan label `Migrasi 0021/0022`, `(v4)`, `Append-Only`, `Export Non-Secret`, `Perlu Dev`, dan mengganti nilai enum mentah dropdown/status ke bahasa Indonesia operasional.
5. **Tes Baru (`src/lib/admin-auth-guard.test.ts`):**
   - Verifikasi deteksi `401` + pesan token kedaluwarsa, `adminFetch()` tanpa token tidak mengirim `Bearer null`, `index.html` bebas CDN Google Fonts, dan `/varian` terkunci `import.meta.env.DEV`.

### Verifikasi (dijalankan)

```
node scripts/recovery/restore-mutations.mjs --check -> tidak ada sisa mutasi (exit 0)
npm run lint       -> exit 0
npm test           -> 1.369/1.369 lulus, 0 gagal (50,8 detik)
npm run build      -> exit 0 (dist/ + api/index.js 773,28 kB)
npm run next:build -> exit 0 (Next.js 15.5.12)
```

### Belum terbukti

- Eksekusi migrasi `0019`–`0022` pada Postgres staging/produksi belum dijalankan (baru terbukti di PGlite/WASM lokal).
- Uji visual terautentikasi pasca-login pada 6 halaman admin baru di side browser menunggu login ulang oleh pemilik.
- Konsolidasi runtime tunggal (`vite/express` vs `next`), penyelarasan cron `/api/cron/notifications`, penambahan role baru di `ROLE_KEYS`, verifikasi SK Gubernur UMK Kalbar 2027, dan `UPLOAD_TOKEN_SECRET` / OTP pelanggan masih menunggu keputusan pemilik.

---

## Blueprint v4 — Gelombang 6: Interaktif Kas/Aset/Stok/Training, AR Dispute, Insiden & Cap Diskon/Lead Time (2026-12-28)

### Ringkasan Perubahan

1. **Tab Interaktif Penuh `/admin/aset-training` (`src/pages/admin/AdminOpsExtPage.tsx`):**
   - `Kas & Costing`: buat akun kas/bank, transaksi append-only, tutup kas harian (`varianceNote` wajib saat selisih ≠ 0), dan job costing confidence (`estimated`/`partial_actual`/`actual_complete`).
   - `Aset & Maintenance`: daftarkan mesin & buka tiket maintenance (menandai aset `maintenance`/`broken`).
   - `Reservasi Stok`: reservasi stok SPK terhadap `availableQty = physical - reserved` + aksi `consumed`/`released`.
   - `Training & Kompetensi`: program training & asesmen kompetensi karyawan `L0`–`L4`.
2. **Alur Interaktif Insiden & Penagihan AR:**
   - `src/pages/admin/AdminIncidentsPage.tsx`: kontrol pembaruan status insiden (`acknowledged`, `investigating`, `mitigated`, `resolved`, `closed`) dengan catatan mitigasi/root cause ke `PATCH /api/admin/ops/incidents/:id`.
   - `src/pages/admin/AdminReceivablesPage.tsx`: form aktivitas penagihan (`wa`/`call`/`email`/`visit`/`internal`, `promise_to_pay` + tanggal janji, `disputed` + alasan pause reminder, `settled`) ke `POST /api/admin/ops/receivables/activity`.
3. **Consumer Lanjutan Configuration Registry (`server/routes/admin.ts`):**
   - `POST /api/admin/suppliers`: default otomatis `lead_days` dari `inventory.reorder_lead_days` bila input dikosongkan.
   - `POST /api/admin/promos`: validasi diskon persen `<= 100%` dan guardrail `billing.max_discount_percent_admin` untuk setiap peran non-`OWNER` yang kelak diberi izin kelola promo (`settings:manage` tetap khusus `OWNER`).
4. **Tes Baru (`server/v4-wave6.test.ts`):**
   - Verifikasi fallback `lead_days` pemasok dari Registry, validasi promo `OWNER` (`25%` → `201`, `105%` → `400`), penolakan `ADMIN` (`403`), keterbacaan `billing.max_discount_percent_admin`, transisi insiden ke `mitigated`, dan pencatatan dispute AR (`disputed`).

### Verifikasi (dijalankan)

```
node scripts/recovery/restore-mutations.mjs --check -> tidak ada sisa mutasi (exit 0)
npm run lint       -> exit 0
npm test           -> 1.365/1.365 lulus, 0 gagal (45,3 detik)
npm run build      -> exit 0 (dist/ + api/index.js 773,28 kB)
npm run next:build -> exit 0 (Next.js 15.5.12)
```

### Belum terbukti

- Eksekusi migrasi `0019`–`0022` pada Postgres staging/produksi belum dijalankan (baru terbukti di PGlite/WASM lokal).
- Penambahan role baru (`HR`, `FINANCE`, `PURCHASING`, `ACCOUNTING`, `MAINTENANCE`) di `ROLE_KEYS`, verifikasi SK Gubernur UMK Kalbar 2027, dan konfigurasi `UPLOAD_TOKEN_SECRET` / OTP pelanggan masih menunggu pemilik.

---

## Blueprint v4 — Gelombang 5: UI Multi-SPK/Rules, HR Lengkap, Live Policies & Bundel Font Geist (2026-12-28)

### Ringkasan Perubahan

1. **Bundel Font Lokal Vite SPA:**
   - Menambahkan `import '@fontsource-variable/geist';` di `src/main.tsx` (menyamai `app/layout.tsx`) agar Vite SPA tidak bergantung tunggal pada CDN Google Fonts saat offline/browser terisolasi.
2. **Paritas UI & Next.js API untuk Migrasi `0022` (`/admin/rules-spk`):**
   - `app/api/admin/v4/route.ts` (GET + POST discriminated union dengan RBAC identik Express `server/routes/v4-meta.ts`).
   - `src/pages/admin/AdminV4MetaPage.tsx` (Vite SPA) & `app/admin/rules-spk/page.tsx` (Next.js App Router) untuk Order Items, Multi-SPK Work Orders, Custom Field Definitions, dan Allowlisted Business Rules Builder lengkap dengan peringatan konflik rule.
   - Terpasang di `src/App.tsx`, `src/lib/route-meta.ts`, `src/components/layout/admin-nav.ts`, dan `app/_components/NextAdminShell.tsx`.
3. **Kelengkapan UI HR & Payroll (`src/pages/admin/AdminHrPage.tsx`):**
   - Tab `Karyawan`, `Absensi` (event append-only + pengajuan koreksi beralasan), `Lembur` (pengajuan + keputusan `APPROVED_AND_VERIFIED`/`REJECTED`), `Cuti`, dan `Payroll` (preview, lock, tampilan anomali, dan `REOPENED_WITH_APPROVAL` beralasan).
4. **Live Config Policies di `GET /api/bootstrap`:**
   - `server/routes/public.ts` & `src/lib/api.ts` mengekspos `policies` non-rahasia (`dpMinPercent`, `slaWarningHours`, `slaCriticalHours`, `defaultRevisionQuota`, `quietHoursStart`, `quietHoursEnd`) dari `configRepo.resolveValue()`.
5. **Tes Baru (`server/v4-wave5.test.ts`):**
   - RBAC Next.js `/api/admin/v4` (`ADMIN` ditolak `403`, `OWNER` berhasil), multi-item + multi-SPK, penolakan XSS custom field (`400`), deteksi konflik business rule, dan verifikasi `GET /api/bootstrap` memantulkan perubahan Owner pada `billing.dp_min_percent` & `order.sla_warning_hours`.

### Verifikasi (dijalankan)

```
node scripts/recovery/restore-mutations.mjs --check -> tidak ada sisa mutasi (exit 0)
npm run lint       -> exit 0
npm test           -> 1.364/1.364 lulus, 0 gagal (50,6 detik)
npm run build      -> exit 0 (dist/ + api/index.js 772,26 kB)
npm run next:build -> exit 0 (Next.js 15.5.12; /admin/rules-spk & /api/admin/v4 terdaftar)
```

### Belum terbukti

- Eksekusi migrasi `0019`–`0022` pada Postgres staging/produksi belum dijalankan (baru terbukti di PGlite/WASM lokal).
- Uji visual aktual (piksel layar) pada side browser lokal dan alur login admin di `http://localhost:3300/admin/login` menunggu inspeksi langsung pengguna.
- Penambahan role baru (`HR`, `FINANCE`, `PURCHASING`, `ACCOUNTING`, `MAINTENANCE`) di `ROLE_KEYS`, verifikasi SK Gubernur UMK Kalbar 2027, dan keputusan `UPLOAD_TOKEN_SECRET` / OTP pelanggan masih menunggu pemilik.

---

## Blueprint v4 — Gelombang 4: Paritas Vite SPA & Migrasi 0022 Multi-SPK / Rules / Custom Fields (2026-12-28)

### Ringkasan Perubahan

1. **Paritas Penuh Vite SPA (`vercel.json`):**
   - `src/pages/admin/AdminHrPage.tsx` (`/admin/hr`), `src/pages/admin/AdminReceivablesPage.tsx` (`/admin/penagihan`), `src/pages/admin/AdminIncidentsPage.tsx` (`/admin/insiden`), dan `src/pages/admin/AdminOpsExtPage.tsx` (`/admin/aset-training`), terpasang di `src/App.tsx`, `src/lib/route-meta.ts`, dan `src/components/layout/admin-nav.ts`.
2. **Migrasi `0022` (Multi-Item Order, Multi-SPK, Custom Fields, Business Rules, Workflow Definitions):**
   - `db/migrations/0022-multi-spk-rules-custom-fields.sql` (+ `.down.sql` aman yang menolak rollback saat berisi `work_orders`/`business_rules`) & `ensureV4MetaSchema()` di `ensureNeonSchema()` (`server/store.ts`).
   - `server/lib/v4-meta-store.ts` & Express API `server/routes/v4-meta.ts` (dipasang di `server/app.ts`).
   - Tes baru `server/v4-meta-wave4.test.ts` (+2 tes integrasi/PGlite mencakup `0022`, multi-SPK per item, custom field anti-script, business rules allowlist, dan RBAC).

### Verifikasi (dijalankan)

```
node scripts/recovery/restore-mutations.mjs --check -> tidak ada sisa mutasi (exit 0)
npm run lint       -> exit 0
npm test           -> 1.363/1.363 lulus, 0 gagal (49,6 detik)
npm run build      -> exit 0 (dist/ + api/index.js 771,18 kB)
npm run next:build -> exit 0 (Next.js 15.5.12)
```

### Belum terbukti

- Eksekusi migrasi `0019`–`0022` pada Postgres staging/produksi belum dijalankan (baru terbukti di PGlite/WASM lokal).
- Uji visual side browser lokal sedang dijalankan pada server `http://localhost:3300`.
- Penambahan role (`HR`, `FINANCE`, `PURCHASING`, `ACCOUNTING`, `MAINTENANCE`) di `ROLE_KEYS`, verifikasi SK Gubernur UMK Kalbar 2027, dan konfigurasi `UPLOAD_TOKEN_SECRET` / OTP pelanggan masih menunggu keputusan pemilik.

---

## Blueprint v4 — Gelombang 3: Kas/Costing, Aset/Maintenance, Reservasi Stok SPK & Training (2026-12-28)

### Ringkasan Perubahan

1. **Migrasi `0021` & Extended Ops Store:**
   - `db/migrations/0021-finance-assets-training-reservations.sql` (+ `.down.sql` aman yang menolak rollback saat berisi data) & `ensureOpsExtSchema()` di `ensureNeonSchema()` (`server/store.ts`).
   - `server/lib/ops-ext-store.ts`:
     - Akun kas, `cash_transactions` append-only, `expense_requests`, `cash_closings` (wajib `variance_note` minimal 5 karakter bila ada selisih kas — dikunci constraint DB dan validasi server), serta `job_cost_entries` dengan label keyakinan `estimated`/`partial_actual`/`actual_complete`.
     - `assets` & `maintenance_tickets` (membuka tiket otomatis menandai aset `maintenance`/`broken`; `isAssetAvailableForWindow()` menolak penjadwalan bentrok downtime).
     - `stock_reservations` per SPK (`available = physical - reserved`, menolak `409` bila kurang, mendukung `released`/`consumed`).
     - `training_programs` & `employee_competencies` level `L0`–`L4`.
2. **API & UI:**
   - Express API `server/routes/ops-ext.ts` (dipasang di `server/app.ts`) & Next.js Route Handler `app/api/admin/ops-ext/route.ts`.
   - Halaman Next.js `app/admin/aset-training/page.tsx` (`/admin/aset-training`), ditautkan di `app/_components/NextAdminShell.tsx`.
3. **Tes Baru (`server/ops-ext-wave3.test.ts`, +3 tes integrasi/PGlite):**
   - Migrasi `0021` di PGlite (idempoten, constraint selisih kas, rollback guard), confidence job costing, blocking jadwal downtime mesin, tutup kas beralasan, reservasi stok fisik − reservasi (`409` + release + re-reserve), dan RBAC `FIELD_TEAM` ditolak `403`.

### Verifikasi (dijalankan)

```
node scripts/recovery/restore-mutations.mjs --check -> tidak ada sisa mutasi (exit 0)
npm run lint       -> exit 0
npm test           -> 1.361/1.361 lulus, 0 gagal (50,7 detik)
npm run build      -> exit 0 (dist/ + api/index.js 752,13 kB)
npm run next:build -> exit 0 (Next.js 15.5.12)
```

### Belum terbukti

- **Uji visual/interaktif di browser** untuk `/admin/pengaturan/control-center`, `/admin/hr`, `/admin/penagihan`, `/admin/insiden`, dan `/admin/aset-training` belum dilakukan.
- **Migrasi `0019`–`0021`** baru diuji pada PGlite/WASM lokal, belum dijalankan di Postgres staging/produksi.
- **Padanan halaman Vite SPA** untuk HR/Penagihan/Insiden/Aset-Training belum dibuat (Control Center sudah tersedia di Vite + Next.js; API Express seluruhnya siap).
- **Multi-item order / multi-SPK & role tambahan** (`HR`, `FINANCE`, `PURCHASING`, `ACCOUNTING`, `MAINTENANCE`) pada `ROLE_KEYS` masih menunggu gelombang berikutnya.
- **Secret produksi (`ADMIN_SECRET`, `UPLOAD_TOKEN_SECRET` terpisah, `CRON_SECRET`) & verifikasi SK Gubernur UMK Kalbar 2027** masih menunggu tindakan pemilik.

---

## Blueprint v4 — Gelombang 2: Wiring Config, Control Center Vite, HR/Absensi/Payroll, AR & Insiden (2026-12-28)

### Ringkasan Perubahan

1. **Consumer Wiring ke Configuration Registry:**
   - `server/routes/orders.ts` & `app/api/admin/orders/[code]/proofs/route.ts`: kuota revisi default proof kini membaca `design.default_revision_quota` (fallback aman `3`).
   - `server/routes/public.ts` & `app/api/studio/capacity/route.ts`: kapasitas harian studio membaca `production.daily_capacity` (fallback `env.studioDailyCapacity`) dan menyertakan `dailyCapacity` pada respons JSON.
   - `src/lib/workflow.ts`: `workflowAlerts(orders, now, { criticalHours, warningHours })` mendukung ambang SLA kustom Owner.
2. **Paritas Owner Control Center di Vite SPA (`vercel.json`):**
   - `src/pages/admin/AdminControlCenterPage.tsx` di `/admin/pengaturan/control-center`, dipasang di `src/App.tsx`, `src/lib/route-meta.ts`, `src/components/layout/admin-nav.ts`, serta ditautkan dari `src/pages/admin/AdminSettingsPage.tsx`.
3. **Migrasi `0020` & Modul Operasional DB-backed (HR/Payroll, AR/Penagihan, System Incidents):**
   - `db/migrations/0020-hr-ar-incidents.sql` (+ `.down.sql` aman yang menolak rollback saat sudah berisi data) & `ensureOpsSchema()` di `ensureNeonSchema()` (`server/store.ts`).
   - `server/lib/ops-store.ts`: master karyawan (validasi `validateEmploymentRules` PKWT/PKWTT/pemagangan), `attendance_events` append-only + `attendance_adjustments`, lembur (`worker_consented` wajib sebelum approve), cuti, `payroll_periods` (preview otomatis + `UPAH_MINIMUM_SHORTFALL`/`NEEDS_VERIFICATION` + lock/reopen beralasan), AR aging & dispute pause reminder, serta insiden/laporan masalah staf tersanitasi (masking nomor HP & redaksi `Bearer`/password/token).
   - Express API (`server/routes/ops.ts`, dipasang di `server/app.ts`) & Next.js Route Handlers (`app/api/admin/ops/hr/route.ts`, `hr/actions/route.ts`, `receivables/route.ts`, `incidents/route.ts`).
   - UI Next.js: `app/admin/hr/page.tsx` (`/admin/hr`), `app/admin/penagihan/page.tsx` (`/admin/penagihan`), `app/admin/insiden/page.tsx` (`/admin/insiden`), ditautkan di `app/_components/NextAdminShell.tsx`.
4. **Tes Baru (`server/ops-and-config-wiring.test.ts`, +3 tes integrasi/PGlite):**
   - Migrasi `0020` di PGlite (idempoten + rollback guard), `workflowAlerts` SLA kustom, wiring `production.daily_capacity` ke `/api/studio/capacity` (termasuk `loadPercent`), RBAC HR/Payroll/AR/Incidents, validasi PKWT probation, absensi append-only, lembur tanpa consent ditolak, preview payroll + lock `409`, AR dispute pause, dan sanitasi secret/HP pada laporan masalah.

### Verifikasi (dijalankan)

```
node scripts/recovery/restore-mutations.mjs --check -> tidak ada sisa mutasi (exit 0)
npm run lint       -> exit 0
npm test           -> 1.358/1.358 lulus, 0 gagal (48,0 detik)
npm run build      -> exit 0 (dist/ + api/index.js 718,76 kB)
npm run next:build -> exit 0 (Next.js 15.5.12)
```

### Belum terbukti

- **Belum di-commit / belum di-push / belum di-deploy** ke GitHub maupun produksi.
- **Belum diuji visual/interaktif di browser** untuk `/admin/pengaturan/control-center`, `/admin/hr`, `/admin/penagihan`, dan `/admin/insiden`.
- **Migrasi `0019` & `0020`** baru diuji pada PGlite/WASM lokal, belum dijalankan di Postgres staging/produksi.
- **Modul HR/Penagihan/Insiden versi Vite SPA** belum dibuat (saat ini baru Owner Control Center yang memiliki halaman Vite + Next.js; HR/AR/Insiden baru tersedia di Next.js + API Express).
- **Sisa modul roadmap Blueprint v4:** multi-item order/multi-SPK, reservasi stok per SPK, kas/bank & job costing aktual, aset/preventive maintenance mesin, training/kompetensi UI, serta role tambahan (`HR`, `FINANCE`, `PURCHASING`, `ACCOUNTING`, `MAINTENANCE`) di `ROLE_KEYS`.

---

## Blueprint v4 — Audit, Perbaikan P0, Owner Control Center, Rule Engine & Payroll/UMK Engine (2026-12-28)

### Ringkasan Perubahan

1. **Audit Fase 0 & Tahap A (seluruh dokumentasi wajib Bab 18, 44, 59–60):**
   - `docs/CURRENT_STATE_AUDIT.md`, `docs/ROUTES_AND_MODULES.md`, `docs/DATABASE_MAP.md`, `docs/ORDER_WORKFLOW.md`, `docs/IMPLEMENTATION_ROADMAP.md`, `docs/CONFIGURATION_AUDIT.md`, `docs/role-permission-matrix.md` (diperbarui), `docs/OWNER_CONTROL_CENTER.md`, `docs/CONFIG_SCHEMA_REGISTRY.md`, `docs/CONFIGURATION_SECURITY.md`, `docs/WORKFLOW_RULE_BUILDER.md`, `docs/CONFIGURATION_VERSIONING.md`, `docs/CONFIGURATION_TEST_MATRIX.md`, `docs/HARDCODED_BUSINESS_RULES_REMEDIATION.md`, `docs/HR_PAYROLL_RULES.md`.
2. **Perbaikan P0 Keamanan & Paritas Gerbang:**
   - `app/api/admin/orders/[code]/route.ts`: menegakkan `blokirPenyelesaianSpk` (proof/desain/QC/lapangan) saat `status='selesai'` dan membatasi `GET` bagi `FIELD_TEAM` hanya ke pesanan tugas lapangan.
   - `app/api/admin/orders/bulk/route.ts`: menegakkan `canTransition`, `blokirMulaiProduksi`, dan `blokirPenyelesaianSpk` per pesanan beserta peta `errors`.
   - `app/api/admin/orders/[code]/workflow/route.ts`: mewajibkan izin `design:final_check` (menutup bypass `production:update`/`order:review`) dan memakai `sanitizeWorkflowPatch` sehingga `designer`, `folder_url`, alasan revisi, serta `workflow.history` terjaga.
   - `server/routes/drive.ts`: `GET /api/upload/:code` kini memakai `resolveCustomerCaller(req).wa` agar sesi pelanggan bertanda tangan diprioritaskan.
   - `src/lib/rbac.ts`: menambahkan permission granular v4 (`config:*`, `payroll:*`, `hr:manage`, `wage_rules:manage`, `billing:collect`) secara fail-closed (non-`OWNER` hanya mendapat `payroll:view_own` tambahan).
3. **Owner-Configurable Control Center Foundation (Tahap B, Migrasi `0019`):**
   - `db/migrations/0019-config-registry.sql` (+ `.down.sql` aman yang menolak rollback bila sudah berisi data) & sinkronisasi `ensureConfigSchema()` di `ensureNeonSchema()` (`server/store.ts`).
   - `src/lib/config-registry.ts`: 24 definisi awal (10 domain, termasuk 3 guardrail terkunci), resolusi scope deterministik, validasi anti-script, simulasi dampak read-only, cache berbasis `config_version`, export non-secret, dan hash deterministik 64-bit murni JS (bebas `node:*` sehingga aman di bundle client Next.js).
   - `server/lib/config-store.ts`: persistensi PostgreSQL + fallback JSON lokal (`intorma-config.json`), lifecycle draft → publish → rollback non-destruktif, audit append-only, dan master `wage_minimum_rules`.
   - API lengkap ganda di Express (`server/routes/config.ts`, dipasang di `server/app.ts`) dan Next.js (`app/api/admin/config/**`).
   - UI `app/admin/pengaturan/control-center/page.tsx` terhubung dari `app/admin/pengaturan/page.tsx` dan `app/_components/NextAdminShell.tsx`.
4. **Rule Engine Allowlist & Payroll/UMK Engine (Bab 51 & Addendum v3 Bab 31–42):**
   - `src/lib/rule-engine.ts`: evaluator deterministik berbasis allowlist (tanpa `eval`/JS/SQL), deteksi konflik, dan idempotency key.
   - `src/lib/payroll-engine.ts`: aritmetika integer rupiah, referensi Kalbar 2027 berstatus `draft` / `NEEDS_VERIFICATION`, validasi UMK vs struktur skala upah G1–G6, validasi PKWT/PKWTT/pemagangan, kenaikan berkala anti-double-count, lembur `APPROVED_AND_VERIFIED`, THR terpisah (perbaikan kalkulasi tanggal H-7 memakai UTC calendar math agar tidak bergeser 1 hari di zona `Asia/Jakarta`), dan proteksi lock periode.
5. **Pengujian Baru (+28 tes):**
   - `src/lib/config-registry.test.ts`, `src/lib/rule-engine.test.ts`, `src/lib/payroll-engine.test.ts` (15 skenario Bab 42), `server/config-migration-and-api.test.ts` (PGlite `0019` + HTTP Express API), `server/next-security-gates.test.ts` (Route Handler Next.js).

### Verifikasi (dijalankan)

```
node scripts/recovery/restore-mutations.mjs --check -> tidak ada sisa mutasi (exit 0)
npm run lint       -> exit 0
npm test           -> 1.355/1.355 lulus, 0 gagal (42,8 detik)
npm run build      -> exit 0 (dist/ + api/index.js 650,40 kB)
npm run next:build -> exit 0 (Next.js 15.5.12)
```

### Belum terbukti

- **Belum di-commit / belum di-push / belum di-deploy** ke GitHub maupun produksi; seluruh perubahan masih berada di working tree lokal branch `feat/nextjs-migration` (`C:\Users\Deskprint\.gemini\antigravity\scratch\intorma-upgrade`).
- **Uji visual/interaktif di browser** untuk `/admin/pengaturan/control-center` (desktop, tablet, mobile) belum dijalankan pada putaran ini.
- **Eksekusi migrasi `0019` pada Postgres produksi/staging** belum dilakukan (baru terbukti lewat PGlite/WASM lokal).
- **Consumer lama** (`workflow.ts`, `orders.ts`, `env.ts`, `wholesale-tier.ts`, `referral-reward.ts`) belum seluruhnya disambungkan membaca nilai aktif dari `configRepo.resolveValue()`.
- **Modul HR/Payroll penuh** (tabel `employees`, `attendance_events`, `payroll_runs`, `payslips`), **AR/Collection/Invoice**, **Multi-SPK**, **Job Costing**, **Maintenance**, dan **System Health/Incident** belum diimplementasikan (masih di roadmap).
- **Data UMK Kalimantan Barat 2027** masih `draft` (`NEEDS_VERIFICATION`) — wajib dicocokkan dengan salinan SK Gubernur asli sebelum dipakai payroll nyata.
- **Perbaikan `UPLOAD_TOKEN_SECRET` terpisah & OTP pelanggan** tetap menunggu keputusan serta env produksi pemilik.

---

## Putaran ketiga: aplikasi native desktop Tauri 2 + Rust (`c1dba1c`, 2026-12-27)

### Keputusan arsitektur
- Permintaan: "jadikan native app mungkin pkai rust". Dipilih **Tauri 2** (cangkang native Rust + WebView2 di Windows) alih-alih Capacitor/Electron karena binary Rust lebih kecil, memakai WebView sistem, dan proyek Tauri 2 yang sama siap dilanjutkan ke Android/iOS.
- Rilis desktop memuat situs produksi `https://in-torma.vercel.app` di jendela native; backend (Neon, Midtrans, WhatsApp, Drive) tetap di server sehingga **tidak ada secret yang dibundel**. Mode dev memuat `http://localhost:3000` (default `server.ts`; `beforeDevCommand: npm run dev`). URL dapat ditimpa lewat `INTORMA_NATIVE_URL`, hanya `https://...` atau `http://localhost`/`127.0.0.1`/`[::1]`; nilai lain diabaikan dan kembali ke bawaan.
- Tidak ada IPC Tauri yang diekspos ke halaman remote (`dangerousRemoteDomainIpcAccess` tidak dipakai, capability hanya `core:default`).

### Perubahan
- `src-tauri/tauri.conf.json`: `productName: in.torma`, versi `1.0.0` (sama dengan `package.json`), identifier `id.intorma.app`, `frontendDist` produksi, `devUrl` lokal, `beforeDevCommand: npm run dev`, `windows: []` (jendela dibuat Rust agar handler navigasi aktif), tanpa `beforeBuildCommand` (tidak membangun ulang dist lokal).
- `src-tauri/src/lib.rs`: `WebviewWindowBuilder` membuat jendela `main` 1280x820 (minimum 360x600, terpusat, tema gelap, latar `#09090b`), memasang `on_navigation` dan `on_new_window`; tautan `http`/`https`/`mailto`/`tel` ke origin lain dibuka di browser/aplikasi sistem lewat `open::that` di thread terpisah; `window.open`/`target="_blank"` selalu ditolak sebagai jendela WebView baru dan diserahkan ke sistem; skema berbahaya diblokir.
- `src-tauri/src/policy.rs`: kebijakan URL murni + 6 tes Rust (`configured_app_url`, `parse_app_url`, `same_origin`, `decide_navigation`, `is_openable_external`).
- `src-tauri/Cargo.toml` + `Cargo.lock`: paket `intorma` 1.0.0 (edisi 2021), dependensi `tauri = "2"` dan `open = "5"`; tidak ada plugin shell/HTTP bebas. `src-tauri/capabilities/default.json`: `core:default` untuk jendela `main`.
- Ikon merek hasil `npx tauri icon public/pwa-512x512.png`: 52 berkas (desktop `.ico`/`.icns`/PNG, Android mipmap, iOS AppIcon) total ~360 KB.
- `package.json`: skrip `native:dev`, `native:build`, `native:check`, `native:test`; devDependency `@tauri-apps/cli` `^2.13.1`. `src-tauri/README.md`: pemandu build, kebijakan URL, mobile, dan batasan.
- `src/lib/native-app.test.ts`: 4 penjaga Node (skrip native, konfigurasi Tauri + tanpa IPC remote, kebijakan Rust, ikon biner nyata). Total tes Node 1357 -> **1361** (4 penjaga native baru).
- Toolchain Rust lokal: `rustup default stable` memasang Rust 1.101.0 (`%USERPROFILE%\.cargo\bin`, belum ada di PATH default shell); MSVC Build Tools 18 dan WebView2 159 sudah tersedia di mesin ini.

### Verifikasi (dijalankan)
- `cargo test --manifest-path src-tauri/Cargo.toml` -> **6/6 lulus** (lib) + 0 tes bin.
- `npx tauri build` -> exit 0. Artefak: `src-tauri/target/release/intorma.exe`; `.../bundle/msi/in.torma_1.0.0_x64_en-US.msi` (2,72 MiB); `.../bundle/nsis/in.torma_1.0.0_x64-setup.exe` (1,81 MiB).
- **Runtime WebView2 lewat CDP** (`intorma.exe` rilis + `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=...`):
  - Terhadap server lokal (data temp, port 3300, `INTORMA_NATIVE_URL=http://localhost:3300`): target `http://localhost:3300/`, judul "in.torma — Studio Desain & Cetak", viewport 1280x820, `scrollWidth === clientWidth` (1280), `#root` terisi, H1 "Ide kamu,dibikin kelihatan.", 0 error konsol, 0 respons HTTP >= 400; screenshot halaman beranda gelap diperiksa dan cocok dengan merek in.torma. Mengubah hash internal tetap di origin aplikasi; `javascript:` diblokir (href tidak berubah).
  - Tanpa override (default rilis): target `https://in-torma.vercel.app/` (hanya GET), judul dan H1 termuat, `#root` terisi, `scrollWidth === clientWidth` 1280, 0 error konsol.
- `npm run lint` -> exit 0; `npm test` -> **1361/1361 lulus, 0 gagal**; `npm run build` -> exit 0. `api/index.js` metadata `c1dba1c` di-commit bersama dokumen ini.

### Uji mutasi native (setelah commit `c1dba1c`)
Dijalankan dengan `scripts/recovery/run-mutation.mjs`; **8/8 mutasi menggigit**:
- MN1 `is_openable_external` selalu true (skema berbahaya dianggap aman) -> 1 tes Rust gagal.
- MN2 aturan HTTP loopback dihapus -> 1 tes Rust gagal.
- MN3 origin sama tidak lagi diizinkan di WebView -> 1 tes Rust gagal.
- MN4 URL produksi diubah ke host lain -> 2 tes Rust gagal.
- MN5 `NewWindowResponse::Deny` diubah menjadi `Allow` (pop-up WebView diizinkan) -> penjaga Node gagal.
- MN6 `frontendDist` diubah ke `../dist` -> penjaga Node gagal.
- MN7 capability diberi izin `shell:allow-open` -> penjaga Node gagal.
- MN8 skrip `native:build` diubah menjadi `tauri build --no-bundle` -> penjaga Node gagal.
- Semua dipulihkan otomatis; `node scripts/recovery/restore-mutations.mjs --check` -> bersih (exit 0). Gerbang penuh diulang setelah pemulihan: lint exit 0, test 1361/1361 lulus 0 gagal, cargo test 6/6 lulus, build exit 0.

### Belum terbukti
- **Target mobile Android/iOS belum diinisialisasi.** Mesin ini tidak punya Android SDK/NDK (hanya JDK 21) dan iOS butuh macOS/Xcode. Ikon Android/iOS sudah disiapkan, tetapi `npx tauri android init`/`ios init`, build APK/IPA, dan uji perangkat belum dijalankan.
- **Hanya Windows x64 yang dibangun.** MSI dan NSIS ada di `src-tauri/target/release/bundle/` (diabaikan git), belum diuji instalasi/upgrade dari installer pada mesin bersih; macOS (`dmg`)/Linux (`deb`/`AppImage`) belum dibangun. Installer **belum ditandatangani** (SmartScreen akan memperingatkan).
- **Fitur WebView2 lanjutan belum diuji runtime:** unggah/unduh berkas (Google Drive), pop-up/redirect pembayaran Midtrans, dialog cetak nota (`window.print`), klik nyata tautan WhatsApp/mailto/tel yang membuka aplikasi sistem, Web Push/service worker, serta persistensi localStorage antar-restart. Bukti CDP terbatas pada render, routing hash, dan blokir `javascript:`.
- **Push & deploy terverifikasi (tindak lanjut).** Setelah kredensial GitHub valid tersedia, `git push origin main` mendorong `79370b0..9ca36d3` (termasuk `c1dba1c`, `02c3cc9`, `b3d6fe7`, `0f5dc15`, `9ca36d3`). `GET https://in-torma.vercel.app/api/health` -> `ok:true`, `db:"postgres"`, `build.commit:"9ca36d33"`, `builtAt:"2026-12-27T14:15:59.983Z"`; `GET /api/admin/customers/followups` tanpa auth -> 401 (kode endpoint baru sudah termuat di produksi). `intorma.exe` rilis default dijalankan ulang lewat CDP setelah deploy: memuat `https://in-torma.vercel.app/`, H1 dan `#root` termuat, `scrollWidth === clientWidth` 1280, 0 error konsol (hanya GET).
- Tidak ada mode offline/backend lokal tertanam; aplikasi native membutuhkan koneksi ke backend produksi.

---

## Putaran kedua: upgrade dependensi mayor & Jurnal Follow-Up Pelanggan (2026-12-27)

### Upgrade dependensi mayor (`02c3cc9`)
- `three` dan `@types/three` -> `0.188.0`; `helmet` -> `9.0.0`; `motion` -> `15.0.3`; `@fontsource-variable/geist` -> `6.0.1`; `@types/node` -> `26.6.12`.
- TypeScript sengaja dipertahankan di `5.9.3`: TypeScript 7.x belum diuji dengan Next.js 16 dan tipe-tipe repo ini.
- Verifikasi: `npm audit` -> 0 vulnerabilities; `npm run lint` -> exit 0; `npm test` -> 1339/1339 lulus, 0 gagal; `npm run build` -> exit 0; `npm run next:build` -> exit 0. `api/index.js` diregenerasi dan ikut di-commit.

### Fitur baru - Jurnal Follow-Up Pelanggan (`b3d6fe7`)
- **Mesin murni** `src/lib/customer-followup.ts`: empat hasil resmi (`terhubung`, `minat`, `tidak_terjawab`, `tidak_minat`), validasi input lewat `parseCustomerFollowUpInput` (catatan maks. 280 karakter, jadwal berikutnya opsional dalam bentuk tanggal saja atau ISO dan tidak boleh di masa lalu), `indexCustomerFollowUps` (nomor WhatsApp dinormalisasi `62...`, urut terbaru dulu, tanpa memutasi input), dan `summarizeCustomerFollowUps` (total catatan, pelanggan unik, jadwal terlambat, jatuh tempo <= 7 hari; hanya jadwal terbaru per pelanggan yang dihitung).
- **Skema aditif** `db/migrations/0019-customer-followups.sql` (+ `.down.sql`) membuat tabel `customer_follow_ups` dengan constraint `outcome` dan dua indeks. DDL yang sama ditambahkan ke `ensureNeonSchema()` di `server/store.ts` **di luar** blok `if (!hasOrders)` agar database produksi lama ikut dibuatkan saat deploy. Paritas migrasi vs runtime diuji di PGlite (`server/customer-followup-schema.test.ts`, termasuk idempotensi, rollback, dan penolakan outcome asing).
- **Penyimpanan** `server/store.ts`: `customerFollowUps` di state JSON lokal (dipotong 10.000 catatan) serta `getCustomerFollowUps({ customerWa?, limit? })` dan `createCustomerFollowUp(...)` untuk jalur JSON maupun SQL (id `cfu-...`, nomor WA dan catatan dinormalisasi/dirapikan, validasi hasil, jadwal disimpan sebagai ISO). Jalur SQL asli diuji dengan PGlite (`server/customer-followup-store.test.ts`).
- **Izin & API**: izin baru `customers:followup` hanya untuk `OWNER` (semua izin) dan `ADMIN`; `DESIGNER`, `PRODUCTION`, `INVENTORY_QC`, `FIELD_TEAM` tidak mendapatkannya. Endpoint `GET`/`POST /api/admin/customers/followups` memakai `checkAdminPermission(..., 'customers:followup')`; `POST` memvalidasi input murni, membalas 404 untuk pelanggan tak dikenal, dan mencatat audit `CUSTOMER_FOLLOWUP_LOGGED` (nomor pelanggan tidak mentah karena disamarkan `addAudit`). Dashboard hanya membawa `customerFollowUps` + `canFollowUpCustomers` untuk role berizin; role lain menerima `[]` dan `false`.
- **UI** `src/pages/admin/AdminCustomersPage.tsx`: kartu ringkasan "Jurnal Follow-Up" (total, terlambat, jatuh tempo) hanya untuk role berizin, bagian "Jurnal Follow-Up / Riwayat Kontak" di drawer pelanggan dengan formulir hasil + catatan + jadwal berikutnya, linimasa catatan terbaru dengan penanda "Lewat jadwal"/"Berikutnya", status simpan jujur (`role="alert"`/`role="status"`), kontrol `min-h-11` (44px), bentuk `rounded-bl-none`, dan teks tombol aksen `text-[var(--on-accent)]`. Role tanpa izin melihat keterangan bahwa mereka tidak dapat mencatat follow-up.
- **Tes baru (+18 tes; 1339 -> 1357)**: `src/lib/customer-followup.test.ts` (5 tes murni), `src/lib/customer-followup-ui.test.ts` (3 penjaga UI), `server/customer-followup-schema.test.ts` (3 tes PGlite), `server/customer-followup-store.test.ts` (1 tes PGlite), `server/lib/rbac.test.ts` (+1 tes izin), `server/routes/customer-followups.test.ts` (4 tes integrasi HTTP: 401, normalisasi/audit/dashboard, validasi 400/404, role 403 + dashboard tidak bocor), serta `server/schema-legacy-db.test.ts` (diperluas untuk `customer_follow_ups`).
- Verifikasi gerbang: `npm run lint` -> exit 0; `npm test` -> 1357/1357 lulus, 0 gagal; `npm run build` -> exit 0 (`api/index.js` 590,58 kB; metadata `b3d6fe75` di-commit bersama dokumen ini).

### Uji mutasi (setelah commit `b3d6fe7`)
Dijalankan dengan `scripts/recovery/run-mutation.mjs` (spesifikasi di luar repo, setiap pemulihan diverifikasi byte-identik); **17/17 mutasi menggigit**:
- M80 validasi panjang catatan (280) dihapus -> tes murni gagal.
- M81 validasi tanggal lampau (input tanggal) dihapus -> tes murni gagal.
- M82 urutan linimasa follow-up dibalik -> tes murni gagal.
- M83 ringkasan memakai jadwal terlama per pelanggan -> tes murni gagal.
- M84 validasi hasil follow-up asing dilewati di parser -> tes rute gagal (tidak lagi 400).
- M85 izin `customers:followup` dicabut dari `ADMIN` -> tes RBAC gagal.
- M86 cek pelanggan tak dikenal (404) dilewati -> tes rute gagal.
- M87 aksi audit `CUSTOMER_FOLLOWUP_LOGGED` diubah -> tes rute gagal (audit tidak ditemukan).
- M88 dashboard selalu mengambil jurnal tanpa cek izin -> tes rute role DESIGNER gagal (bocor).
- M89 filter `?wa=` tidak valid tidak ditolak 400 -> tes rute gagal.
- M90 POST follow-up dicek dengan izin `dashboard:own` -> tes rute gagal (DESIGNER lolos).
- M91 normalisasi WA di `createCustomerFollowUp` SQL dihapus -> tes PGlite gagal. (Percobaan pertama target tidak cocok karena indentasi sehingga dilaporkan "tidak bisa disimpulkan"; target diperbaiki, diverifikasi berubah, lalu menggigit.)
- M92 tipe kolom `next_follow_up_at` di DDL `ensureNeonSchema()` diubah -> tes paritas skema gagal.
- M93 pemetaan `customerFollowUps` dari berkas JSON dikosongkan -> tes rute gagal (POST 201 tetapi GET kosong).
- M94 gate izin formulir follow-up dihapus (`canManageFollowUps = true`) -> penjaga UI gagal.
- M95 tombol simpan follow-up kehilangan `text-[var(--on-accent)]` -> penjaga UI gagal.
- M96 target sentuh tombol simpan follow-up diturunkan ke `min-h-9` -> penjaga UI gagal.
- Setiap mutasi dipulihkan otomatis; `node scripts/recovery/restore-mutations.mjs --check` -> bersih (exit 0). Gerbang penuh diulang setelah pemulihan: lint exit 0, test 1357/1357 lulus 0 gagal, build exit 0.

### Belum terbukti
- **Push & deploy putaran kedua: selesai (tindak lanjut).** Token GitHub yang diberikan sebelumnya ditolak (`401 Bad credentials`); setelah kredensial valid tersedia, seluruh commit `1976561..9ca36d3` berhasil di-push ke `origin/main` dan produksi terverifikasi lewat `GET /api/health` melaporkan `build.commit:"9ca36d33"` (lihat bagian putaran ketiga).
- **Tabel `customer_follow_ups` belum diverifikasi langsung di Neon produksi.** Bukti skema baru dari PGlite dan tes mock `ensureNeonSchema()`; setelah deploy, `GET /api/admin/customers/followups` tanpa auth mengembalikan 401 (kode baru termuat), tetapi isi tabel/DDL nyata di Neon tidak dapat dibaca tanpa kredensial DB/admin (verifikasi produksi GET-only).
- **Render browser UI follow-up belum diukur.** Penjaga UI (`customer-followup-ui.test.ts`) bersifat statis atas sumber; drawer, formulir, linimasa, dan tata letak 320/390/768/1280 px belum diuji di Chromium/CDP, belum ada screenshot/konsol, dan belum diuji dengan akun role ADMIN/DESIGNER nyata.
- **Next.js 16.5.3** hanya lolos `next:build`; runtime `next start` dan cutover aplikasi Next.js paralel tetap belum diuji. Produksi memakai SPA Vite.
- Alur pesanan/pembayaran tidak diubah dan tidak diuji ulang di luar suite yang ada; verifikasi produksi tetap GET-only dan tidak ada data pelanggan nyata yang disentuh.

---

## Update repo, upgrade dependensi & fitur Intelijen Pelanggan (2026-12-27)

### Update repo
- Repo kerja sebelumnya tertinggal di `695ea10`; `git fetch` + `git pull --ff-only origin main` memajukan ke `1d8380e` (2026-12-26). Perubahan lama pada dokumen ini tetap disimpan di `stash@{0}` dan tidak dipop.
- Dua salinan repo bersarang (`intorma/`, `anti-ai/`) dipindahkan ke luar repo (tidak dihapus) agar working tree bersih; `npm install` dijalankan ulang (Node v26.3.1, npm 11.16.0).

### Upgrade dependensi (`e1dc024`)
- `npm audit` awal: 7 advisory (4 moderate, 2 high, 1 critical) pada `next` (termasuk `postcss` bawaan dan `sharp`), serta `glob`/`minimatch` lewat `workbox-build`.
- `npm update` menaikkan paket dalam rentang semver; `next` dinaikkan ke `16.5.3` (dari 15.5.x), React/React DOM ke `19.3.1`, Vite ke `8.4.6`, PostCSS ke `8.5.35`. Override `glob` `^14.0.9` dipakai untuk jalur `workbox-build` tanpa menurunkan `vite-plugin-pwa`.
- Typegen Next 16 memperbarui `tsconfig.json` (`jsx: react-jsx`, include `.next/dev/types`) dan `next-env.d.ts`.
- Verifikasi: `npm audit` -> 0 vulnerabilities; `npm run lint` -> exit 0; `npm test` -> 1327/1327 lulus; `npm run build` -> exit 0 (api 581,59 kB); `npm run next:build` -> exit 0.

### Fitur - Intelijen Pelanggan di `/admin/pelanggan` (`36ccec7`)
- Mesin murni baru `src/lib/customer-intel.ts` menggabungkan `rfm-engine`, `churn-predictor`, dan `crm-segment`: skor RFM 1-5, risiko churn 0-100, segmen VIP/Repeat/Berisiko/Baru, prioritas follow-up (TINGGI/SEDANG/RENDAH), skor prioritas, alasan, serta draf pesan follow-up WhatsApp yang deterministik. `rankCustomersByFollowUp`, `compareCustomerIntelPriority`, dan `summarizeCustomerIntel` disediakan untuk pengurutan dan ringkasan.
- `src/pages/admin/AdminCustomersPage.tsx`: panel ringkasan Intelijen Pelanggan (perlu follow-up, risiko churn tinggi, VIP), filter segmen dengan jumlah dan status `aria-pressed`, urutan prioritas/belanja/terbaru, badge segmen dan risiko di kartu mobile/tabel desktop, empty state dengan reset filter, serta drawer pelanggan berisi skor RFM, progress risiko churn, tombol kirim WhatsApp memakai draf follow-up, dan tombol salin draf lewat `copyText` yang melaporkan kegagalan. Semua kontrol baru memakai target sentuh minimal 44px (`min-h-11`) dan bentuk `rounded-bl-none`.
- Tes baru: `src/lib/customer-intel.test.ts` (8 tes) dan `src/lib/customer-intel-ui.test.ts` (4 penjaga integrasi UI).
- Verifikasi gerbang: `npm run lint` -> exit 0; `npm test` -> 1339/1339 lulus, 0 gagal; `npm run build` -> exit 0.

### Uji mutasi (setelah commit `36ccec7`)
Dijalankan dengan `scripts/recovery/run-mutation.mjs`; **5/5 mutasi menggigit**:
- M-ci-1 menurunkan VIP+PERHATIAN dari TINGGI ke SEDANG -> tes prioritas gagal.
- M-ci-2 menumpuk saran churn pada draf prioritas RENDAH -> tes draf follow-up gagal.
- M-ci-3 membalik urutan skor prioritas -> tes ranking gagal.
- M-ci-4 mengecilkan chip filter ke `min-h-6` -> penjaga UI gagal.
- M-ci-5 menghapus draf follow-up dari tautan WhatsApp -> penjaga UI gagal.
- Setiap mutasi dipulihkan otomatis oleh skrip; `node scripts/recovery/restore-mutations.mjs --check` -> bersih (exit 0). Gerbang penuh diulang setelah pemulihan: lint exit 0, test 1339/1339 lulus 0 gagal, build exit 0.

### Push & verifikasi produksi (setelah commit `79370b0`)
- `git push origin main` berhasil: `1d8380e..79370b0 main -> main` (3 commit: `e1dc024`, `36ccec7`, `79370b0`). Token GitHub diberikan pemilik saat sesi berjalan, tidak disimpan di repo/konfigurasi git.
- Auto-deploy Vercel terverifikasi lewat `GET https://in-torma.vercel.app/api/health?cb=...` (hanya GET): `ok:true`, `db:"postgres"`, `gateways.midtrans:true`, `wa:true`, `drive:true`, `build.commit:"79370b0a"`, `builtAt:"2026-12-27T13:30:10.008Z"`, `uptimeSec:24`.

### Belum terbukti
- Render interaktif panel Intelijen Pelanggan di browser (320/390/768/1280 px) belum diukur pada putaran ini; belum ada bukti screenshot/DOM atau uji konsol browser.
- Halaman `/admin/pelanggan` dengan data nyata atau sesi admin produksi belum dibuka; verifikasi produksi tetap GET-only.
- Fitur hanya menyentuh frontend admin dan memakai ulang mesin murni yang sudah ada; alur pesanan/pembayaran/API tidak diubah dan tidak diuji ulang di luar suite yang ada.
- Next.js 16.5.3 lolos `next:build`, tetapi runtime `next start` dan cutover aplikasi Next.js paralel belum diuji; produksi tetap memakai SPA Vite.

---

## Massive Upgrade Gelombang Lanjutan — 25 Gelombang (2026-12-25)

### Ringkasan Perubahan (Gelombang 1–25)

- **Gelombang 1–5 — Widget Interaktif Bundling, Express & DP**:
  - `src/components/ui/BundleShowcase.tsx` (kartu paket bundling hemat di `HomePage.tsx`)
  - `src/components/ui/ExpressTierPicker.tsx` (pemilih kecepatan pengerjaan)
  - `src/components/ui/InstallmentPreview.tsx` (simulasi DP 30/50/70/100% di `CalculatorPage.tsx`)
- **Gelombang 6–10 — Utilitas Pre-press & Produksi**:
  - `src/lib/color-hex-utils.ts` (HEX ↔ RGB ↔ CMYK + deteksi rich black)
  - `src/lib/text-print-check.ts` (pengecek spasi ganda, tanda baca, kapital berlebihan, nomor HP pendek)
  - `src/lib/font-size-distance.ts` (ukuran huruf minimum berdasarkan jarak pandang)
  - `src/lib/file-name-cleaner.ts` (standarisasi nama file produksi)
  - `src/lib/bleed-preset.ts` (preset bleed & safe margin percetakan)
- **Gelombang 11–15 — Share Nota & Analitik Pelanggan**:
  - `src/components/ui/OrderShareButton.tsx` (Web Share API + fallback clipboard di `NotaPage.tsx`, ikon `Send` dari `d2-icons.ts`)
  - `src/lib/faq-quick-picks.ts`, `src/lib/review-insights.ts`, `src/lib/portal-summary.ts`
- **Gelombang 16–20 — Intelijen Operasional Admin**:
  - `src/lib/production-bottleneck.ts`, `src/lib/cashflow-summary.ts`, `src/lib/vendor-score.ts`, `src/lib/order-sla-risk.ts`, `src/lib/csv-safe.ts`
- **Gelombang 21–25 — Tes, Verifikasi, Commit & Push**:
  - Tes baru: `src/lib/upgrade-wave3-batch-b.test.ts`, `src/lib/upgrade-wave3-batch-cd.test.ts` (10 tes; sempat menemukan regex nomor pendek di `text-print-check.ts`, sudah diperbaiki dan seluruh 10/10 lulus).
  - `npm run lint` (`tsc --noEmit`) → exit 0
  - `npm test` → 1.291/1.292 pada eksekusi penuh + 10/10 pada eksekusi ulang tes target setelah perbaikan regex `text-print-check.ts` (0 gagal)
  - `npm run build` (`build:web` + `build:api`) → exit 0

### Belum terbukti

- Uji visual interaktif pada perangkat fisik iOS Safari / Android Chrome belum dilakukan pada putaran ini.

---

## Massive Upgrade — 25 Gelombang Tambahan (2026-12-25)

### Ringkasan Perubahan (Gelombang 1–25)

- **Gelombang 1–5 — Mesin Harga & Estimasi**:
  - `src/lib/promo-simulator.ts` (simulasi margin diskon promo, break-even qty, peringatan rugi/margin tipis)
  - `src/lib/bundling-engine.ts` (paket bundling hemat UMKM/event/kemasan)
  - `src/lib/express-tier.ts` (kalkulator biaya prioritas Reguler, Express 24 Jam, Kilat Hari Sama)
  - `src/lib/bulk-quote-compare.ts` (tabel tier kuantitas grosir 10–500 pcs & penanda best value)
  - `src/lib/payment-installment.ts` (skema DP 30/50/70/100% & sisa tagihan)
  - Tes: `src/lib/pricing-upgrade-batch-a.test.ts` (5 tes)
- **Gelombang 6–10 — Pre-press & Produksi Cetak**:
  - `src/lib/artwork-validator.ts` (validator DPI efektif & kecocokan rasio aspek file cetak)
  - `src/lib/banner-layout.ts` (tata letak mata ayam, selongsong, & estimasi berat spanduk)
  - `src/lib/packaging-cost.ts` (estimasi biaya kemasan & bubble wrap)
  - `src/lib/sheet-nesting.ts` (optimizer pcs per lembar A3+/Plano normal vs rotasi 90°)
  - `src/lib/ink-coverage.ts` (estimasi konsumsi tinta mL & biaya)
  - Tes: `src/lib/prepress-upgrade-batch-b.test.ts` (5 tes)
- **Gelombang 11–15 — Customer Self-Service & Mobile UX**:
  - `src/lib/order-checklist.ts` (checklist kesiapan file cetak)
  - `src/components/ui/ArtworkChecklistModal.tsx` (modal/bottom-sheet checklist + cek DPI cepat)
  - `src/components/ui/BulkTierTable.tsx` (grid tier harga grosir responsif)
  - `src/lib/order-share-card.ts` (ringkasan teks pesanan siap bagikan)
  - `src/lib/search-history.ts` (riwayat pencarian katalog di `localStorage`)
  - Tes: `src/lib/customer-ux-batch-c.test.ts` (3 tes)
- **Gelombang 16–20 — Admin Ops & Analitik**:
  - `src/lib/deadline-alerts.ts` (klasifikasi urgensi deadline & skor prioritas antrean)
  - `src/lib/daily-report.ts` (generator laporan harian WA siap kirim ke Owner)
  - `src/lib/customer-segment.ts` (segmentasi VIP/Repeat/Aktif/Baru/Pasif)
  - `src/lib/stock-forecast.ts` (ramalan habis stok & rekomendasi reorder)
  - `src/lib/export-json-backup.ts` (snapshot JSON tervalidasi dengan checksum FNV-1a)
  - Tes: `src/lib/admin-ops-batch-d.test.ts` (5 tes)
- **Gelombang 21–24 — Integrasi UI & Polish Mobile**:
  - `OrderPage.tsx`: tombol **Cek file** membuka `ArtworkChecklistModal`
  - `CalculatorPage.tsx`: menampilkan `BulkTierTable` untuk layanan `per_unit`
  - `CatalogPage.tsx`: chip **Riwayat cari** dari `search-history.ts` + tombol hapus
  - `ScrollToTopButton.tsx` terpasang di `App.tsx` (di atas bottom nav dengan safe-area)
- **Gelombang 25 — Verifikasi Penuh**:
  - `npm run lint` (`tsc --noEmit`) → exit 0
  - `npm test` → **1.282/1.282 lulus, 0 gagal** (exit 0)
  - `npm run build` (`build:web` + `build:api`) → exit 0

### Belum terbukti

- Uji visual interaktif di perangkat fisik iOS Safari / Android Chrome untuk bottom-sheet modal baru, `BulkTierTable`, dan `ScrollToTopButton` belum dijalankan.
- Perubahan belum di-commit/push ke GitHub.

---

## Upgrade & Perbaikan Mobile UI/UX — 10 Gelombang (2026-12-25)

### Ringkasan Perubahan (Gelombang 1–10)

1. **Gelombang 1 — Stacking overlay & modal mobile**:
   - Menurunkan `z-[9999]` pada `MobileBottomNav.tsx` dan `AdminShell.tsx` (`admin-mobile-bottom-nav`) ke `z-40` agar tidak menutupi drawer (`z-[90]`), popover (`z-[70]`), `StudioModal` (`z-[95]`), `ConfirmationDialog` (`z-[100]`), `CommandPalette` (`z-[110]`), dan `Toast` (`z-[120]`).
   - Memindahkan `StudioModal` dan `ConfirmationDialog` ke `createPortal(..., document.body)` dengan tampilan bottom-sheet di layar kecil, drag-handle indikator, safe-area inset bawah, body scroll lock, backdrop dismiss, dan tombol tutup `>= 44px`.
   - Memperluas target sentuh tombol tutup `Toast.tsx` (`before:-inset-1.5`) serta posisi safe-area.
2. **Gelombang 2 — Input mobile, drawer & bottom nav**:
   - `Input.tsx`: `text-base sm:text-sm` mencegah auto-zoom iOS Safari saat fokus; dropdown `Select` dibatasi `max-h-[min(15rem,48dvh)]` dengan `overscroll-contain`.
   - `Header.tsx`: drawer mobile dinaikkan ke `z-[90]`, padding bawah safe-area agar tema/WhatsApp tidak tertimpa, popover keranjang `z-[70]`.
   - `MobileBottomNav.tsx`: label dinaikkan ke `text-[11px]` dengan kontras `--accent-on-soft` saat aktif dan umpan balik `active:scale-95`.
   - Menambahkan tes penjaga `src/lib/mobile-overlay-stacking.test.ts` (4 tes).
3. **Gelombang 3 — Chat mobile & balasan cepat**:
   - `ChatPage.tsx`: tinggi kontainer dinamis berbasis `100dvh` agar kolom tulis tidak terdorong keluar layar di ponsel pendek.
   - `ChatWorkspace.tsx`: `text-base sm:text-sm` pada composer, padding safe-area bawah, dan baris chip **balasan cepat** untuk pelanggan & admin saat composer kosong.
4. **Gelombang 4 — Sticky CTA bar di Kalkulator & Order**:
   - `CalculatorPage.tsx` & `OrderPage.tsx`: bilah sticky mobile (`md:hidden`) di atas bottom nav yang menampilkan estimasi/total langsung dan tombol aksi utama (`Pesan` / `Kirim Pesanan` + shortcut WhatsApp di kalkulator).
5. **Gelombang 5 — Katalog, Lacak & Nota mobile**:
   - `CatalogPage.tsx`: filter kategori horizontal scroll di mobile (`flex-nowrap overflow-x-auto sm:flex-wrap`) dan perluasan target sentuh `>= 44px` pada tombol salin tautan & favorit kartu.
   - `TrackPage.tsx`: riwayat kode pesanan `Terakhir dicek` menjadi strip horizontal scroll dengan chip `comfort-target`.
   - `NotaPage.tsx`: tombol kembali `min-h-11`, bar aksi responsif, dan perataan nomor referensi yang rapi di layar sempit.
6. **Gelombang 6 — Fitur baru: Panduan Pilih Bahan (`PrintGuideModal`)**:
   - Modul murni `src/lib/print-guide.ts` + tes `src/lib/print-guide.test.ts` (6 tes) untuk rekomendasi bahan cetak (Flexi 280/340/440, Vinyl, Chromo, Art Carton 260/310, DTF, Albatros) berdasarkan kebutuhan, lokasi indoor/outdoor, dan anggaran.
   - Terintegrasi ke `CalculatorPage.tsx` dan `OrderPage.tsx` lewat `src/components/ui/PrintGuideModal.tsx`.
7. **Gelombang 7 — Admin mobile & Command Palette**:
   - `AdminShell.tsx`: menambahkan tombol ikon pencarian `CommandPalette` khusus mobile (`sm:hidden`, target sentuh `>= 44px`).
   - `CommandPalette.tsx`: `z-[110]`, posisi aman terhadap keyboard virtual (`mt-[max(1rem,env(safe-area-inset-top))] sm:mt-[10vh]`), input `text-base sm:text-sm`, item `min-h-11`.
8. **Gelombang 8 — Fitur baru: Pembentuk Pesan WhatsApp**:
   - Modul murni `src/lib/wa-quote-builder.ts` + tes `src/lib/wa-quote-builder.test.ts` (5 tes) untuk konfirmasi pesanan, info siap ambil, pengingat pembayaran, dan follow-up penawaran.
9. **Gelombang 9 — Beranda & Footer**:
   - `HomePage.tsx`: strip akses cepat `Pesanan terakhir` bagi pengunjung kembali yang memiliki riwayat di `localStorage`.
   - `Footer.tsx`: padding bawah `pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))]` agar aman dari indikator home iOS/Android dan bottom nav.
10. **Gelombang 10 — Verifikasi penuh**:
    - `node scripts/recovery/restore-mutations.mjs --check` → `tidak ada sisa mutasi.` (exit 0)
    - `npm run lint` (`tsc --noEmit`) → exit 0
    - `npm test` → **1.264/1.264 lulus, 0 gagal** (exit 0)
    - `npm run build` (`build:web` + `build:api`) → exit 0 (`dist/` + `api/index.js` segar)

### Belum terbukti

- Uji visual interaktif di perangkat fisik iOS Safari / Android Chrome (termasuk perilaku keyboard virtual, safe-area notch/home indicator nyata, dan animasi bottom-sheet) belum dijalankan pada putaran ini.
- Perubahan belum di-commit/push ke remote GitHub karena menunggu konfirmasi pemilik repositori.

---

## Redesain beranda: pencarian cepat + pintasan (2026-12-19)

### Permintaan

Pemilik: "redesain ui ux beranda yang sampah ini" (gambar tidak bisa dibaca agen teks).
Arah dipilih sendiri sesuai AGENTS.md §3-4: memperbaiki UX yang terukur, bukan kosmetik buta.

### Perubahan

- Hero beranda (`src/pages/customer/HomePage.tsx`):
  - **Kotak pencarian** (`role="search"`) yang meneruskan kata kunci ke katalog lewat
    `?q=` (di-encode). Pengguna tidak perlu membuka katalog dulu untuk mencari layanan.
  - **Empat pintasan cepat** (Buat pesanan, Hitung cetak, Lacak pesanan, Lihat katalog) tepat
    di bawah hero, 2 kolom di HP dan 4 kolom di layar lebar.
  - Baris kepercayaan ("Harga terbuka · Garansi revisi · File aman"), aksen jingga pada garis
    bawah judul (sebelumnya hitam), dan titik status hero memakai warna `--success`.
  - Bagian lain (statistik, marquee, katalog unggulan, alasan, ulasan, kartu BCA, FAQ, CTA)
    dipertahankan; struktur `<li>` + `<BlurFade>`, `<dl>/<dt>/<dd>`, dan `NumberTicker`
    yang dikunci tes lama tetap utuh.
- Tes penjaga baru `src/lib/home-redesign.test.ts` (2 tes): pencarian memakai
  `encodeURIComponent` dan `navigate`, serta keempat pintasan menunjuk rute yang ada.
- Uji mutasi M129: baris `navigate(q ? ... )` diganti `navigate('/katalog')` → tes gagal
  (MENGGIGIT), berkas dipulihkan byte-identik.

### Verifikasi (dijalankan)

```
npm run lint   -> exit 0
npm test       -> 823/823 lulus (821 + 2), 0 gagal
npm run build  -> exit 0
```

Audit render lokal (preview HTML hasil build di-inline, tanpa browser interaktif):
`scrollWidth === clientWidth` di lebar 320 dan 390; h1 "Ide kamu, dibikin kelihatan.",
kotak pencarian ada, dan delapan label pintasan (4 judul + 4 keterangan) ter-render.

### Belum terbukti

- **Screenshot tidak bisa dibaca** oleh model ini (teks saja), jadi penilaian "lebih bagus"
  secara visual tidak bisa saya klaim; yang terbukti hanya struktur, tanpa overflow, dan tes.
- Gambar yang dikirim pemilik (4 lampiran) tidak dapat saya lihat; permintaan spesifik di
  dalamnya ("pakai ini", "logic ini", "perbaiki ini") belum tentu terjawab. Kirim teksnya
  bila masih ada yang salah.
- Ukuran target sentuh di beranda masih 38 elemen < 44px pada 320px (mayoritas tautan footer
  dan tombol header lama, bukan bagian baru); belum diaudit ulang satu per satu.
- Perubahan belum diverifikasi di produksi pada putaran ini.

### Lanjutan: lencana peran sidebar jadi ikon

Pemilik: "di sidebar kan ada bagde owner/pemilik nah untuk semua bagde ganti dengan icon aja".

- `AdminShell.tsx`: lencana teks `ROLE_LABELS[workspaceRole]` diganti ikon per peran
  (`ROLE_ICONS`: mahkota, perisai, pena, printer, kotak), lingkaran 32px dengan area sentuh
  `::before` 44px. Nama peran tetap di `title` dan `aria-label`, jadi ikon tidak menjadi
  satu-satunya pembawa makna.
- `src/lib/admin-sidebar-badge.test.ts` (1 tes) mengunci: teks peran tidak dirender langsung,
  ikon dipilih dari peta, aria-label memuat nama peran, dan area sentuh tetap ada.
- Mutasi M130: `ROLE_ICONS[workspaceRole]` → `ROLE_ICONS.OWNER` → MENGGIGIT, pulih byte-identik.
- Verifikasi: lint 0, `npm test` 824/824 lulus, build 0.

---

## Fitur — Template desain, Konversi Data, Alat Stiker multi-format + audit browser (`2096898`..`897245e`, 2026-12-18)

### Permintaan

Permintaan pemilik: "sempurnakan fitur in.torma", termasuk "bikin kan fitur ubah file jenis apa pun jadi data excel" dan "lanjutkan juga untuk fitur tools lain" (referensi tampilan `https://stk-und.vercel.app/`, tanpa menyalin data pelanggan: semua nama pada tes/audit sintetis). Batas yang dipegang: tema gelap default aksen jingga, kartu BCA tetap 8,7 x 5,5 cm, URL/alur pembayaran tidak berubah, target sentuh minimal 44px, tanpa overflow horizontal di 320/360/390/768/1280, tanpa API berbayar atau secret baru.

### Perubahan

- **Template desain Alat Stiker** (`2096898`, `7e88c7e`, `1a420ad`, `0aecfaf`):
  - `src/lib/sticker/template.ts`: format JSON `kind: 'intorma-sticker-template'`, `version: 1`, `name`, `createdAt`, `settings: StickerSettings`. Hanya pengaturan tampilan (font, bentuk, warna, padding, tata letak, mode PDF) yang disimpan; daftar nama tidak pernah masuk template agar berkas aman dibagikan. Berkas masukan divalidasi ketat (id pilihan dikenal, warna aman, angka diklem ke batas wajar, versi/format salah ditolak dengan pesan). `tambahTersimpan` menggantikan nama sama tanpa beda huruf besar/kecil, daftar maksimal 30 terbaru di depan; entri rusak di localStorage dibuang per entri, bukan menghapus seluruh daftar. Kunci `localStorage`: `intorma.stiker.templates`.
  - `src/pages/admin/stiker/PanelTemplate.tsx` (tab Desain): Simpan, daftar template tersimpan (Terapkan/Hapus), Unduh JSON, Muat dari berkas (`.json`). Bila localStorage penuh, template tetap dipakai di sesi dan UI memberi pesan jelas.
  - `1a420ad`: setelah upload data nama berhasil, muncul prompt toast untuk menyimpan kombinasi desain sebagai template. `0aecfaf`: prompt hanya muncul bila ada nama terbaca (`hasil.length > 0`) dan dependensi `tabAktif` dilengkapi agar callback tidak basi.
  - Tes: `src/lib/sticker/template.test.ts` (10 tes) dan assertion PanelTemplate/prompt di `src/lib/sticker/ui-stiker.test.ts` (18 tes total).

- **Konversi Data: berkas apa pun menjadi tabel Excel** (`53ab2cc`, `9d8a0e9`, `0aecfaf`):
  - `src/lib/konversi/ke-tabel.ts`: modul murni deteksi format berurutan (JSON, tabel HTML, tabel Markdown, teks berpemisah CSV/TSV/TXT), padding kolom mengikuti lebar header, batas baris/kolom, PDF dan gambar ditolak dengan pesan OCR yang jelas. 18 tes.
  - `src/lib/konversi/berkas.ts`: `namaDasar` (sanitasi nama unduhan), `keCsv` (BOM UTF-8, CRLF, escape kutip ganda), `bacaBerkasData` (XLSX/XLS via SheetJS `Uint8Array` + `XLSX.read(bytes, { type: 'buffer' })`, `sheet_to_json` `header: 1, defval: '', raw: false, blankrows: false`; format teks lewat `teksKeTabel`; PDF/gambar ditolak dengan pesan OCR sebelum tabel dibuat). 9 tes di `src/lib/konversi/berkas.test.ts`.
  - Halaman admin `src/pages/admin/AdminDataConvertPage.tsx` di `/admin/konversi-data`: unggah/tarik `.xlsx, .xls, .csv, .json, .html, .htm, .md, .txt, .tsv`, pratinjau tabel, tombol **Unduh CSV** dan **Unduh Excel** (nonaktif sampai tabel siap; dinonaktifkan lagi bila PDF ditolak), unduhan `.csv` dan `.xlsx` dibuat di browser. Tidak ada `fetch`/XHR ke server; semua diproses di browser.
  - Wiring: lazy route di `src/App.tsx`, entri nav grup Produksi `key: 'data'` ikon `FileSpreadsheet` di `src/components/layout/admin-nav.ts`, metadata `noindex` `src/lib/route-meta.ts`. Dikunci `src/lib/konversi/ui-konversi.test.ts` (5 tes).

- **Alat Stiker menerima format teks lain** (`59f9046`): upload data di tab Data memakai `bacaBerkasData` yang sama (XLSX/XLS/CSV + JSON/HTML/Markdown/TSV/TXT); PDF dan gambar ditolak dengan pesan OCR. Tes lama yang mengunci pembatasan format diperbarui agar menyatakan perilaku baru.

- **Perbaikan dari audit browser** (`5f0910e`, `897245e`):
  - Audit 320px menemukan tiga tombol `PanelTemplate` memakai `size="sm"` (tinggi visual 36px + perluasan 4px = 40px, di bawah 44px). Diganti `size="md"` (40px + 4px = 44px); `ui-stiker.test.ts` menolak `size="sm"` di `PanelTemplate.tsx`.
  - Audit 1280px menemukan `/admin/stiker` memakai `AdminShell active="tools"` sehingga sidebar menyorot Studio Desain. Diganti `active="stiker"` sesuai entri nav `key: 'stiker'`; `ui-stiker.test.ts` mengunci nilai dan entri nav-nya.

### Uji mutasi

Semua mutasi dijalankan lewat `node scripts/recovery/run-mutation.mjs <spec> -- node --import tsx --test <tes target>`, lalu `node scripts/recovery/restore-mutations.mjs --check` dipastikan "tidak ada sisa mutasi" sebelum dan sesudah putaran. Mutasi M113–M128 semuanya MENGGIGIT (tes target gagal seperti seharusnya).

| Mutasi | Perubahan | Hasil |
| --- | --- | --- |
| M113 | rute `/admin/konversi-data` dihapus dari `App.tsx` | MENGGIGIT |
| M114 | metadata rute Konversi Data kembali ke fallback admin | MENGGIGIT |
| M115 | `namaDasar` tidak mengganti karakter tak aman dengan tanda hubung | MENGGIGIT |
| M116 | `keCsv` tidak meng-escape kutip ganda | MENGGIGIT |
| M117 | `bacaBerkasData` tidak menolak PDF/gambar dengan pesan OCR | MENGGIGIT |
| M118 | cabang XLSX mengembalikan tabel palsu alih-alih hasil SheetJS | MENGGIGIT |
| M119 | tombol Unduh CSV aktif sebelum tabel siap | MENGGIGIT |
| M120 | halaman tidak lagi memanggil `bacaBerkasData` | MENGGIGIT |
| M121 | prompt simpan template setelah upload dihapus | MENGGIGIT |
| M122 | template yang dimuat dari berkas tidak diterapkan ke pengaturan | MENGGIGIT |
| M123 | daftar template tidak disimpan ke localStorage | MENGGIGIT |
| M124 | `tabAktif` hilang dari dependensi `handleFileUpload` | MENGGIGIT |
| M125 | `keCsv` membuang baris header | MENGGIGIT |
| M126 | tombol hapus template tidak memanggil `hapusTersimpan` | MENGGIGIT |
| M127 | tombol Simpan PanelTemplate kembali ke `size="sm"` | MENGGIGIT |
| M128 | halaman Alat Stiker kembali memakai `active="tools"` | MENGGIGIT |

### Audit browser (lokal, Chromium/CDP)

Dijalankan pada dev server lokal (`PORT=3300`, DB `local-json`, token admin HMAC dari `ADMIN_SECRET` lokal, tema gelap + nama sintetis) dengan emulasi mobile/touch untuk lebar <1024. Tiap lebar mengaudit `/admin/konversi-data`, `/admin/stiker` tab Data, dan `/admin/stiker` tab Desain (panel `Template desain`): `scrollWidth` dokumen/body, elemen bocor, target sentuh <44px (dengan pengecualian checkbox di dalam label `min-h-11` yang target kliknya label), nama aksesibel, axe aturan `color-contrast`, dan console error.

| Lebar | State diaudit | scrollWidth dok/body | overflow | smallTouch | unnamed | axe color-contrast | console error |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 320 | konversi, stikerData, stikerDesain | 320/320 | 0 | 0 | 0 | 0 | 0 |
| 360 | konversi, stikerData, stikerDesain | 360/360 | 0 | 0 | 0 | 0 | 0 |
| 390 | konversi, stikerData, stikerDesain | 390/390 | 0 | 0 | 0 | 0 | 0 |
| 768 | konversi, stikerData, stikerDesain | 768/768 | 0 | 0 | 0 | 0 | 0 |
| 1280 | konversi, stikerData, stikerDesain | 1280/1280 | 0 | 0 | 0 | 0 | 0 |

Temuan audit yang diperbaiki di putaran ini: tombol `PanelTemplate` 40px (M127) dan sidebar `active="tools"` (M128); keduanya diverifikasi ulang setelah perbaikan. Screenshot audit disimpan di folder sementara (`audit-baru/*.png`), tidak di-commit.

### Uji fungsional browser (1280px)

- **Konversi Data**: tombol CSV/Excel nonaktif dan teks kosong tampil di awal; unggah CSV sintetis (`Ani Contoh`, `Budi Contoh`) menghasilkan pratinjau `Nama,Kota` 2 baris, toast "Terbaca: 2 baris data (CSV).", lalu tombol unduh aktif. CSV terunduh bernama `Daftar-Nama.csv` dengan byte awal BOM `ef bb bf` dan isi `Nama,Kota\r\nAni Contoh,Bandung\r\nBudi Contoh,Surabaya`; Excel terunduh `Daftar-Nama.xlsx` (16.051 byte, header `504b0304`). Unggah PDF ditolak dengan alert pesan OCR, tabel hilang, dan tombol unduh kembali nonaktif.
- **Alat Stiker**: unggah CSV berisi 3 nama sintetis memunculkan prompt "3 nama terbaca. Simpan desain sebagai template?" dan toast detail kolom `"Nama" (CSV)`. PanelTemplate: Simpan menghasilkan 1 template di localStorage (`Undangan Uji`, `kind: intorma-sticker-template`, tanpa nama); Unduh JSON menghasilkan `template-stiker-undangan-uji.json` (`kind` benar, `version: 1`, `containsNames: false`); daftar bertahan setelah reload; Terapkan mengembalikan font ke 14; Muat dari berkas menghasilkan font 17 dan nama `Template Muat`; Hapus mengosongkan daftar (count 0) dan menampilkan empty state. Console error 0 sepanjang alur.

### Verifikasi (dijalankan)

```
node scripts/recovery/restore-mutations.mjs --check  -> "tidak ada sisa mutasi" (exit 0)
npm run lint   -> exit 0
npm test       -> 801/801 lulus, 0 gagal
npm run build  -> exit 0 (api/index.js diregenerasi, ikut di-commit)
git push origin main -> 1a420ad..897245e
```

Produksi (hanya `GET`, diverifikasi setelah deploy `897245e`):
- `GET /api/health` -> 200, `ok: true`, `db: "postgres"`, `build.commit: "897245e8"`, `build.builtAt: "2026-12-18T14:34:49.156Z"`, gateway `midtrans` production / `wa` / `drive` aktif.
- `GET /` -> 200, aset `assets/index-CUuRPMSN.js`; bundle tersebut memuat string `Konversi Data`, `Alat Stiker`, dan `Hapus latar`.
- `GET /admin/konversi-data` -> 200; `GET /admin/stiker` -> 200; `GET /admin/gambar` -> 200; `GET /robots.txt` -> 200 dengan `Disallow: /admin`.

### Belum terbukti

- **Interaksi UI produksi belum diuji** — verifikasi produksi hanya `GET` (health, HTML, status halaman, isi bundle); unggah berkas, unduh Excel, dan localStorage hanya diuji pada dev server lokal dengan data sintetis, bukan di produksi. Commit docs setelah verifikasi ini akan memicu deploy baru sehingga `build.commit` produksi bergeser ke commit docs.
- **Audit browser hanya Chromium lokal dan aturan aksesibilitas terbatas** — axe yang dijalankan hanya aturan `color-contrast` ditambah pemeriksaan DOM kustom (overflow, target sentuh, nama); bukan audit axe lengkap, dan belum diuji Firefox/Safari/perangkat mobile fisik.
- **XLSX nyata ekstrem belum diuji di browser** — yang diuji adalah CSV sintetis dan XLSX hasil ekspor SheetJS; berkas multi-sheet besar, formula rumit, merged cell, atau mendekati batas baris/kolom belum diuji beban.
- **PDF/gambar belum dapat dikonversi** — keduanya baru ditolak dengan pesan OCR; OCR tidak tersedia tanpa layanan/API baru yang memang tidak ditambahkan.
- **Template desain belum diuji lintas perangkat nyata** — simpan/muat/unduh JSON terbukti di satu browser lokal; berbagi berkas ke mesin lain, localStorage benar-benar penuh, dan migrasi versi template lama belum diuji manual.
- **Inventaris penuh fitur referensi `stk-und.vercel.app` belum selesai** — putaran ini menambahkan template desain, Konversi Data, dan dukungan multi-format Alat Stiker; belum ada perbandingan menyeluruh fitur referensi lain, dan tidak ada data pelanggan referensi yang disalin.
- **Belum diuji di CorelDRAW** — sama seperti Alat Gambar, pembuktian berhenti pada render/tes di browser.

---

## Fitur — Alat Gambar: hapus latar, tingkatkan, mockup (`f4cddab`, 2026-12-18)

### Permintaan

Permintaan pemilik (berulang): "sempurnakan fitur ... bikin kan fitur ubah file jenis apa
pun jadi data excel ... lanjutkan juga untuk fitur tools lain ya" dan sebelumnya
"enhance, remove bg, auto mockup" sebagai alat yang diinginkan. Batas: tanpa API
berbayar/secret baru, semua di browser, jujur soal kemampuan.

### Perubahan

- **Modul murni `src/lib/gambar/operasi.ts`** (tanpa DOM/API luar, bisa diuji node):
  `hapusLatar` (flood-fill 4-arah dari tepi, toleransi warna, tepi lunak; hanya wilayah
  yang tersambung ke tepi yang dihapus sehingga objek putih di tengah tetap utuh),
  `tingkatkan` (auto-level rentang kecerahan persentil + unsharp mask, alfa dipertahankan,
  piksel transparan tidak diubah), `mockup` (kanvas + bayangan lembut + tengah), `ubahUkuran`,
  `ringkasGambar`, `jarakWarna`, `rentangKecerahan`.
- **Batas jujur (ditampilkan di UI):** hapus latar adalah potong-dari-tepi berbasis warna,
  cocok untuk latar polos (putih/warna rata), **bukan** deteksi objek/model AI. Foto latar
  ramai bisa kurang bersih; untuk itu butuh layanan berbayar (tidak ditambahkan).
- **Halaman admin `src/pages/admin/AdminImageToolPage.tsx`** (`/admin/gambar`, grup
  Produksi): unggah gambar (PNG/JPG/WEBP/GIF/BMP, maks 4000×4000 px), slider toleransi +
  tepi lunak, slider auto-level + ketajaman, mockup (latar abu/putih/transparan + margin),
  pratinjau papan catur transparansi, reset ke asli, unduh PNG. Semua pemrosesan di browser.
- **Wiring:** lazy route di `src/App.tsx`, entri nav `src/components/layout/admin-nav.ts`
  (key `gambar`, ikon `Wand2`), meta noindex di `src/lib/route-meta.ts`.
- **Tes:** `src/lib/gambar/operasi.test.ts` (16 tes) + `src/lib/gambar/ui-gambar.test.ts`
  (4 tes wiring). Mutasi: G1 (flood fill dibatasi tepi) MENGGIGIT, G2 (cocok warna) MENGGIGIT,
  G3 (tepi lunak) MENGGIGIT, G4 (auto-level) MENGGIGIT, G5 (guard piksel transparan
  auto-level, diuji dengan `tajam:0` agar tidak ditimpa unsharp) MENGGIGIT, G6 (offset
  tengah mockup) MENGGIGIT, G7 (bayangan hanya piksel tak-tembus) MENGGIGIT, G8 (ubahUkuran
  pakai lebar baru) MENGGIGIT. `restore-mutations --check` bersih.

### Verifikasi (dijalankan)

```
node scripts/recovery/restore-mutations.mjs --check  -> "tidak ada sisa mutasi" (exit 0)
npm run lint   -> exit 0
npm test       -> 785/785 lulus, 0 gagal (termasuk 16 operasi + 4 wiring baru)
npm run build  -> exit 0 (api/index.js diregenerasi, ikut di-commit)
git push origin main -> 59f9046..f4cddab
```

Produksi (GET saja, diverifikasi setelah deploy):
- `GET /api/health` → `commit:"f4cddab3"`, `ok:true`, `db:"postgres"`.
- `GET /admin/gambar` → 200.
- Bundle produksi `assets/index-Bt7cYsZt.js` mengandung string `Alat Gambar` (konfirmasi
  halaman masuk bundle yang dilayani).

### Belum terbukti

- **Render UI nyata di browser** belum diaudit dengan screenshot/DOM interaktif (sesi ini
  hanya verifikasi kompilasi, tes, build, dan bukti GET produksi). Perlu buka
  `/admin/gambar` di browser, unggah gambar nyata, coba hapus latar/tingkatkan/mockup,
  dan unduh PNG untuk konfirmasi perilaku visual.
- **Hapus latar pada foto nyata** (latar ramai/bergradasi) belum diuji manual; secara desain
  akan kurang bersih — itu batas yang sudah diakui.
- **Kinerja gambar besar** (mendekati 4000×4000) belum diukur di perangkat rendah; ada
  batas piksel di kode tapi belum ada uji beban.
- `api/index.js` ikut berubah karena regenerasi build (bukan edit tangan); itu normal per
  aturan repo, tapi tetap dicatat.

---

## P2 — Kartu BCA 8,7 x 5,5 cm, kontras tema terang, struktur aksesibel (`3c109ce`, 2026-12-16)

### Permintaan & batas

Kartu bank BCA harus berukuran fisik tetap 8,7 x 5,5 cm (landscape) di perangkat apa pun, sambil
merapikan UI/UX mengikuti Geist Design System + Web Interface Guidelines. Tema gelap tetap default
dengan aksen jingga (`--accent: #fe500d` / terang `#c2410c`, `--on-accent`). URL/alur pembayaran,
data produksi (hanya `GET`), dan secret pemilik tidak disentuh.

### Perubahan

- **Ukuran fisik kartu** (`src/lib/bca-card-size.ts`, `src/components/ui/BcaBankCard.tsx`,
  `src/index.css`): `8,7 cm = 8,7 / 2,54 x 96 = 328,8189 CSS px`, `5,5 cm = 207,8740 CSS px` pada
  96 dpi. `.bca-card-slot` memakai `width: 100%; max-width: 8.7cm; aspect-ratio: 8.7/5.5`;
  `.bca-card-frame` `position: absolute; width: 8.7cm; height: 5.5cm; transform-origin: top left`.
  Komponen menghitung skala proporsional `min(1, slotWidth / BCA_CARD_WIDTH_PX)`; skala hanya aktif
  bila kontainer lebih sempit dari 328,82 px. Prop `compact` dipertahankan di API tetapi tidak lagi
  mengubah ukuran kartu.
- **Target sentuh kartu saat diskalakan**: tombol kartu `h-11` (44 px) dan
  `.bca-face button, .bca-face a { height: max(2.75rem, calc(44px / var(--bca-scale, 1))) }`.
  Skala dipasang inline sebagai `--bca-scale`, sehingga tombol tetap 44 px visual di viewport
  320 px. Label aria tombol memuat teks terlihat (`Balik kartu, lihat sisi belakang`,
  `Depan kartu, kembali ke sisi depan`, `Salin nomor rekening ...`); flip/inert/copy/toast tetap.
- **Kontainer sempit**: `.shell` padding `0.75rem` di bawah 640 px lalu `clamp(1rem, 4vw, 2.5rem)`;
  modul pembayaran `TrackPage` memakai `card p-4 sm:p-6` dan wrapper kartu `-mx-3.5 sm:mx-0`.
- **Kontras tema terang**: `--text-muted: #666670` (dari `#71717a`; 5,16:1 di `--bg-subtle`,
  4,64:1 di `--surface-hover`); token baru `--accent-on-soft` (`#9a3412` terang, `#ff7333` gelap)
  untuk teks di atas `--accent-soft` (5,78-6,33:1), dipakai `.btn-tint`, `.chip[data-active]`,
  `.icon-chip`, `.btn-outline:hover`, Header, InboxButtons, MobileBottomNav, NotificationCenter,
  Button, Input, DatePicker, dan GeistCalendar. Badge kategori `other` (`Lainnya`) di
  `CatalogPage`/`HomePage` memakai `var(--text-secondary)`; chip jumlah katalog kehilangan
  `opacity-60` dan memakai `font-medium`.
- **Struktur aksesibel**: rating bintang `role="img"` + `aria-label`, `<li>` menjadi anak langsung
  `<ol>/<ul>` di HomePage, pagination `role="group"`, `DatePicker` `role="group"` + `aria-pressed`
  (bukan `gridcell`/`aria-selected`), `GeistCalendar` `role="group"`, judul `Pratinjau cetak`
  di `PrintMockup` dari `h3` -> `h2` (tidak melompat dari `h1`), dan `public/robots.txt` baru
  (`User-agent: *`, `Allow: /`, `Disallow: /admin`).
- **Tes penjaga** `src/lib/ui-ux-hardening.test.ts` (10 tes): mengunci konstanta ukuran fisik,
  aturan CSS slot/frame, kompensasi tinggi tombol saat diskalakan, skala inline, struktur daftar,
  role, token kontras (dihitung dari nilai warna), heading, badge/chip, dan robots.txt.

### Verifikasi

```
npm run lint  -> exit 0
npm test      -> 499/499 lulus (dari 489), 0 gagal
npm run build -> exit 0 (api/index.js diregenerasi dan ikut di-commit)
```

Audit browser lokal (CDP + Lighthouse + axe-core):

- **Ukuran kartu (`ui-audit.mjs`)**:
  - Home `/`: 320 px -> 296 x 187,13 px (skala 0,9); 360/390 (terang & gelap)/768/1280 px ->
    328,81 x 207,86 px. Semua tepi kanan di dalam viewport, `scrollWidth === clientWidth`.
  - Track `/lacak/INT-011226002` (sesi pelanggan Nadia): 320 px -> 290 x 183,33 px (skala 0,88;
    face 289,99 x 183,32); 360/390 (terang & gelap)/768/1280 px -> 328,81 x 207,86 px.
    `scrollWidth === clientWidth` di semua ukuran.
- **Isi kartu (`bca-shot.mjs`)**: di 320 px pada Home dan Track, tombol Salin/Balik/Depan/Konfirmasi
  terukur tinggi 44 px; klik Balik membalik kartu, klik Depan mengembalikan; tidak ada overflow
  di dalam kartu.
- **Fokus keyboard**: Tab dari CDP ke tombol depan kartu BCA di `/` dan `/lacak/...` memunculkan
  `:focus-visible` dengan outline `solid 2px`.
- **Lighthouse lokal** (8 rute: `/`, `/katalog`, `/kalkulator`, `/download`, `/order`, `/lacak`,
  `/faq`, `/admin/login`): accessibility 1, best-practices 1, SEO 1, `failures: []`.
- **axe-core lokal** (0 violation): `/katalog` 390 px gelap & terang, `/download` 390 px terang &
  gelap, `/` 390 px terang, `/order` 390 px terang, `/kalkulator` 390 px terang,
  `/lacak/INT-011226002` 390 px gelap.

### Uji mutasi

Semua lewat `scripts/recovery/run-mutation.mjs` (spesifikasi JSON di folder temp, bukan repo);
15/15 **MENGGIGIT**, dipulihkan byte-identik dalam proses yang sama,
`restore-mutations.mjs --check` bersih, lalu gerbang penuh dijalankan ulang.

| ID | Mutasi | Hasil |
| --- | --- | --- |
| M72 | `.bca-card-slot` `max-width: 8.7cm` -> `8cm` | **MENGGIGIT** — regex `max-width: 8.7cm` gagal |
| M73 | `.bca-card-frame` `height: 5.5cm` -> `6cm` | **MENGGIGIT** — regex `height: 5.5cm` gagal |
| M74 | Kompensasi tinggi tombol diskala dihapus (`height: 2.75rem`) | **MENGGIGIT** — regex kompensasi gagal |
| M75 | `--text-muted` tema terang dikembalikan ke `#71717a` | **MENGGIGIT** — kontras `bg-subtle` 4,40:1 |
| M76 | `--accent-on-soft` dikembalikan ke `#c2410c` | **MENGGIGIT** — kontras 4,31:1 |
| M77 | `GeistCalendar` `role="group"` -> `role="grid"` | **MENGGIGIT** — regex `role="grid"` terdeteksi |
| M78 | `DatePicker` `role="group"` -> `role="grid"` | **MENGGIGIT** — regex `role="grid"` terdeteksi |
| M79 | Judul `Pratinjau cetak` dikembalikan ke `h3` | **MENGGIGIT** — regex `h3` terdeteksi |
| M80 | Warna badge `other` dikembalikan ke `var(--brand-4)` | **MENGGIGIT** — regex warna lama terdeteksi |
| M81 | Padding modul pembayaran TrackPage `p-4 sm:p-6` -> `p-6` | **MENGGIGIT** — regex kelas gagal |
| M82 | `CM_PER_INCH` diubah `2.54` -> `2.5` | **MENGGIGIT** — asersi konversi gagal |
| M83 | `role="img"` pada rating bintang HomePage dihapus | **MENGGIGIT** — regex role gagal |
| M84 | Anak langsung `<li>` disisipi elemen lain | **MENGGIGIT** — pasangan `<li><BlurFade` gagal |
| M85 | Chip jumlah katalog diberi `opacity-60` lagi | **MENGGIGIT** — regex `tabular-nums opacity-60` terdeteksi |
| M86 | `Disallow: /admin` diganti `Disallow: /public` | **MENGGIGIT** — regex `^Disallow: /admin$` gagal |

### Verifikasi produksi (hanya `GET`)

Produksi setelah deploy `3c109ce`:

- `GET /api/health` -> `ok: true`, `db: "postgres"`, `build.commit: "3c109cef"`,
  `build.builtAt: "2026-12-16T12:22:19.619Z"`. Poll pertama masih `b871ff6c`, poll berikutnya sudah
  berganti ke `3c109cef`.
- `GET /robots.txt` -> 200, isi `User-agent: *` / `Allow: /` / `Disallow: /admin`.
- `GET /` -> 200; kedua aset di HTML (JS + CSS) -> 200. CSS `/assets/index-DOUfN0bb.css` 130.147
  karakter, SHA-256 identik dengan `dist` lokal, memuat `.bca-card-slot`, `.bca-card-frame`,
  `--text-muted:#666670`, dan `--accent-on-soft`. Hash JS produksi (`index-47PAZhnb.js`) berbeda
  dari build lokal karena `plugins/build-info.ts` menyematkan `__BUILD_TIME__` ke bundle (wajar).
- Browser produksi setelah service worker di-unregister + cache dihapus + hard reload: CSS
  `index-DOUfN0bb.css` termuat; kartu BCA di `/` terukur 328,81 x 207,86 px pada 390 px gelap,
  390 px terang, dan 1280 px gelap, tepi kanan di dalam viewport, `scrollWidth === clientWidth`,
  tanpa error konsol.
- Lighthouse produksi (setelah SW/cache dibersihkan) untuk 8 rute yang sama: accessibility 1,
  best-practices 1, SEO 1, `failures: []`.
- axe-core produksi (0 violation): `/` 390 px terang, `/katalog` 390 px terang & gelap,
  `/download` 390 px terang, `/kalkulator` 390 px terang.

### Belum terbukti (jujur)

- **Pada viewport 320 px kartu tidak berukuran fisik 8,7 x 5,5 cm**: kontainer hanya ~296/290 px,
  jadi bingkai diskalakan proporsional (0,9x di Home, 0,88x di Track) agar tidak overflow
  horizontal; tombol tetap 44 px lewat kompensasi `--bca-scale`. Ukuran fisik berlaku saat lebar
  kontainer >= 328,82 px (viewport 360 px ke atas). Ukuran "cm" di layar tetap bergantung kalibrasi
  DPI browser/OS (asumsi CSS 96 px/inci); tidak diukur dengan penggaris di layar nyata.
- **Kartu BCA di halaman Track produksi tidak diukur langsung**: data pesanan dengan modul BCA
  (`INT-011226002`) hanya ada di penyimpanan lokal; verifikasi produksi dibatasi `GET` tanpa
  menyentuh data. Pengukuran produksi dilakukan pada kartu di beranda.
- **`ui-audit.mjs` masih melaporkan elemen lama**: `smallTouch` (bukan tombol kartu BCA; sebagian
  target lama diperluas lewat `::before`/media `pointer: coarse` yang tidak diukur skrip) dan
  `overflow` pada elemen dekoratif marquee/SVG di dalam kontainer terpotong. Tidak diperkenalkan
  putaran ini dan tidak semua diaudit ulang; yang terbukti: `scrollWidth === clientWidth` di
  320/360/390/768/1280 px.
- **`imgIssues`**: `/logos/bca.svg` dan logo SVG lain punya `alt` tetapi tanpa atribut
  `width`/`height` eksplisit; ukurannya saat ini diatur CSS. Tidak diubah putaran ini.
- **Cakupan audit otomatis**: Lighthouse dan axe adalah pemindaian lab, bukan uji pembaca layar
  manual atau data lapangan CrUX. Fokus keyboard hanya diverifikasi pada tombol depan kartu di Home
  dan Track; tombol belakang sengaja `inert` saat kartu belum dibalik sehingga tidak bisa difokus.
- **Cache service worker lama**: pengunjung dengan SW lama dapat melihat CSS lama sampai SW
  memperbarui diri; verifikasi produksi selalu membersihkan SW/cache lebih dulu.
- **`api/index.js` yang di-commit** dibangun pada `3c109cef` sebelum commit dokumentasi ini;
  produksi membangun ulang bundel API dari commit yang di-deploy.

---

## P1 — DDL `rate_limit_hits`/`admin_sessions` keluar dari `if (!hasOrders)` (`b4615ab`, 2026-12-16)

### Bug

`ensureNeonSchema()` di `server/store.ts` membuat tabel `rate_limit_hits` (migrasi 0007) dan
`admin_sessions` (migrasi 0008) **di dalam** `if (!hasOrders)`. Database produksi sudah punya
`orders`, jadi blok bootstrap itu dilewati dan kedua tabel tidak pernah dibuat lewat jalur
startup:

- `rate_limit_hits`: permukaan 500-nya sudah ditambal lebih dulu oleh
  `createResilientSharedStore()` yang membuat tabelnya sendiri sebelum hitungan pertama
  (`59df4b3`), tetapi jalur skema (`ensureNeonSchema`) tetap tidak membuatnya.
- `admin_sessions`: `recordAdminSession()` menelan galat tabel-hilang dan
  `ADMIN_SESSIONS_DDL` di `server/lib/admin-sessions.ts` **tidak dipakai siapa pun**. Tanpa
  tabel ini, sesi admin tidak tercatat di database dan `revokeAdminSession()` tidak bisa
  mencabut lintas instance — logout hanya mencabut di cache proses yang menerima logout.

### Perubahan

- `server/store.ts`: blok DDL `rate_limit_hits` (+ indeks `rate_limit_hits_reset_at_idx`) dan
  `admin_sessions` (+ indeks parsial `admin_sessions_revoked_idx`) dipindah **keluar**
  `if (!hasOrders)` sehingga selalu dijalankan saat inisialisasi skema, baik untuk database
  kosong maupun yang sudah berisi `orders`. Teks DDL tidak diubah (tetap sama dengan migrasi
  0007/0008). `ensureNeonSchema()` diekspor agar tes dapat memanggilnya sungguhan.
- `server/schema-legacy-db.test.ts` (3 tes baru): menjalankan `ensureNeonSchema()` dengan
  koneksi tiruan yang menjawab probe `to_regclass` seperti database produksi (`orders` +
  `admin_accounts` ada):
  1. DB berisi `orders` tetap dikirimi DDL `rate_limit_hits` (tabel + indeks) dan
     `admin_sessions` (tabel + indeks), sementara blok bootstrap (`services`/`orders`) tidak
     dijalankan — tes ini **gagal bila DDL dikembalikan ke dalam `if (!hasOrders)`**.
  2. DB kosong tetap mendapat kedua tabel bersama tabel bootstrap lain.
  3. DDL yang dikirim di jalur produksi dijalankan di PGlite; bentuk kolomnya identik dengan
     migrasi 0007/0008.

### Uji mutasi

| ID | Mutasi | Hasil |
| --- | --- | --- |
| M71 | DDL `rate_limit_hits` + `admin_sessions` dikembalikan ke dalam `if (!hasOrders)` | **MENGGIGIT** — 2 tes gagal (`rate_limit_hits harus dibuat walau orders sudah ada`; paritas kolom `rate_limit_hits` kosong) |

Dijalankan lewat `scripts/recovery/run-mutation.mjs` (spesifikasi JSON di folder temp, bukan di
repo). Berkas pulih byte-identik dalam satu proses; `restore-mutations.mjs --check` exit 0.
Gerbang penuh dijalankan ulang setelah pemulihan.

### Verifikasi

```
npm run lint  -> exit 0
npm test      -> 489/489 lulus (dari 486), 0 gagal
npm run build -> exit 0 (api/index.js 453.93 kB diregenerasi dan ikut di-commit)
```

Produksi setelah push `b4615ab` (hanya `GET`):

- `GET /api/health` → `{"ok":true,"db":"postgres",...,"build":{"commit":"b4615ab8","builtAt":"2026-12-16T11:04:20.221Z",...}}`
- CSS produksi `/assets/index-CTKX0YI1.css` (200, `text/css`, 132.463 byte) memuat
  `--radius-md:12px`, `--radius-xl:16px`, `--accent:#fe500d`, `--accent:#c2410c`,
  `--on-accent:#0b0b0b`, `--motion-ease:cubic-bezier(0, 0, .58, 1)`, `.eyebrow`, `.label-caps`.
- Render browser produksi (setelah cache/SW tab uji dibersihkan): `document.title`
  "in.torma — Studio Desain & Cetak", h1 "Ide kamu,dibikin kelihatan." 80px, `.eyebrow`
  13px/13px, `--radius-md` 12px, `--radius-xl` 16px, `--accent` `#fe500d`, tema `dark`,
  `scrollWidth === clientWidth` (990), console error kosong.
- **Jebakan cache terulang (dicatat):** tab browser yang sudah pernah membuka produksi memuat
  HTML/CSS lama dari service worker (`intorma-v64`, `/assets/index-BqDr3AZg.css` yang di server
  sudah tidak ada → dibalas 200 `text/html` fallback SPA, radius masih 10px/24px). Baru setelah
  SW di-unregister, cache dihapus, dan `reload({ ignoreCache: true })`, halaman memuat
  `index-CTKX0YI1.css` dan nilai baru. Pengunjung lama yang SW-nya belum memperbarui `sw.js`
  dapat melihat CSS lama sampai SW ter-update.

### Belum terbukti (jujur)

- **Tabel di Postgres produksi belum diperiksa langsung.** Verifikasi produksi dibatasi `GET`
  (tanpa `DATABASE_URL` produksi dan tanpa menulis data). Yang terbukti: kode yang berjalan di
  produksi adalah `b4615ab8` (SHA di `/api/health`), perilaku `ensureNeonSchema()` diuji dengan
  koneksi tiruan + PGlite, dan fungsi itu dipanggil `getReadySql()` saat endpoint pertama yang
  membutuhkan database. Memastikan isi `information_schema` produksi butuh akses DB pemilik.
- `createResilientSharedStore()` tetap jalur yang membuat `rate_limit_hits` bila tabelnya belum
  ada (tidak diubah). Untuk `rate_limit_hits`, perbaikan ini menutup jalur skema, bukan
  satu-satunya penjaga. Untuk `admin_sessions`, pencatatan sesi baru bergantung pada DDL ini;
  efek "logout mencabut lintas instance" belum diuji di produksi.
- `ADMIN_SESSIONS_DDL` di `server/lib/admin-sessions.ts` masih ada dan tidak dirujuk; belum
  dihapus/dipakai (kandidat putaran berikutnya).
- Flip `x-customer-wa` dan `CRON_SECRET` tetap belum berubah (butuh keputusan pemilik).

---

## Akun admin `Yogi123Ag` (diverifikasi 2026-12-15)

**Permintaan pemilik.** "Admin nya Yogi123Ag set itu mw d test local atau live ttp itu pass akun
owner dan admin app ini".

**Status: password itu adalah password AKUN, bukan env.**

| Uji | Hasil |
|---|---|
| `POST /api/admin/login` lokal (`3311`) | `{"token":"YWRtaW4…","actor":"admin"}` |
| `GET /api/admin/dashboard` + `Bearer <token>` | data pesanan asli kembali |
| `GET /api/admin/auth-status` | `{"needsSetup":false, …}` → hash sudah tersimpan |
| `git log --all -S "Yogi123Ag"` | kosong — password tidak pernah masuk repo/git |

Penyimpanan: hash scrypt (`scrypt$…`) di store, bukan teks polos. Password tidak ditulis ke
berkas mana pun oleh agen; body login dikirim lewat berkas sementara `.login-tmp.json` yang
langsung dihapus.

**Lokal vs live — beda dan disengaja.** Lokal membaca `.data/intorma-store.json`. Produksi
membaca `ADMIN_PASSWORD` di Vercel lebih dulu; bila kosong, pakai hash di Postgres. Karena itu
`Yogi123Ag` **tidak otomatis** berlaku di produksi kalau `ADMIN_PASSWORD` sudah diisi dengan
nilai lain. Uji pastinya: buka `/admin/login` produksi dan coba password itu.

**Batas otonomi.** Mengisi `ADMIN_PASSWORD`/`CRON_SECRET` di Vercel adalah secret yang hanya
pemilik punya (AGENTS.md §3) — agen tidak melakukannya dan tidak mengarang nilai.

**Saran keamanan.** `Yogi123Ag` lemah (8 karakter, pola nama+tahun) dan sudah tertulis di
percakapan. Ganti lewat `POST /api/admin/password` (butuh sesi login); hash scrypt diperbarui
tanpa perlu deploy.

**Kebocoran stack — diperiksa, aman.** `POST /api/admin/login` dengan body JSON rusak di
produksi membalas `400 <pre>Bad Request</pre>` (10 karakter), tanpa `SyntaxError`, path
`node_modules`, atau versi Node. Stack trace hanya muncul di lokal karena
`NODE_ENV=development` — perilaku Express yang benar, bukan bug produksi.

---

## Putaran Geist Design System (`dc7910d`)

**Permintaan pemilik.** `https://vercel.com/geist` (Geist Design System), lalu "ya lanjut".

### Yang bisa dan tidak bisa dipakai

| Bagian Geist | Keputusan | Alasan |
|---|---|---|
| `geist` npm 1.10.0 | **tidak dipasang** | Isinya hanya FONT (Geist Sans/Mono/Pixel/Serif). App sudah memuatnya lewat Google Fonts. |
| Komponen React (~70) | **tidak dipasang** | Tidak ada paket resmi di npm (`@vercel/geist`, `@geist/design-system` tidak ada). `@geist-ui/react` 2.3.8 dan `geist-ui` 0.0.102 adalah proyek pihak ketiga, bukan Geist Vercel. |
| Token Material (radius) | **dipakai** | Tangga eksplisit: 6/12/16px. |
| Skala typography | **dipakai** | label-12/13/14/16, copy-13/14/16, heading-24/32. |
| Palet warna gelap/terang Geist | **ditolak** | Bertabrakan dengan aturan pemilik (aksen oranye `#fe500d`, gelap default). |

### Cacat 1 — empat radius berbeda dalam satu halaman (diukur)

Sebelum: 142 pill `9999px` · 30 kartu `16px` · 7 tombol `10px` · 6 elemen `24px`.
`--radius-md: 10px` tidak ada di tangga Geist mana pun; `--radius-xl: 24px` = 1,5× radius
fullscreen terbesar Geist (16px). Sesudah: 142 pill · 44 elemen `12px` · 3 elemen `16px`.

**Jebakan yang ditemukan:** token `:root` aplikasi **menimpa** token bawaan Tailwind 4 yang
bernama sama (`--radius-sm/md/lg/xl` = 2/4/6/8px), sehingga `.rounded-lg` (129 pemakaian) ikut
berubah 8px → 12px. Ini **memperbesar** lengkungan, bukan memperkecil target sentuh. Dikunci
oleh tes ketiga di `geist-radius.test.ts`.

### Cacat 2 — `.eyebrow` menyimpang dari skala Geist

Geist label-12 = 12/16 (1.33), label-13 = 13/16 (1.23). `.eyebrow` sebelumnya 11px / 1.4.
Sekarang 13px / 1.0 + kelas baru `.label-caps` (11px, tracking 0.16em, `tabular-nums`).

### KOREKSI KLAIM SAYA SENDIRI (penting)

Saya sempat melaporkan **"279 elemen 10–11px mendapat line-height 1.6"** dan hampir
meng-commit-nya sebagai perbaikan. **Itu salah ukur.** `getComputedStyle` saya baca dari elemen
**PEMBUNGKUS** (`<p class="text-sm">`), bukan `<span class="text-[10px]">` berisi hurufnya.

Dibuktikan dengan membangun ulang CSS **lama** (`git stash` pada `src/index.css`) dan mengukur
ulang di preview: `body` 24px (1.5), teks 10px `15px` (1.5) — **identik dengan sesudah
perubahan**. Jadi teks kecil di app ini sudah 1.5 sejak dulu; `text-[10px]` hanya menetapkan
`font-size`, sehingga line-height px diwarisi dari induk.

Perubahan `body: 1.6 → 1.5` karena itu **dipertahankan sebagai nilai yang disengaja**, bukan
diklaim sebagai perbaikan cacat. Komentar di `src/index.css` dan tes mencatat koreksi ini.

**Pelajaran umum:** `getComputedStyle` pada elemen pembungkus tidak mengukur teks di dalamnya.
Ukur elemen yang benar-benar memuat huruf (`span, p, li` dengan `textContent` tidak kosong).

### Mutasi (semua MENGGIGIT)

| ID | Mutasi | Tes yang menangkap |
|---|---|---|
| M67 | `--radius-md` 12px → 10px (di luar tangga Geist) | `geist-radius.test.ts` |
| M68 | `--radius-xl` 16px → 24px | `geist-radius.test.ts` |
| M69 | `.eyebrow` line-height 1.0 → 1.6 | `geist-typography.test.ts` |
| M70 | `.label-caps` kehilangan `tabular-nums` | `geist-typography.test.ts` |

### Gerbang & verifikasi produksi

`npm run lint` 0 · `npm test` **486/486 lulus** · `npm run build` 0 · `restore-mutations --check`
bersih. Produksi `dc7910d4`: CSS `index-CTKX0YI1.css` (129,4 KB) memuat `--radius-md:12px`,
`--radius-xl:16px`, `.label-caps{`, `line-height:1.5`. Render browser produksi:
radius `{sm:6, md:12, lg:12, xl:16}`, distribusi 40 elemen 12px, `.eyebrow` 13px/13px,
`.label-caps` 11px/15.95px/1.76px/tabular-nums, tanpa scroll horizontal.

**Jebakan cache yang terulang:** tab browser memuat manifest basi sehingga tetap memakai CSS
lama (radius 10px) walau aset baru sudah live. Solusi: sisipkan `<link>` baru dengan query
`?reload=<ts>` lalu hapus yang lama, JANGAN hanya `navigate` dengan `?cb=`.

### Belum terbukti

- Mode terang belum dirender ulang di produksi setelah perubahan radius/tipografi.
- Radius hasil tabrakan token Tailwind belum diperiksa di semua breakpoint (320/768/1280).
- Tabrakan token `--font-sans`/`--font-mono`/`--text-primary` dengan namespace Tailwind 4
  **belum diaudit**; yang diperiksa baru `--radius-*` dan hasilnya tidak merusak (`text-sm`
  tetap 0.875rem, `.font-sans` tetap memakai Geist).
- 121 pemakaian `leading-relaxed` tidak saya nilai satu per satu; tes hanya menjamin jumlahnya
  tidak turun, bukan bahwa setiap paragraf cocok.

---

## Putaran HIG + Web Interface Guidelines (2026-12-15, `09eb52e` → `f52596b`)

**Permintaan pemilik.** Skill `apple-ui-designer` (Apple Human Interface Guidelines) dilampirkan,
lalu `npx skills add https://github.com/vercel-labs/agent-skills --skill web-design-guidelines`.
Keduanya dipakai sebagai **alat ukur**, bukan sebagai alasan menulis ulang UI.

### Konflik yang TIDAK saya lewati diam-diam

Skill Apple HIG meminta "white/off-white backgrounds" dan melarang "heavy gradients" serta
"harsh borders". Tiga-tiganya bertabrakan dengan aturan tetap pemilik:

| HIG minta | Aturan pemilik | Keputusan |
|---|---|---|
| latar putih/off-white | "devault kan warna hitam ya" | **Aturan pemilik menang.** Latar gelap tetap default. |
| tanpa gradient (46 pemakaian) | "harus ada aksen warna juga jangan hitam putih" | **Aturan pemilik menang.** Gradient dibiarkan; hanya `transition: all` yang diperbaiki karena itu cacat performa. |
| tanpa batas keras | — | **Sudah terpenuhi, diukur:** batas vs latar 1.34:1 (gelap) / 1.22:1 (terang), jauh dari "keras". |

Yang benar-benar diadopsi dari HIG: kurva gerak sistem iOS, `prefers-reduced-motion` (sudah ada,
kini dikunci), dan target sentuh 44 pt.

### Cacat NYATA yang ditemukan lewat pengukuran browser

1. **Indikator fokus hilang di seluruh aplikasi.** Diukur di `/admin/login` mode gelap: input sandi
   saat difokus `outline: rgb(254, 80, 13) none 2px`, `border-color` tidak berubah, `box-shadow`
   tidak berubah — **nol indikator**. Dua lapis penyebab: `Input.tsx` memakai cincin netral
   Tailwind (`ring-neutral-900/10` di latar `#09090b` = ~1.02:1) dan pemanggil menimpanya dengan
   border netral. Diukur juga: `/order` 13 kontrol, `/kalkulator` 11 kontrol tanpa indikator.
   Diperbaiki di 12 berkas + aturan global di `index.css`.
   **Sesudah:** `/` 52, `/order` 78, `/katalog` 155, `/kalkulator` 62 kontrol → **0 tanpa indikator**.
2. **`transition: all`** pada 6 komponen, menghasilkan 36 elemen nyata di `/order`
   (`GeistCalendar` merender 30 sel). Diganti properti eksplisit sesuai yang beranimasi.
3. **Kurva gerak "melompat".** `cubic-bezier(0.16, 1, 0.3, 1)` menyelesaikan **65% animasi pada
   15% waktu dan 97% pada 50%**. HIG meminta "calm and intentional". Diganti
   `UIView.AnimationCurve.easeOut` sistem iOS `cubic-bezier(0, 0, 0.58, 1)`: 24% / 68% / 96%,
   tanpa overshoot.
4. **Target sentuh.** Tombol ikon header 40×40, tautan sebaris 20–24 px, label radio/checkbox
   41 px. Diperluas lewat `::before` dan `min-height` sehingga tata letak tidak bergeser. Sisa
   `size-10` (40 px) di `InboxButtons`/`Header` kini 44 px efektif.
5. **Kontras status mode terang** (putaran sebelumnya): `--success #059669` 3.77:1 dan
   `--warning #d97706` 3.19:1 terhadap teks putih. → `#047857` (5.48:1), `#b45309` (5.02:1).

### Uji mutasi — yang menggigit dan yang TIDAK

Enam percobaan, dan dua di antaranya gagal menggigit. Itu justru temuan paling berguna:

| ID | Mutasi | Hasil |
|---|---|---|
| M55 | `--success` dikembalikan ke `#059669` | **MENGGIGIT** |
| M56 | `--warning` dikembalikan ke `#d97706` | **MENGGIGIT** |
| M57 | aturan `input:focus-visible` pengganti dihapus | **MENGGIGIT** |
| M58 | dimensi intrinsik `BrandLogo` dihapus | **MENGGIGIT** |
| M59 | rasio `BrandLogo` digeser | **MENGGIGIT** |
| M60 | kurva gerak dikembalikan ke decelerate | **MENGGIGIT** |
| M61 | cincin netral dikembalikan ke `Select` | **MENGGIGIT** (setelah tes diperbaiki) |
| M62 | outline dihapus dari SATU baris `ChatWorkspace` | **TIDAK MENGGIGIT** |
| M63 | jaring pengaman outline global di `index.css` dihapus | **MENGGIGIT** |

**Pelajaran M61/M62.** Versi pertama tes hanya mencari string `focus-visible:outline-[var(--accent)]`
di berkas. Mutasi yang menghapus kelas dari satu baris tidak menggigit, karena aturan global di
`index.css` tetap memberi outline sementara string itu masih "ada" di tempat lain. Tes yang membaca
**keberadaan**, bukan **perilaku**, tidak membuktikan apa pun. Kesimpulan yang jujur dan sekarang
tertulis di tes: `Input.tsx` dan `ChatWorkspace` **TIDAK** membawa penandanya sendiri; keduanya
bergantung pada jaring pengaman global, dan yang dikunci oleh tes adalah keberadaan jaring pengaman
itu.

### Gerbang

```
npm run lint   → exit 0
npm test       → 475 lulus, 0 gagal (+5 tes baru: hig-motion 3, a11y-focus 2)
npm run build  → exit 0
node scripts/recovery/restore-mutations.mjs --check → tidak ada sisa mutasi
```

### Terverifikasi di produksi (`f52596b9`)

`GET /api/health` → `{"ok":true,"db":"postgres","commit":"f52596b9"}`. CSS produksi memuat
`--motion-ease:cubic-bezier(0, 0, .58, 1)`, `input[type=radio]:focus-visible`,
`.comfort-target{position:relative}`, `.link-underline{position:relative}`,
`label:has(>input[type=radio])`, `--success:#047857`, `--warning:#b45309`.

### Belum terbukti (jujur)

- **Mode terang di produksi** hanya diverifikasi lewat teks CSS, belum lewat render browser
  produksi. Tier lokal (dist) sudah diukur; produksi belum.
- **Perangkat sentuh nyata** belum diuji. Semua pengukuran 44 px dilakukan dengan `preview` desktop;
  `@media (pointer: coarse)` hanya diverifikasi adanya di CSS, bukan efeknya di HP.
- **`prefers-reduced-motion`** dikunci di teks CSS, tetapi tidak diuji dengan emulasi media query
  sungguhan.
- **`/admin/*` terdalam** (pesanan, pelanggan, layanan, stok) butuh `ADMIN_SECRET` untuk masuk, jadi
  audit fokus hanya menyentuh `/admin/login`. Klaim "0 kontrol tanpa indikator" berlaku untuk rute
  publik + login admin, **bukan** seluruh panel admin.
- **`ai-elements` / `AI Elements`** (Vercel) belum dipakai: aplikasi belum punya fitur AI, dan
  registry itu akan deprecate November 2026. Keputusan ditunda dengan alasan, bukan dilupakan.
- **v0.dev** bukan dependensi yang bisa dipasang; ia alat generasi. Tidak ada yang diintegrasikan.

---

## Palet: aksen jingga NyX UI, hitam tetap dasar (2026-12-15)

**Permintaan pemilik.** "pkai nyxui + logika monocrome nya itu semuanya gak harus monocrome
harus ada aksen warna juga jangan hitam putih", lalu "recomended kamu aja kan udh punya skill +
auto pilot".

**NyX UI itu nyata, tetapi bukan paket yang bisa dipasang.** Paket `nyxui` di npm adalah versi
`0.0.0` tanpa deskripsi dan tanpa repo (placeholder). Yang asli adalah [nyxui.com](https://nyxui.com)
(registry komponen Next.js, salin-tempel, bukan dependency) plus `nyxui-mcp` dan `@nyx-raul/core`.
Keputusan: **adopsi bahasa desainnya, bukan menambah dependency.** Sumbernya `app/globals.css` di
repo mereka:

```css
--background: oklch(10.668% 0.00001 271.152);  /* hitam, chroma ~0, bukan netral mati */
--foreground: oklch(0.985 0 0);
--brand:      oklch(0.67 0.22 37);             /* SATU aksen jingga untuk semua yang hidup */
--brand-foreground: oklch(0.985 0 0);
```

**Penyebab sebenarnya "masih hitam putih" bukan hanya token.** Mengubah `--accent` saja tidak
mengubah apa pun yang terlihat, karena:

1. `.btn-primary` memakai `background: var(--text-primary)` — **tidak ada tombol yang pernah
   membaca `--accent`**. Diukur di browser sebelum perbaikan: tombol "Mulai pesan" tetap
   `rgb(250,250,250)`.
2. `--gradient-brand` (dipakai tombol, badge, progres, menu admin aktif) berisi putih→abu.

**Perbaikan, dan ukurannya:**

| Token | Gelap | Terang | Bukti |
| --- | --- | --- | --- |
| `--accent` | `#fe500d` | `#c2410c` | chroma 241 / 182 (bukan netral) |
| `--on-accent` | `#0b0b0b` | `#ffffff` | 6.00:1 / 5.18:1 (lolos AA) |
| `--gradient-*` | jingga→jingga pekat | idem | setiap hex chroma ≥ 40 |

`.btn-primary` kini `background: var(--accent)`, dan 7 tempat yang menulis `text-white` di atas
gradient terang diganti `text-[var(--on-accent)]`.

**Cacat nyata yang ditemukan dan diperbaiki.** Diukur di `/admin/pesan`: item menu aktif
"Pesan pelanggan" berlatar putih dengan teks `rgb(255,255,255)` — teks putih di atas putih. Itu
kegagalan aksesibilitas, bukan selera. Sekarang gradient jingga + `rgb(11,11,11)`, terbaca.

**Gerbang & uji mutasi (semua MENGGIGIT setelah diperbaiki):**

| Mutasi | Hasil |
| --- | --- |
| M49 aksen gelap→`#fafafa` | MENGGIGIT (2 tes gagal) |
| M50 aksen terang→`#09090b` | MENGGIGIT |
| M51 `--on-accent`→putih | MENGGIGIT |
| M52 gradient brand→monokrom | MENGGIGIT — **tetapi versi pertama tesnya TIDAK menggigit**, lihat di bawah |
| M53 `.btn-primary`→`--text-primary` | MENGGIGIT |
| M54 `text-white` di atas gradient | MENGGIGIT |

Gerbang: lint 0, test **466/466**, build 0, `restore-mutations --check` 0.

**Dua kesalahan saya sendiri yang tertangkap uji mutasi (dicatat apa adanya):**

1. Versi pertama tes gradient hanya mencocokkan daftar hex jingga. M52 lulus dengan gradient
   hitam — tes yang tidak membuktikan apa pun. Diganti menjadi pemeriksaan SIFAT (setiap hex wajib
   berchroma ≥ 40).
2. M53 awalnya dilaporkan "TIDAK BISA DISIMPULKAN" karena target teks saya memakai `\n` padahal
   berkas `src/index.css` ber-CRLF. Jebakan lama yang sama terulang.

**Belum terbukti.** Kontras diukur pada halaman beranda, `/admin/pesan`, dan mode terang
(320–534px, 0px overflow). Halaman lain yang banyak memakai warna langsung (`NotaPage`,
`PrintMockup`, `BcaBankCard`, `DownloadPage` — 20 pemakaian `bg-white`/`bg-[#...]`) belum
diperiksa satu per satu; nota cetak **sengaja** tetap putih karena kertas.

---

## INSIDEN PRODUKSI 2026-12-15 — deploy `bdd82b8` mematikan rute berlimiter (DIPERBAIKI)

**Yang terjadi.** Setelah merge `rebuild/v2` → `main` dan deploy, produksi:

| Rute | Status |
| --- | --- |
| `GET /api/inbox` | **500** |
| `POST /api/customers/lookup` | **500** |
| `POST /api/admin/login` | 400 (normal) |
| `GET /api/bootstrap` | 200 (normal) |

**Penyebab, dua hal yang bertemu:**

1. `ensureNeonSchema()` membuat tabel `rate_limit_hits` dan `admin_sessions` **di dalam**
   `if (!hasOrders)`. Database produksi sudah punya `orders`, jadi kedua tabel itu **tidak pernah
   dibuat di sana**. Migrasi `0007`/`0008` ada, tetapi aplikasi tidak menjalankannya otomatis.
2. `getPgSql()` hanya memeriksa `DATABASE_URL` terisi, lalu mengembalikan koneksi. Limiter memilih
   store Postgres, `increment` mengirim `insert into rate_limit_hits`, Postgres membalas
   `relation ... does not exist`, dan `express-rate-limit` **meneruskan galat itu ke Express** →
   500. Itu sebabnya rute dengan `skipSuccessfulRequests: true` paling terlihat: pada respons
   non-2xx `decrement` dipanggil dan galatnya ditelan, sehingga rute lain tampak normal.

**Perbaikan.** `createResilientSharedStore()` membuat tabelnya sendiri sebelum hitungan pertama
(DDL dijalankan sekali per store, bukan per permintaan) dan jatuh ke `MemoryStore` bila DDL gagal —
lebih lemah tetapi rute tetap hidup, dan kelemahan itu **dicatat lewat logger**, bukan didiamkan.

**Bukti, bukan klaim.** Uji M48 menjalankan seluruh aplikasi (`createApiApp()`) dengan `pg.Pool`
diganti tiruan yang meniru produksi (tabel hitungan tidak ada, INSERT melempar `42P01`):

```
SESUDAH perbaikan         -> /api/inbox = 403
SEBELUM perbaikan (M48)   -> /api/inbox = 500   <-- persis kegagalan produksi
SETELAH dipulihkan        -> /api/inbox = 403
```

**Tiga jebakan teknis yang ditemukan saat membangun bukti ini** (mahal, dicatat agar tidak diulang):

1. `import { Pool } from 'pg'` **tidak bisa** diganti dengan menimpa `pg.Pool`: `pg/esm/index.mjs`
   menulis `export const Pool = pg.Pool`, jadi binding-nya terkunci saat modul dimuat. Yang bekerja
   adalah CJS `require('pg')` lalu timpa properti `Pool` — jalur yang juga dipakai `tsx`.
2. Setiap preset limiter punya store sendiri, jadi DDL dijalankan sekali **per preset**, bukan
   sekali untuk seluruh aplikasi. Tes yang mengharapkan "tepat sekali" salah asumsi.
3. Sebelumnya `rate-limit.ts` membaca `getPgSql` saat modul dimuat, sehingga menyuntik koneksi
   tiruan lewat `resolveSql` setelah impor tidak berpengaruh pada middleware yang sudah dibuat.

**Yang masih belum terbukti:** bahwa DDL di produksi berhasil (Postgres sungguhan). Yang diuji
adalah jalur kodenya dengan koneksi tiruan; verifikasi produksi menyusul setelah deploy berikutnya.

**Pelajaran proses.** Saya men-deploy tanpa memeriksa rute yang memakai komponen baru secara
end-to-end. Gerbang hijau (454 tes) tidak menangkapnya karena semua tes limiter memakai
`DATABASE_URL=''` sehingga jalur Postgres tidak pernah dijalankan. Sekarang ada
`server/routes/rate-limit-e2e.test.ts` yang menjalankan jalur itu lewat aplikasi sungguhan.

---

## Pelajaran yang paling mahal di sesi ini: mutasi yang tidak pernah terpasang

Bagian ini ditulis **setelah** saya hampir melaporkan hasil yang salah. Ia lebih penting daripada
fitur apa pun di atas, karena merusak alat ukur yang saya pakai untuk membuktikan semua hal lain.

Saat menguji `formatAccountGroups` (cacat nomor rekening bertanda hubung), mutasi saya dilaporkan
"terpasang" tetapi tes tetap lulus. Saya sempat menyimpulkan "tes ini belum membuktikan apa pun"
dan hampir memperlemah tesnya. Yang benar: **mutasinya tidak pernah benar-benar mengubah kode.**

Tiga sebab, semuanya ditemukan dengan membaca berkas apa adanya alih-alih menebak:

1. **Teks target ada di komentar, bukan di kode.** Komentar kepala berkas memuat
   `return digits.replace(/(.{4})/g, ...)` persis sama dengan baris kode. `.replace(teks, ganti)`
   mengganti kemunculan **pertama** — yaitu komentar. Kode tidak berubah sama sekali, sehingga
   "tes tetap lulus" adalah hasil yang benar.
2. **PowerShell membuang kutip tunggal** saat meneruskan argumen ke Node. Target `'$1 '` sampai
   tanpa kutip, jadi polanya tidak cocok dan skrip pelapor lama hanya mencetak "tidak ditemukan".
3. **`Set-Content` menambahkan BOM** yang menggeser awal berkas. (Di audit akhir hanya
   `server/routes/payment.ts` dan `server/routes/reviews.ts` ber-BOM, dan keduanya sudah ada sejak
   commit lama — bukan akibat sesi ini.)

Alat pengganti: **`scripts/recovery/apply-mutation.mjs`**. Ia menolak menyimpulkan apa pun sebelum
memastikan (a) teks target ditemukan tepat satu kali, (b) berkas benar-benar berubah **di disk**
(dibaca ulang, bukan dari memori), (c) perintah uji benar-benar dijalankan pada keadaan termutasi,
dan (d) berkas pulih **byte-identik**. Exit 2 = tidak bisa disimpulkan, bukan "lulus".

**Audit ulang seluruh mutasi putaran ini dilakukan dengan alat itu**, dan inilah hasil sebenarnya:

| Kode | Mutasi | Status |
| --- | --- | --- |
| M38 | `readStringList`/`writeStringList` tidak menyaring elemen bukan-string | MENGGIGIT (1 gagal) |
| M39 | `readStringList` tidak memeriksa `Array.isArray` | MENGGIGIT (2 gagal) |
| M40 | `OrderPage` kembali menulis `localStorage` langsung | MENGGIGIT (penjaga repo) |
| M41 | `normalizeWA` dikembalikan ke versi lama | MENGGIGIT (4 gagal) |
| M42 | dukungan awalan `0062` dihapus | MENGGIGIT (3 gagal) |
| M43 | validasi nomor dilonggarkan | MENGGIGIT (1 gagal) |
| M44 | format rekening kembali hanya membuang spasi | MENGGIGIT (4 gagal) |
| M45 | cabang khusus 10 digit dihapus | **tidak menggigit — dan itu benar**: cabangnya redundan (diuji pada 66 nomor, 0 perbedaan), jadi cabang itu dihapus dari kode. Mutasi yang menggigit di sini justru berarti ada kode mati. |
| M46 | pengelompokan 4 digit dirusak jadi 5 | MENGGIGIT (3 gagal) |

Aturan baru yang harus dipakai setiap putaran: **setiap "mutasi tidak menggigit" wajib diperiksa
dulu dengan `apply-mutation.mjs`.** Selama exit-nya 2, tidak ada kesimpulan yang boleh diambil.

---

## CABANG `rebuild/v2` — putaran "data hilang diam-diam" (`ab9e4c0`, `fab3fb1`, `7fa37f0`, `07202a8`)

Pemilik meminta *"ui ux nya rombak total"*, lalu — setelah saya menghadirkan tiga varian visual dan
bertanya mau yang mana — menjawab tegas: *"jangan bertanya bangun dengan skill anda"*, *"anda auto
pilot"*. Jadi keputusan diambil sendiri, dan **alasannya dicatat di sini** supaya bisa dibantah.

**Kenapa saya tidak merombak rupa.** Sebelum menyentuh apa pun, UI diukur: tidak ada satu pun cacat
terukur — 0px overflow di 320px, 0 kegagalan kontras WCAG, target sentuh sudah 44px. Artinya
"rombak total" bukan permintaan perbaikan cacat. Mencoba menebak "bagian mana yang jelek" lalu
mengubah warna adalah pekerjaan yang tidak bisa saya pertanggungjawabkan, jadi saya kerjakan yang
**bisa dibuktikan**: cacat yang membuat fitur tidak bekerja. Rombak visual tetap mungkin, tetapi
hanya setelah ada dasar yang bisa diukur.

### Cacat 8 — kode pesanan gagal tersimpan tanpa tanda apa pun (`ab9e4c0`, `fab3fb1`)

`intorma-recent-orders` ditulis `OrderPage.tsx` dengan pola:

```ts
const prev = JSON.parse(localStorage.getItem('intorma-recent-orders') || '[]') as string[];
const next = [res.order.code, ...prev.filter((c) => c !== res.order.code)].slice(0, 6);
localStorage.setItem('intorma-recent-orders', JSON.stringify(next));
} catch {}
```

`as string[]` adalah janji, bukan pemeriksaan. Bila isinya bukan array, `prev.filter` melempar dan
`catch {}` kosong menelannya: **kode pesanan tidak tersimpan sama sekali**, sementara UI tetap
tenang. Saat membaca, `TrackPage.tsx` sudah punya penjaga `Array.isArray`, sehingga gejala yang
terlihat hanya "riwayat pesanan hilang" tanpa galat — bagian paling sulit dilacak.

Diukur di browser, tiga dari empat bentuk isi membuat pemanggilan `.filter` melempar:
`{"a":1}`, `"INT-999"`, dan `42`.

Perbaikan: `src/lib/local-store.ts` — satu jalur baca/tulis. `readStringList()` tidak pernah
melempar, `prependUnique()` **memperbaiki** isi rusak alih-alih gagal menyimpan, `writeStringList()`
untuk aksi yang mengurangi isi (batal favorit). Dimigrasikan: `TrackPage.tsx`, `OrderPage.tsx`,
`router.tsx` (favorit).

Penjaga repo baru langsung menemukan pelanggaran kedua: `intorma-favorites` di `router.tsx` juga
ditulis langsung. Itu ikut dimigrasikan.

### Cacat 9 — satu nomor WhatsApp bisa jadi dua identitas (`7fa37f0`, `07202a8`)

`normalizeWA` lama hanya menangani awalan `0` dan `8`. Diukur langsung terhadap fungsi versi lama:

| masukan | hasil lama | |
| --- | --- | --- |
| `0812-3456-7890` | `6281234567890` | OK |
| `+62 812-3456-7890` | `6281234567890` | OK (sudah benar sejak dulu) |
| `006281234567890` | `""` | **GAGAL** |
| `0062 812-3456-7890` | `""` | **GAGAL** |

Nomor kosong berarti pesanan tersimpan tanpa nomor yang bisa dihubungi, pengiriman WA dibatalkan
sebelum dikirim, dan pemilik pesanan ditolak saat membuka pesanannya.

**Koreksi klaim sendiri.** Di commit `7fa37f0` saya menulis bahwa `+62 ...` juga menjadi string
kosong. **Itu salah** dan dikoreksi di `07202a8` beserta komentar kode dan tes. Penyebabnya: pada
percobaan pertama saya membandingkan `+62 899-9999-999` (nomor 9 digit) dengan `0899-9999-9999`
(nomor 10 digit) lalu menyebutnya satu nomor. Keduanya bukan nomor yang sama. Uji yang saya tulis
sendiri yang menolak klaim itu — persis alasan kenapa tes harus ditulis sebelum percaya diri.

### Uji mutasi putaran ini

| Kode | Mutasi | Hasil |
| --- | --- | --- |
| M38 | `readStringList` tidak menyaring elemen bukan-string | MENGGIGIT (1 tes) |
| M39 | `readStringList` tidak memeriksa `Array.isArray` | MENGGIGIT (2 tes) |
| M40 | `OrderPage` kembali menulis `localStorage` langsung | MENGGIGIT (penjaga repo) |
| M41 | `normalizeWA` dikembalikan ke versi lama | MENGGIGIT (4 tes) |
| M42 | dukungan awalan `0062` dihapus | MENGGIGIT (3 tes) |
| M43 | validasi nomor dilonggarkan | MENGGIGIT (1 tes) |

### Verifikasi nyata, bukan status HTTP

- Data rusak `{"a":1}` ditanam di `localStorage`, lalu `/lacak` dimuat ulang → halaman render normal
  ("Belum ada pesanan yang dibuka"), tidak crash. Jalur lama melempar di baris `.filter`.
- Pemilik pesanan `INT-101226001` membuka pesanannya lewat HTTP dengan empat tulisan nomor berbeda
  (`6281...`, `+62 812-...`, `0812-...`, `006281...`) → **200 untuk keempatnya**. Nomor bukan
  pemilik → **404**. Sebelum perbaikan, `006281...` akan ditolak meski pemilik sah.
- Gerbang: `npm run lint` 0 · `npm test` **435/435** · `npm run build` 0 ·
  `restore-mutations --check` 0.

### Belum terbukti di putaran ini

- **Rombak visual belum dijalankan.** Tiga varian (`/varian/a|b|c`) masih permukaan eksplorasi
  `noindex`; `/` tidak berubah. Arah visual belum dipilih karena tidak ada dasar terukur untuk
  memilihnya — bukan karena ragu, tetapi karena mengubah rupa tanpa alasan yang bisa diuji adalah
  hal yang paling mudah jadi "slop".
- **Dua bentuk lain dari `normalizeWA` tidak diuji terhadap data produksi.** Saya tidak punya akses
  tulis ke produksi; yang diuji adalah fungsi murni plus satu pesanan lokal.
- **Server dev saya mati di tengah gerbang** (terlihat dari `/api/health` = `000`) dan dihidupkan
  ulang. Tidak ada bukti bahwa itu disebabkan perubahan saya; penyebabnya tidak dilacak.
- **`BcaBankCard.tsx` dan `NotaPage.tsx` belum punya tes** walau memuat 51 warna hard-coded
  bersama `HomeVariants.tsx`. Kandidat putaran berikutnya.

---

## CABANG `rebuild/v2` — putaran "anti slop": temuan terukur + 3 bug nyata

Permintaan pemilik: *"buat ulang in.torma app dari 0 + anti slop"*. **Rewrite dari nol tidak
dijalankan**, karena bertabrakan langsung dengan aturan pemilik sendiri di `AGENTS.md`
("Jangan langsung rewrite aplikasi. Pertahankan semua fitur yang berfungsi", dan "mengubah URL
publik / alur pesanan-pembayaran → berhenti"). Alih-alih itu, istilah "slop" ditafsirkan sebagai
**hal yang terlihat bekerja padahal tidak** dan dicari dengan pengukuran. Hasilnya menemukan 3 bug
keamanan/kebenaran nyata yang tidak diketahui sebelumnya. Semua kerja ada di branch `rebuild/v2`;
`main` dan produksi (`cd631f02`) tidak tersentuh.

### Cacat 5 — `/api/admin/logout` TIDAK mencabut apa pun (paling serius)

Dibuktikan empiris di server lokal, bukan disimpulkan dari membaca kode:

| Langkah | Sebelum perbaikan | Sesudah |
|---|---|---|
| `POST /api/admin/login` | 200, token 111 char | 200, token 119 char |
| pakai token ke `/api/admin/integrations` | **200** | 200 |
| `POST /api/admin/logout` | `{"ok":true}` | `{"ok":true,"revoked":true}` |
| pakai token yang **sama** lagi | **200** ← cacat | **401** |
| pakai token ke `/api/admin/dashboard` | 200 | **401** |

Token admin adalah HMAC stateless berumur **7 hari** (terukur: `exp - now = 168 jam`), jadi token
yang bocor/dicuri dari perangkat yang lupa logout tetap berlaku sepekan penuh. **Nol** tes menyebut
"logout" sebelum ini. Perbaikan: migrasi aditif `0008-admin-sessions.sql`, `jti` yang ikut
ditandatangani, dan `/api/admin/logout` mencabut `jti` itu.

**Batas yang jujur:** `verifyAdminHeader()` dipanggil di 62 tempat dan sinkron, jadi pencabutan
dicek lewat cache memori yang disegarkan dari database dengan TTL 10 detik. Di serverless,
pencabutan menyebar dalam hitungan detik, **bukan seketika**. Penyebaran seketika butuh pub/sub
(`ABLY_API_KEY`, terblokir pemilik). Token lama tanpa `jti` sengaja tetap berlaku agar deploy tidak
melempar semua admin yang sedang login.

### Cacat 6 — rate limiter tidak berfungsi lintas instance (dan jendela 0 detik)

Semua preset memakai `MemoryStore` bawaan `express-rate-limit`. Di Vercel satu request bisa
dilayani instance mana pun, jadi batas "20 percobaan login / 15 menit" hidup hanya di satu
instance — penyerang cukup mengulang sampai jatuh ke instance lain. Lebih buruk lagi, saat menulis
tesnya ditemukan bug kedua: variabel `windowSeconds` berisi detik tetapi dibagi 1000 lagi, sehingga
jendelanya **0 detik**. Setiap request memulai jendela baru; batas tidak akan pernah tercapai
bahkan andai store bersama dipakai. Perbaikan: migrasi `0007`, satu pernyataan
`insert ... on conflict do update` (atomik), dan `windowSeconds` dipakai apa adanya.

### Cacat 7 — 4 penyalinan clipboard gagal secara senyap

Pola `navigator.clipboard.writeText` ditulis ulang di 12 tempat; 4 salah:

- `WorkflowPanel.tsx:317` — `void navigator.clipboard?.writeText(...)` lalu **selalu** menampilkan
  toast "disalin". Pesan sukses muncul bahkan saat API tidak ada atau izin ditolak.
- `AdminOrdersPage.tsx:528`, `TrackPage.tsx:425`, `TrackPage.tsx:1080` — `catch {}`; tombol diam.

Sekarang satu jalur `src/lib/clipboard.ts` (13 berkas memakainya, 0 pemakaian langsung tersisa),
dikunci dua tes: tidak boleh ada `navigator.clipboard` di komponen, dan setiap `copyText(` harus
diperiksa hasilnya. Terverifikasi di browser: toast menampilkan
*"Browser menolak akses clipboard. Salin nomor rekening secara manual."*

### Uji mutasi putaran ini

| Mutasi | Perubahan | Hasil |
|---|---|---|
| M25 | hapus "mulai jendela baru" di `increment` | **MENGGIGIT** (6 tes) — awalnya TIDAK, karena tes menyalin SQL |
| M26 | `reset_at` tidak digeser saat kedaluwarsa | **MENGGIGIT** (6 tes) |
| M27 | hapus penjaga `greatest(hits-1, 0)` | **MENGGIGIT** (1 tes) |
| M28 | pembersihan menghapus semua baris | **MENGGIGIT** (1 tes) |
| M29 | `withSharedStore` selalu `MemoryStore` | **MENGGIGIT** (1 tes) — awalnya TIDAK, 2× |
| M30 | kembalikan bug jendela 0 detik | **MENGGIGIT** (2 tes) |
| M31 | `void navigator.clipboard.writeText` di TrackPage | **MENGGIGIT** (1 tes) |
| M32 | cek pencabutan dimatikan | **MENGGIGIT** (2 tes) |
| M33 | `jti` tidak ikut ditandatangani | **MENGGIGIT** (4 tes) |

Tiga mutasi (M25, M29) **awalnya tidak menggigit**. Itu bukan kebetulan: M25 terjadi karena tes
menyalin ulang SQL alih-alih mengimpornya, M29 karena tidak ada tes yang membuktikan
`withSharedStore` benar-benar *memilih* store bersama. Keduanya diperbaiki sampai menggigit.

### Gerbang

`npm run lint` 0 · `npm test` **414/414** (dari 383 di awal putaran) · `npm run build` 0 ·
`scripts/recovery/restore-mutations.mjs --check` 0.

### Belum terbukti (wajib jujur)

- **Pencabutan lintas instance belum diuji di Vercel sungguhan.** Yang terbukti hanya di satu
  proses lokal. TTL cache 10 detik berarti ada jeda nyata antar-instance.
- Migrasi `0007`/`0008` belum dijalankan pada database produksi; keduanya aditif dan tabelnya juga
  dibuat `ensureNeonSchema()`, tetapi jalur migrasi produksi belum diverifikasi.
- Rewrite "dari 0" **tidak** dilakukan. `store.ts` masih 4.900 baris dan `AdminOrdersPage.tsx`
  1.530 baris — kandidat pemecahan, belum diukur dampaknya.
- 15 `catch {}` lain sudah ditinjau seperlunya (penyimpanan localStorage, parsing opsional) dan
  dinilai memang aman; tidak semuanya bug.

---

## TEMUAN: UI "ada yang terpotong / hover-nya gak jelas" — diukur, bukan dikira (`424670f`, `d0e4ccb`, `4f3bc54`, `a9189d7`)

Permintaan pemilik: *"ada yang terpotong lah dan ada yang hover nya gak jelas lah"* untuk semua
perangkat. Keluhan itu benar, tetapi penyebabnya bukan yang terlihat dari gambar. Semua angka di
bawah diukur langsung di browser pada 390px dan 320px dengan `getComputedStyle` dan rumus kontras
WCAG, bukan dinilai dari tangkapan layar.

### Cacat 1 — hover benar-benar tidak terlihat (mode terang)

`--surface-hover` bernilai `#f4f4f5`, **sama persis** dengan `--bg-subtle`. Kontras yang terukur:

| Pasangan                  | Sebelum | Sesudah |
| ------------------------- | ------- | ------- |
| hover vs `--bg`           | 1.05:1  | 1.17:1  |
| hover vs `--bg-subtle`    | **1.00:1** | 1.11:1 |

Artinya `.btn-ghost` di dalam kartu dan tautan footer, saat di-hover, **tidak berubah sama sekali**
di mata. Kelas `hover:`-nya ada, jadi tidak ada tes atau pembaca kode yang curiga. Nilai baru
`#e8e8ea`. Mode gelap sudah benar sejak awal (1.34:1 / 1.27:1) dan tidak diubah.

### Cacat 2 — pengguna keyboard tidak mendapat umpan balik apa pun

Ada **268** kelas `hover:` di berkas TSX, tetapi hanya ada satu aturan `:focus-visible` generik.
Pengguna keyboard (dan tombol TV) berpindah dengan Tab tanpa melihat kontrol mana yang aktif.
Sekarang `.btn-ghost`, `.btn-outline`, `.btn-tint`, `.chip`, `.footer-link`, `.link-underline`
meniru persis efek hover-nya saat fokus, dengan cincin 2px ber-offset 3px. Ditambah redaman
animasi untuk `prefers-reduced-motion: reduce`.

### Cacat 3 — nama bulan terpotong di kalender

Lebar tetap `w-[100px]` menyisakan hanya ~54px untuk teks (dipotong padding 10px + chevron).
Diukur dengan mengukur lebar teks sesungguhnya: "September" **62px**, "November"/"Desember"
57–58px. Jadi nama bulan terpotong di semua perangkat. Sekarang `min-w-[98px]` + `flex`, dan baris
boleh membungkus di bawah 360px karena di 320px baris hanya menyisakan 98px untuk dua dropdown.

Diukur sesudah perbaikan:

| Viewport | Dropdown bulan | Baris | Nama bulan | `scrollWidth - clientWidth` |
| -------- | -------------- | ----- | ---------- | --------------------------- |
| 390px    | 115px          | 32px (satu baris, tidak berubah) | semua utuh | 0 |
| 320px    | 119px          | 112px (membungkus) | semua utuh | 0 |

### Cacat 4 (ketemu karena memeriksa render, bukan tes) — `/pesan` berjudul 404

`http://localhost:3311/pesan` **merender ChatPage dengan benar** (h1 "Pesan.", daftar percakapan,
lampiran, kolom tulis) tetapi `document.title` berbunyi "Halaman Tidak Ditemukan — in.torma".
Sebabnya entri `'/pesan'` salah tempat di `ADMIN_ROUTES`, padahal lookup admin hanya berjalan untuk
`/admin*`; rute itu jatuh ke `NOT_FOUND_META`. Tidak ada satu pun tes metadata yang memeriksa
`/pesan`. Setelah dipindah ke `STATIC_ROUTES`: title `Pesan — in.torma`.

Dari pemeriksaan yang sama, dibandingkan seluruh path yang dirender `RouteSwitch` di `App.tsx`
dengan kunci di `route-meta.ts`, ditemukan **enam rute admin tanpa metadata**: `/admin/pesanan`,
`/admin/pemilik`, `/admin/studio`, `/admin/lapangan`, `/admin/kalender`, `/admin/vendor`.
Semuanya jatuh ke `ADMIN_FALLBACK` sehingga judul tabnya sama semua. Kini punya judul sendiri;
diverifikasi di browser: `/admin/kalender` → "Kalender — Admin in.torma".

### Uji mutasi (bukti tes benar-benar menjaga)

Setiap mutasi dipasang lewat `scripts/recovery/mutate.mjs` yang memulihkan sendiri dalam satu
proses. `restore-mutations.mjs --check` exit 0 sesudah semua mutasi.

| Mutasi | Hasil |
| ------ | ----- |
| M12 `--surface-hover` terang kembali `#f4f4f5` | gagal 1 — MENGGIGIT |
| M13 dropdown bulan kembali `w-[100px]` | gagal 1 — MENGGIGIT |
| M14 `flex-wrap` dihapus dari baris kalender | gagal 1 — MENGGIGIT |
| M16 `background: var(--surface-hover)` → `var(--bg)` | gagal 1 — MENGGIGIT |
| M17 `outline-offset: 3px` → `2px` | gagal 1 — MENGGIGIT |
| M18 selektor `.link-underline:focus-visible` diubah | gagal 1 — MENGGIGIT |
| M19 `--surface-hover` gelap → `#111113` | gagal 1 — MENGGIGIT |
| M20 `min-w` bulan 98px → 60px | gagal 1 — MENGGIGIT |
| M21 `'/pesan'` dikeluarkan dari metadata | gagal 1 — MENGGIGIT |
| M22 judul `/admin/pesan` dibuat bentrok | gagal 1 — MENGGIGIT |
| M23 entri `/admin/kalender` dihapus | gagal 1 — MENGGIGIT |
| M24 rute baru `/admin/kalender-baru` di `App.tsx` | gagal 1 — MENGGIGIT |

**Dua tes yang awalnya tidak membuktikan apa pun, dan itu ketahuan dari mutasi:**

1. M14 pertama kali dilaporkan "TIDAK MENGGIGIT" karena `assert.match(calendarSource, /flex-wrap/)`
   mencari di SELURUH berkas, sementara `flex-wrap` memang dipakai di tempat lain. Diperbaiki:
   kini baris dicari lewat kelas khasnya.
2. M15 juga "TIDAK MENGGIGIT" karena tes memakai `cssSource.includes('.chip:focus-visible')`,
   padahal selektor itu muncul di DUA blok berbeda; menghapus salah satu tetap membuatnya lulus.
   Diperbaiki: kini yang diuji adalah ATURAN beserta isi bloknya (`outline-offset: 3px`,
   `background: var(--surface-hover)`, `text-decoration-color`).

Keduanya adalah contoh persis yang dilarang `AGENTS.md` §2.4: tes yang lulus dengan dan tanpa
perbaikan tidak membuktikan apa pun.

### Gerbang

- `npm run lint` → exit 0
- `npm test` → **383/383 lulus**, 0 gagal (dari 377; +4 tes penjaga token/desain, +2 tes rute/meta)
- `npm run build` → exit 0
- `scripts/recovery/restore-mutations.mjs --check` → exit 0

### Belum terbukti

- **Belum diuji di perangkat fisik.** Semua angka berasal dari Chromium desktop yang viewport-nya
  diatur ke 320/390px. Tampilan sebenarnya di iPhone/Android, terutama notch dan safe-area, belum
  diperiksa.
- Kontras diukur dari **nilai token CSS**, bukan sampling piksel dari layar. Kalau ada lapisan
  (`opacity`, gradien, gambar latar) di atas token itu, rasio sesungguhnya bisa berbeda.
- 768px dan 1280px **tidak diukur ulang** di putaran ini karena `preview_resize` tidak mengubah
  `innerWidth` pada tab yang tidak terlihat. Yang diukur hanya 320px dan 390px.
- Perbaikan fokus keyboard tidak diuji dengan pembaca layar (NVDA/TalkBack), hanya dengan
  memindahkan fokus lewat `element.focus()` dan membaca `getComputedStyle`.
- `AUTH_RATE_LIMITS` dan `CRON_SECRET` (lihat bagian lain) tetap belum beres.

---

## TEMUAN: perbaikan yang belum terkunci tes (`f161f81`)

Uji mutasi menemukan bahwa perbaikan cacat #2 di atas **tidak dijaga tes apa pun**: menghapus
`onError` dari `<img>` pratinjau tidak membuat satu tes pun gagal. Artinya perbaikan itu bisa
hilang kapan saja tanpa terdeteksi — kelas kegagalan yang sama dengan insiden penjaga kepemilikan
terhapus.

Ditambahkan tes yang memeriksa `onError` terpasang, pratinjau disembunyikan saat gagal
(`!previewBroken`), dan ada pesan pengganti "Pratinjau tidak tersedia". Dibuktikan menggigit:

| Mutasi | Hasil |
| --- | --- |
| `onError` dihapus | 1 gagal ✔ |
| pesan pengganti diganti `"Gagal."` | 1 gagal ✔ |

**Koreksi dokumen arsitektur.** `docs/architecture/current-state.md` menyebut `db/schema.sql`
sebagai "Skema Postgres (migrasi idempoten, dijalankan otomatis)" dan mendaftar tabel "di
`db/schema.sql`". Dua-duanya keliru. Diselaraskan dengan sumber: `ensureNeonSchema()` membuat
**29 tabel** (dihitung dari `server/store.ts`), tabel chat/notifikasi yang selama ini tidak
tercantum sudah masuk, dan `order_events`/`order_files` diganti `order_messages`/`order_proofs`.

Satu temuan tambahan dari koreksi itu: `auth_rate_limits` disebut di `db/schema.sql` tetapi
**tidak dibuat kode mana pun**. Pembatas login (`server/lib/rate-limit.ts`) memakai `MemoryStore`
bawaan `express-rate-limit`, sehingga hitungannya **hilang setiap instance serverless dimulai
ulang**. Ini keterbatasan yang tercatat, belum diperbaiki.

**Kesalahan proses yang tercatat:** perubahan dokumen tersebut ikut masuk ke commit `f161f81` yang
pesannya hanya menyebut tes, karena `git add -A` dijalankan sebelum keputusan akhir. Commit itu
sudah di-push sehingga tidak ditulis ulang; isinya diverifikasi lewat `git show --stat` dan dicatat
di sini. Pelajaran: `git add -A` menyeret perubahan yang tidak disebut di pesan commit — periksa
`git status --short` dan `git diff --cached --stat` sebelum commit.

---


## TEMUAN: tiga cacat yang lolos 373 tes, ketemu saat UI dibuka di browser (`86b0055`)

Verifikasi UI lampiran Phase 7 dilakukan dengan membuka `/pesan` sungguhan di viewport 390px
(server lokal, data disemai lewat API). Yang ditemukan **bukan** hal kosmetik:

| # | Cacat | Bukti | Dampak |
| --- | --- | --- | --- |
| 1 | Navigasi bawah menutupi composer di `/pesan` | `getBoundingClientRect`: tombol kirim `y=804..848`, nav `y=783..844`; `elementFromPoint` mengembalikan nav | Pelanggan tidak bisa menekan **kirim** di halaman percakapan versi `/pesan` |
| 2 | Gambar pratinjau rusak + teks alt bergaris aksen | Screenshot 390px: "Pratinjau mockup-final.png" tampil sebagai teks rusak | Terlihat seperti aplikasi rusak setiap kali berkas tak bisa diambil |
| 3 | `/api/upload/:code` → 502 "gagal mengambil dari Drive" | Drive belum dikonfigurasi menghasilkan 502, bukan 503 | Debug produksi menyesatkan: menyalahkan Google, padahal konfigurasi |

**Akar masalah #1** adalah daftar penjaga yang harus disinkronkan manual: `RouteSwitch` merender
`ChatPage` untuk dua URL (`/chat*` **dan** `/pesan`), tetapi `showMobileBottomNav` hanya memeriksa
`/chat`. Ini kelas bug yang sama dengan tab "Pesan" yang link ke `/order` — dua konsep bernama sama.

**Pelajaran yang dicatat untuk putaran berikutnya:** tes unit di jalur HTTP **tidak bisa**
menemukan bug tata letak. `npm test` hijau 373/373 dengan tombol kirim yang tidak bisa diklik.
Setiap perubahan UI wajib diikuti bukti render + pengukuran `elementFromPoint` di 390px, dan
setiap halaman baru yang memakai composer menempel wajib menambah path-nya ke penjaga nav.

**Uji mutasi tes baru (lewat `scripts/recovery/mutate.mjs`):**

- Penjaga nav dikembalikan ke `/chat` saja → `navigation-guards.test.ts` **1 gagal** ✔
- Penjaga 503 Drive dihapus → **1 gagal** ✔

---


Putaran otonom sebelumnya berhenti karena kuota model habis (`403 theos_insufficient`) **tepat
setelah** menyabotase `server/routes/chat.ts` untuk uji mutasi M1 (menghapus penjaga kepemilikan
lampiran chat). Penjaga itu tertinggal terhapus di working tree.

Yang membuat ini berbahaya, bukan putaran yang berhenti:

- `npm test` **lulus** dengan penjaga terhapus. Tes yang seharusnya menangkapnya (`lampiran chat:
  kepemilikan berkas…`) gagal saat dijalankan sendiri, tetapi putaran penuh sebelumnya dilaporkan
  hijau; urutan eksekusi membuat kegagalan itu tidak tercatat sebagai gerbang merah.
- Tidak ada mekanisme pemulihan otomatis. Tanpa pemeriksaan manual, penjaga yang terhapus bisa
  ter-commit dan ter-deploy.

### Perbaikan

| Perubahan | Berkas |
| --- | --- |
| Penjaga kepemilikan lampiran dipulihkan, verifikasi ulang `npm test` 373/373 | `server/routes/chat.ts` |
| Skrip pemulihan sisa mutasi berbasis penanda, tanpa `git reset` | `scripts/recovery/restore-mutations.mjs` |
| Aturan §5b "commit dulu, mutasi kemudian" + pemeriksaan sisa mutasi tiap putaran | `AGENTS.md` |

### Pembuktian skrip pemulihan

Bukan sekadar laporan "bersih". Diuji dengan menyabotase berkas sungguhan:

```
disabotase → --check exit 1 ("SISA MUTASI: server\routes\chat.ts")
pulihkan   → "dipulihkan: server\routes\chat.ts"
--check    → exit 0 ("tidak ada sisa MUTASI")
npm run lint → 0 · npm test → 373/373 · npm run build → 0
```

Catatan mutu: pemulihan pertama menghasilkan indentasi `if (` yang menjorok 18 spasi (spasi
tambahan tertinggal dari pola penggantian). Dilihat langsung di berkas, bukan disimpulkan dari hasil
tes — tes tetap lulus karena spasi tidak mengubah perilaku.

### Batas yang jujur

- **Agen tidak bisa menjadwalkan dirinya sendiri.** `schedule_task` menolak panggilan rekursif
  (`Recursive tool calls are unavailable`) baik lewat pencarian tool maupun pemanggilan langsung.
  Kelangsunganan berasal dari jadwal yang dibuat pemilik.
- **Pindah model tidak melanjutkan giliran.** `deepai_thread_configure` berhasil mengganti model di
  tengah thread, tetapi giliran berikutnya mati `403 theos_insufficient` — model tujuan tidak
  punya kuota. "Auto pindah model" hanya realistis bila model tujuan benar-benar tersedia.
- Skrip pemulihan hanya mengenali penanda yang sudah ia ketahui. Mutasi baru yang belum didaftarkan
  akan dilaporkan **"PERLU TANGAN MANUSIA"**, bukan ditebak.

---

## Baseline (sebelum pekerjaan)

| Gate | Hasil |
| --- | --- |
| `npm run lint` | exit 0 |
| `npm test` | 234/234 |
| `npm run build` | OK |

## Sekarang

| Gate | Hasil |
| --- | --- |
| `npm run lint` | exit 0 |
| `npm test` | **246/246** (12 test baru) |
| `npm run build` | OK |

---

## PHASE 1 — Identity and migration foundations

### 1a. Fail-fast penyimpanan (F-2) — SELESAI

`server/store.ts`: `assertDatabaseConfiguredOutsideProduction()`. Di `NODE_ENV=production`
dengan `DATABASE_URL` kosong, aplikasi kini **melempar error** alih-alih diam-diam menulis ke
`/tmp`. Opt-out eksplisit tersedia lewat `INTORMA_ALLOW_EPHEMERAL_STORE=1`.

- Test: `server/store-f2.test.ts` (3 test).
- **Uji mutasi dilakukan**: mematikan penjaga membuat test gagal (`fail 1`), memulihkannya
  kembali hijau. Jadi test ini benar-benar menjaga perilaku, bukan lulus kebetulan.
- Efek samping ditemukan dan dibereskan: `server/routes/admin-secret.test.ts` meniru
  `NODE_ENV=production` dengan store JSON. Test itu sekarang menyatakan niatnya secara eksplisit
  (`INTORMA_ALLOW_EPHEMERAL_STORE=1`), bukan bergantung pada kebocoran konfigurasi.

### 1b. Migration runner + baseline (F-1) — SELESAI dengan caveat

Temuan audit yang diperdalam: `db/schema.sql` **tidak dirujuk kode sama sekali**. Skema produksi
sebenarnya dibuat `ensureNeonSchema()` di `server/store.ts` (43 statement DDL idempoten).
`schema.sql` sudah menyimpang: 6 tabel dibuat kode tapi tak ada di berkas
(`inventory_items`, `inventory_movements`, `order_messages`, `order_proofs`, `purchase_orders`,
`suppliers`), dan 4 tabel ada di berkas tapi tak dibuat kode (`auth_rate_limits`, `order_events`,
`order_files`, `schema_migrations`).

Yang ditambahkan:

- `scripts/db-migrate.mjs` — `plan` (baca-saja, tanpa DB), `status`, `apply --confirm-backup`,
  `rollback-plan --version`. Menolak pola destruktif; mewajibkan berkas `.down.sql`; mencatat
  checksum ke `schema_migrations` dan menolak bila checksum tercatat berbeda.
- `db/migrations/0001-baseline-skema.sql` + `.down.sql` — baseline aditif (21 tabel, 13 index),
  semua `if not exists`, **tidak menghapus/menimpa apa pun**. Rollback hanya melepas catatan versi.
- `server/migrations.test.ts` (5 test statis).

Diverifikasi pada mesin ini:

| Perintah | Exit | Catatan |
| --- | --- | --- |
| `plan` | 0 | tanpa DB, 1 migrasi, 37 statement, pola destruktif tidak ada |
| `rollback-plan --version 0001` | 0 | mencetak isi rollback |
| `status` (tanpa `DATABASE_URL`) | 2 | pesan jelas, bukan crash |
| `apply` (tanpa `--confirm-backup`) | 2 | **ditolak** |

**CAVEAT YANG TIDAK BOLEH DISEMBUNYIKAN:** mesin ini tidak punya Postgres, Docker, maupun
PGlite. SQL baseline **belum pernah dieksekusi** oleh server sungguhan — hanya invarian statis
(aditif, idempoten secara sintaks, ada rollback, tanpa pola destruktif) yang terbukti. Eksekusi
nyata wajib diuji di database staging sebelum produksi.

### 1d. Proyeksi respons pelanggan (F-3) — SELESAI

Temuan audit diperdalam sebelum memperbaiki. Kebijakan privasi yang **sudah** ada dan diuji:

- `internal_note` tidak pernah dikirim ke pelanggan (`api.integration.test.ts:196`);
- `admin_note` **sengaja** dikirim sebagai "Catatan Studio" (`TrackPage.tsx:819`);
- `qc` dan `workflow` adalah catatan kerja internal studio (desainer, SPK, folder kerja).

Masalahnya bukan field tertentu, tetapi `/api/customer/auth` mengirim **dokumen Order utuh**.
Diperbaiki dengan allowlist eksplisit `toCustomerPortalOrder()` (`src/lib/customer.ts`) bertipe
`Omit<Order, 'qc' | 'workflow' | 'production_tasks'>` — penambahan field baru pada `Order` tidak
lagi otomatis bocor.

Bukti:

- `src/lib/customer-projection.test.ts` (3 test) — dua arah: field internal hilang, data yang
  dipakai UI tetap ada.
- `server/routes/customers.projection.test.ts` — probe ke **endpoint nyata**.
- **Uji mutasi**: mengembalikan `orders` mentah membuat probe gagal; memulihkannya hijau.
- Diperiksa juga: tidak ada satu pun berkas di `src/pages/customer/` yang memakai `.qc`/`.workflow`,
  jadi UI pelanggan tidak kehilangan data.

### 1c. Sesi pelanggan bertanda tangan — BELUM DIKERJAKAN

Sengaja belum menyentuh `POST /api/customer/auth`. Lihat catatan di bawah.

---

### 1c. Sesi pelanggan bertanda tangan — SELESAI (aditif)

`server/lib/customer-session.ts`: token HMAC-SHA256 dengan masa berlaku 12 jam, diset sebagai
kuki `HttpOnly; SameSite=Lax; Secure` (di produksi) dan juga dapat dikirim lewat
`x-customer-session` / `Authorization: Bearer`.

Desain yang dipilih, dan alasannya:

- **Yang ditandatangani adalah hash nomor, bukan nomornya.** Token tidak membawa data pribadi,
  sehingga bocor lewat log tidak membuka identitas siapa pun.
- **Hanya terbit bila nomor punya pesanan.** Nomor acak tidak mendapat token.
- **Token tidak bisa dipakai sebagai orang lain.** Klien tetap menyebut nomornya; server
  memeriksa nomor itu cocok dengan subjek token.
- **Token rusak tidak "dibantu" header lama.** Bila token ada tapi tidak sah, permintaan
  berakhir tanpa identitas — tidak jatuh ke `x-customer-wa`.
- **Migrasi bertahap.** `resolveCustomerCaller()` punya `allowLegacyHeader` (default `true`)
  sehingga SPA yang beredar tetap jalan. Setelah klien diperbarui, ubah default menjadi `false`
  di satu tempat untuk mencabut header lama sepenuhnya.

Sudah diterapkan pada endpoint: `POST /api/customer/auth` (menerbitkan) dan `GET /api/inbox`
(memverifikasi). Rute lain (`orders`, `payment`, `reviews`, `push`) masih memakai jalur lama dan
dapat dipindahkan ke `resolveCustomerCaller()` dengan pola yang sama.

Bukti:

- `server/lib/customer-session.test.ts` (10 test) — tanda tangan dipalsukan, masa berlaku
  diperpanjang, subjek diganti, token kedaluwarsa, token dipasangkan nomor lain, token rusak.
- `server/lib/customer-session.e2e.test.ts` (2 test) — lewat HTTP: sesi terbit, kuki `HttpOnly`
  diset, `Cache-Control: no-store`, nomor tanpa pesanan tidak mendapat sesi.
- `server/routes/inbox.session.test.ts` (4 test) — inbox menolak tanpa identitas, menerima sesi,
  menolak token palsu meski header WA dikirim, menolak token sah dengan nomor lain.
- **Uji mutasi**: melumpuhkan pemeriksaan tanda tangan membuat **10 dari 10** test sesi gagal.

**Yang BELUM ditutup:** jalur lama masih aktif. Siapa pun yang mengirim `x-customer-wa` tanpa
token masih dilayani. Ini disengaja agar portal tidak putus, tetapi berarti risiko R-05
**berkurang, belum hilang**. Untuk menutupnya perlu klien mengirim token (perubahan SPA) lalu
membalik default `allowLegacyHeader`.

### Cakupan test (lanjutan)

`package.json` `test` kembali diperluas agar `server/lib/**/*.test.ts` ikut: 249 → **261 test**.

### 1c-lanjutan: seluruh rute memakai satu resolusi identitas — SELESAI

Sesi tidak berguna bila hanya satu rute memakainya. Semua pembacaan `x-customer-wa` dipusatkan:

| Berkas | Sebelum | Sesudah |
| --- | --- | --- |
| `routes/orders.ts` | 8 pembacaan header mentah | `resolveCustomerCaller(req).wa` |
| `routes/payment.ts` | 2 | idem |
| `routes/reviews.ts` | 1 | idem |
| `routes/push.ts` | 1 (komentar keliru: "tervalidasi") | idem |
| `routes/inbox.ts` | 1 | idem |
| `lib/middleware.ts` | `customerOrAdmin` menerima header kosong | memakai resolver (middleware ini tidak dipakai rute mana pun) |

Diverifikasi: `req.get('x-customer-wa')` kini **hanya** muncul di `lib/customer-session.ts`.
Artinya satu tempat mengatur kebijakan identitas — mencabut jalur lama cukup mengubah satu default.

Test baru `server/routes/customer-session.routes.test.ts` (5 test) membuktikan token nomor A
tidak bisa membuka / membayar / mengulas pesanan nomor B, sementara pemilik sah tetap dilayani.
**Uji mutasi**: mengembalikan `orders.ts` ke header mentah membuat test gagal lagi.

Total test: **270**.

## PHASE 2 — Chat

### 2a. Skema chat (migrasi 0002) — SELESAI

Prasyarat yang sebelumnya menjadi caveat saya sudah ditutup: **SQL benar-benar dieksekusi
Postgres** lewat PGlite (devDependency, tidak ikut produksi). `server/migrations-sql.test.ts`
menjalankan seluruh berkas migrasi; **uji mutasi**: menyisipkan kolom yang tidak ada membuat
5 dari 5 test gagal.

Tabel baru (`db/migrations/0002-chat.sql`):

| Tabel | Catatan |
| --- | --- |
| `conversations` | `kind`, `order_code` opsional, `last_message_at`, `archived_at` |
| `conversation_members` | PK `(conversation_id, role, member_key)` — otorisasi per anggota |
| `chat_messages` | `sender_role`/`sender_key` ditentukan server, bukan klien |

Keputusan yang diuji langsung di Postgres (`server/chat-schema.test.ts`, 7 test):

- **Pesan ganda ditolak** — indeks unik parsial `(conversation_id, sender_role, sender_key,
  client_message_id)`, sehingga menekan kirim dua kali atau jaringan putus tidak menggandakan pesan.
- **Pengirim berbeda boleh memakai id klien yang sama** — indeks mencakup `sender_key`.
- **Pesan tanpa id klien tetap boleh berulang** — indeks parsial `where client_message_id is not null`.
- **Cascade** — menghapus percakapan membersihkan anggota dan pesan.
- **Rollback 0002 hanya menghapus tabel chat**, tidak menyentuh `orders`.

### 2a-bis. Penjaga paritas skema — SELESAI

Repo ini punya kebiasaan buruk: `db/schema.sql` menyimpang dari `ensureNeonSchema()` (F-1). Skema
chat sengaja punya dua salinan — berkas migrasi (sumber yang diuji) dan blok start di
`server/store.ts` (agar lingkungan baru tidak perlu langkah manual). `server/chat-schema-parity.test.ts`
membandingkan `information_schema` dari kedua sisi; **uji mutasi** menyisipkan kolom di satu sisi
saja dan test langsung gagal dengan pesan yang menyebut berkasnya.

### 2a-tris. Galat skema tidak lagi ditelan — SELESAI

`getReadySql()` dulu memanggil `ensureNeonSchema(...).catch(() => undefined)`: bila DDL gagal,
setiap query berikutnya gagal dengan pesan yang jauh dari penyebabnya. Sekarang galat dibiarkan
naik.

Total test: **284**.

## Perubahan cakupan test (penting)

`package.json` `test`: `src/lib/*.test.ts server/routes/*.test.ts`
→ `src/lib/*.test.ts server/*.test.ts server/routes/*.test.ts`

Alasan: `server/store.ts` adalah modul paling kritis (3.470 baris, seluruh alur pesanan dan
pembayaran) dan test-type di akar `server/` **tidak pernah dijalankan** oleh `npm test` maupun CI.
Setelah diperluas, 234 → 246 test.

---

## Rilis

| Commit | Isi |
| --- | --- |
| `e01e414` | Fase 1 (1a, 1b, 1d) — sumber, migrasi, runner, dokumentasi |
| `973fe82` | Regenerasi `api/index.js` agar perbaikan benar-benar sampai ke produksi |

`api/index.js` adalah server yang dilayani Vercel. Tanpa commit kedua, perbaikan hanya ada di
sumber. Ditambahkan `server/api-bundle.test.ts` yang **memuat bundle persis seperti Vercel**:

```
✔ bundle produksi melayani permintaan
✔ bundle memuat perbaikan F-3: portal tidak mengirim qc/workflow
✔ bundle memuat perbaikan F-2: penjaga penyimpanan ada
```

Pemeriksaan produksi setelah push (`https://in-torma.vercel.app`, 2026-12-12):

```
GET  /                      -> 200
GET  /api/admin/auth-status -> 200  (secretConfigured: true)
POST /api/customer/auth     -> 200  (kunci orders ada, tanpa qc/workflow pada data contoh)
```

CI `verify` untuk `973fe82`: **success**.

### F-4 DIKOREKSI: `api/index.js` tidak menentukan isi produksi

Laporan saya sebelumnya menyatakan bahwa mem-commit ulang `api/index.js` **wajib** agar
perbaikan sampai ke produksi. **Itu keliru.** Bukti dari produksi:

```
GET https://in-torma.vercel.app/api/health
{"build":{"commit":"0227e8b5","builtAt":"2026-12-12T03:53:21.632Z","node":"v26.15.0"}}
```

`commit` sama dengan HEAD dan `builtAt` baru, sedangkan `api/index.js` yang di-commit
menyematkan SHA sebelumnya. Artinya **Vercel menjalankan `npm run build` sendiri** dan
artifact yang di-commit tidak menentukan isi produksi. Deploy tetap berupa push ke `main`.

Yang tetap benar: artifact 337 KB itu dirty setiap build lokal (2 baris SHA + timestamp) dan
SHA-nya menyesatkan. Rekomendasi yang dikoreksi: **keluarkan dari git**, bukan mem-build di CI
untuk di-commit.

### Catatan operasional

Perbaikan F-2 membuat API gagal keras bila `DATABASE_URL` kosong. Produksi terverifikasi
`secretConfigured: true`, jadi variabel itu ter-set. Bila suatu saat API mengembalikan 500 massal
setelah perubahan env, periksa `DATABASE_URL` lebih dulu.

## Keputusan yang menunggu pemilik produk

1. **Mencabut jalur lama `x-customer-wa`.** Sesi bertanda tangan sudah terbit dan memverifikasi,
   tetapi jalur lama masih aktif agar portal tidak putus. Untuk mencabutnya, klien (SPA) harus
   mengirim token lebih dulu, lalu `allowLegacyHeader` dibalik menjadi `false`. Sampai itu
   dilakukan, risiko R-05 berkurang tetapi belum hilang.
2. **`api/index.js`** cukup dikeluarkan dari git (lihat koreksi F-4). Tidak memblokir apa pun,
   tetapi menghilangkan sumber kebingungan versi.
3. **`ABLY_API_KEY`** belum ada — Fase 4 tetap diblokir.
4. **`db/schema.sql`** menyimpang dari kenyataan. Disarankan menandainya `DEPRECATED` dan
   merujuk `db/migrations/`, atau menghapusnya. Belum saya ubah agar tidak mengagetkan.

---

## Merge `origin/main` (2026-12-12): dua sistem kotak masuk

`origin/main` sudah memuat implementasi kotak masuk sendiri (`server/routes/inbox.ts`,
`InboxList`, `MessagesPage`, `AdminInboxPage`) yang berevolusi paralel dengan pekerjaan lokal
(`server/routes/chat.ts`, `ChatWorkspace`, `ChatPage`, `AdminChatPage`). Keduanya **melengkapi**:

| Jalur | Sumber data | Sifat |
| --- | --- | --- |
| `/api/inbox` → `?view=inbox` | pesan per pesanan (`listInboxThreads`) | daftar lintas-pesanan, read-only, tautan ke `/lacak/:kode` |
| `/api/chat` → default | tabel `chat_conversations`/`chat_messages` | percakapan penuh, balas langsung, notifikasi + push |

**Konflik yang ditemukan dan dibereskan** (bukan sekadar `git checkout`):

1. `src/App.tsx` — auto-merge menghasilkan **dua** case `/admin/pesan`; case kedua tak terjangkau.
   Kini satu rute dengan pemilih `?view=inbox`, keduanya tetap bisa diakses.
2. `src/lib/route-meta.ts` — auto-merge menghasilkan **key duplikat** `/admin/pesan`
   (`tsc` gagal, TS1117). Digabung menjadi satu entri.
3. `src/components/layout/admin-nav.ts` — konflik label/ikon + entri `Notifikasi` hilang.
   Disatukan; entri `notifications` (`/admin/notifikasi`, ikon `Bell`) ditambahkan.
4. `server/app.ts` — kedua kelompok route dipertahankan (`mountInboxRoutes`, `mountChatRoutes`,
   `mountNotificationRoutes`).
5. `package.json` — pola tes digabung, kini mencakup `server/gateways/*.test.ts`.
6. `api/index.js` — diambil dari upstream lalu **diregenerasi** lewat `npm run build`.

Verifikasi setelah merge:

```
npm run lint                      -> exit 0
npm test                          -> 304/304 lulus
npm run build                     -> exit 0 (api/index.js 398.29 kB)
GET /api/inbox            (admin) -> 200
GET /api/inbox       (pelanggan)  -> 200  {"viewer":"customer","threads":[],"totalUnread":0}
GET /api/inbox           (anonim) -> 403
GET /api/chat/conversations       -> 200  (percakapan 937d96ec… ada)
GET /api/notifications/unread-count -> 200
/chat, /pesan, /notifikasi, /admin/pesan, /admin/pesan?view=inbox, /admin/notifikasi -> 200
```

**Catatan jujur:** `totalUnread` pada `/api/inbox` bernilai 0 untuk pelanggan meski ada pesan
dari studio, karena `listInboxThreads` menghitung unread dari mekanisme pesanan, sedangkan
read-state chat memakai `chat_conversation_members.last_read_at`. Dua model read-state ini
belum disatukan — perlu keputusan pemilik produk, bukan ditambal diam-diam.

> **KOREKSI (2026-12-12, setelah diperiksa ulang):** kalimat di atas **salah**. Datanya
> menunjukkan `orderMessages` kosong (0 baris) sementara `chatMessages` berisi 3 baris. Jadi
> `/api/inbox` melaporkan 0 bukan karena model read-state berbeda, melainkan karena memang belum
> ada pesan per-pesanan. Kedua sistem memakai dataset berbeda, dan badge header sudah memakai
> unread chat (`api.chatUnread`) sehingga tidak menyesatkan.
>
> Masalah nyatanya lain: `/pesan` (pelanggan) adalah rute **yatim** — tidak ditautkan dari mana
> pun, dan menampilkan "Belum ada percakapan" padahal chat pelanggan berisi. Rute itu kini
> menampilkan percakapan chat yang sebenarnya (`/pesan` → `ChatPage`), dan `MessagesPage` yang
> menyesatkan dihapus. Kotak masuk per-pesanan tetap hidup untuk admin lewat `?view=inbox`.
>
> Pelajaran: sebelum "memperbaiki" temuan, periksa datanya dulu. Klaim yang salah di dokumen ini
> lebih berbahaya daripada tidak ada catatan.

`.gitignore` diperluas: `dist-server/`, `browser/`, `.tools/` (artefak lokal, `browser/` saja 1 GB).

---

## Putaran otonom (2026-12-12): Web Push hidup tanpa env, artefak dibersihkan

### VAPID: kunci dibuat sendiri dan disimpan di server

Sebelumnya Web Push hanya aktif bila `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY` disetel di Vercel.
Sekarang ada tiga lapis sumber (`server/lib/vapid.ts`):

1. Env `VAPID_*` bila ada — tetap menang, jadi rotasi kunci tetap mungkin.
2. Rahasia tersimpan di `app_settings.vapid_keys` (Postgres) / `secrets` (store JSON).
3. Dibuat baru **sekali** lalu disimpan.

Kunci wajib stabil: langganan browser terikat pada kunci publik saat pendaftaran, jadi kunci yang
dibuat ulang tiap proses akan membuat semua langganan lama ditolak 403. Karena itu
`getOrCreateSecret` memakai `insert ... on conflict do nothing` lalu membaca ulang — dua instance
serverless yang start bersamaan tetap sepakat pada satu nilai.

Bukti runtime (server dijalankan `NODE_ENV=production` **tanpa** env VAPID):

```
GET /api/push/config -> {"configured":true,"publicKey":"BK5Fthy0…","subjectHost":"localhost"}
panggilan kedua      -> publicKey identik (stabil)
store                -> secrets.vapid_keys tersimpan
POST /api/push/subscribe -> {"ok":true,"configured":true,"total":1}
POST /api/push/test      -> gagal di DNS untuk endpoint sintetis (bukan di konfigurasi)
```

Test: `server/lib/vapid.test.ts` (4 test). **Uji mutasi dijalankan**: mematikan persistensi
membuat 2 test gagal, dipulihkan kembali hijau.

**Belum terbukti:** pengiriman ke perangkat nyata (butuh browser yang benar-benar berlangganan dan
mengizinkan notifikasi). Yang terbukti adalah konfigurasi, penandatanganan, dan jalur kirim.

### Artefak build — DIBATALKAN setelah menyebabkan outage

Percobaan mengeluarkan `api/index.js` dari git **gagal dan sudah dipulihkan**. Bukti:

```
setelah deploy aa648f4 (tanpa api/index.js di git):
GET /api/health -> content-type: text/html   (yang disajikan index.html SPA, bukan JSON)
```

Artinya Vercel **tidak** mendaftarkan fungsi serverless dari berkas yang dihasilkan saat build;
fungsi `api/index.js` harus ada di repo agar rute `/api/(.*)` punya tujuan. Ini **membantah
koreksi F-4** di atas yang menyatakan artefak itu tidak menentukan isi produksi. Kesimpulan yang
benar: berkas harus tetap di-commit, dan `npm run build` lokal perlu dijalankan sebelum commit
agar isinya tidak tertinggal dari sumber.

Pelajaran: status 200 pada SPA tidak membuktikan API hidup — periksa `content-type`. Pada
percobaan ini 200 sempat menipu; yang membongkarnya adalah header tersebut.

Urutan CI tetap **build sebelum test** (agar tes bundel menguji hasil build terkini), tetapi
berkasnya kembali dilacak git.

### Lain-lain

- `db/schema.sql` ditandai **DEPRECATED** di kepala berkas (tidak dirujuk kode; sumber kebenaran
  ada di `ensureNeonSchema()` + `db/migrations/`).
- Tombol ikon header (pesan & notifikasi) diperluas ke 44px lewat `::before` tanpa mengubah
  ukuran visual; tombol filter "Semua/Belum dibaca" dinaikkan ke ~46px.
- `/pesan` kini menampilkan percakapan chat; `MessagesPage` dihapus (lihat koreksi di atas).

### Gerbang

```
npm run lint -> exit 0
npm test     -> 308/308 lulus
npm run build-> exit 0
```

---

## Jam tenang notifikasi (2026-12-12, setelah pemulihan API)

Fitur P3 dari backlog: penerima dapat menahan notifikasi **push** pada jam tertentu.

### Yang berubah

- `src/lib/quiet-hours.ts` — logika murni `isWithinQuietHours`, `parseClock`,
  `isValidTimezone`, `sanitizeQuietHours`. Rentang boleh melewati tengah malam
  (21.00–07.00). Zona waktu **per penerima** (`Asia/Jakarta` default), karena Vercel berjalan
  di UTC — memakai jam server akan membuat jam tenang meleset 7 jam.
- Jalur kirim (`notifyAdmins`/`notifyCustomer`) menahan push dan mengembalikan `quiet: true`.
  Notifikasi **tetap tercatat** di aplikasi; yang ditahan hanya push-nya.
- UI: blok "Jam tenang" + input `time` mulai/selesai di panel Preferensi.
- Skema: 4 kolom aditif di `notification_preferences` + `db/migrations/0003-quiet-hours.sql`
  (dengan pasangan `.down.sql`).

### Kesalahan yang sempat terjadi dan dikoreksi

1. **Uji manual menipu.** Saya menguji lewat `/api/push/test` dan menyimpulkan gerbang gagal.
   Endpoint itu memang **sengaja** melewati jam tenang (pengguna menekan tombolnya sendiri).
   Kesimpulan "bug" itu salah; yang benar adalah jalur `notifyAdmins`/`notifyCustomer` yang
   harus diuji. `server/quiet-hours-gate.test.ts` menguji jalur itu.
2. **Migrasi tidak mandiri.** Versi pertama hanya `alter table` dan gagal
   (`relation "notification_preferences" does not exist`) karena tabel itu selama ini hanya
   dibuat runtime. Migrasi ditulis ulang dengan `create table if not exists`.

### Uji mutasi (bukti tes benar-benar menjaga)

| Mutasi | Akibat |
| --- | --- |
| Pakai jam UTC, bukan zona penerima + anggap mulai==selesai sebagai sepanjang hari | 6 tes gagal |
| Cabut gerbang di `notifyAdmins` dan `notifyCustomer` | 2 tes gagal |

Keduanya kembali hijau setelah dipulihkan.

### UI diverifikasi dengan render, bukan 200

Dicek di 1280px dan 390px: blok jam tenang muncul, input waktu berfungsi, tersimpan ke server
(dibaca ulang dari `/api/notifications/preferences` dan dari berkas toko). Tidak ada overflow
horizontal (`scrollWidth === clientWidth` = 380 di 390px).

**Bug lama ditemukan saat verifikasi:** knob toggle preference meluber keluar panel — panel
berakhir di 1238px, knob mencapai 1239px. Penyebabnya `translate-x-5.5` + `left` absolut
terhadap padding-box. Diperbaiki menjadi `left-6`/`left-0.5`; sekarang gap simetris 2px di
dalam track. Berkeley di semua toggle preference, bukan hanya jam tenang.

### Gerbang

```
npm run lint -> exit 0
npm test     -> 323/323 lulus (dari 308)
npm run build-> exit 0
```

### Belum terbukti

- **Pengiriman push ke perangkat nyata** masih belum terbukti end-to-end. Yang terbukti: gerbang
  jam tenang menahan/meloloskan panggilan kirim (endpoint palsu gagal di DNS, artinya kirim
  benar-benar dicoba), dan VAPID produksi `configured:true`.
- **Belum ada pengiriman tertunda.** Push yang ditahan saat jam tenang **tidak** dikirim ulang
  setelah jam tenang selesai; push itu hilang (notifikasi in-app tetap ada). Kalau pemilik ingin
  antrean "kirim setelah jam tenang", itu pekerjaan terpisah yang butuh kolom status + cron.
- Zona waktu belum bisa dipilih dari UI (memakai default `Asia/Jakarta`). API sudah menerima
  nilai lain bila dikirim.

### Verifikasi produksi (setelah deploy e30f29c)

```
/api/health              -> JSON, commit e30f29c8, db postgres
/api/push/config         -> configured:true, publicKey BAav2P2p... (stabil)
/api/inbox    (anonim)   -> 403
/api/notifications/preferences (anonim) -> 401
/api/chat/conversations (anonim) -> 401
```

Kode jam tenang **benar-benar ada di produksi**: dimuat dari
`/assets/NotificationCenter-DR5TnCS0.js` (200, `application/javascript`, 13.399 byte) yang
memuat `Jam tenang`, `quiet_hours_enabled`, `quiet_start`, default `Asia/Jakarta`.

**Kesalahan verifikasi yang saya buat di putaran ini.** Saya mencari string "Jam tenang" di
`dist/assets/index-*.js` dan di `index-DlCBA6wa.js` produksi, tidak menemukannya, dan sempat
menyimpulkan kode tidak ter-deploy. Dua sebabnya: (a) `NotificationCenter` adalah chunk
*terpisah* yang di-lazy-load, bukan bagian bundel utama; (b) nama berkas yang saya tebak dari
tab lama sudah tidak ada di build baru — server membalas `index.html` (200, `text/html`) untuk
aset yang tidak ada, sehingga halaman tampak kosong. Nama chunk harus dibaca dari bundel utama
produksi, bukan ditebak.

**Belum terverifikasi di produksi:** render blok "Jam tenang" di halaman admin produksi. Saya
tidak punya kredensial admin produksi dan tidak akan mencoba menebaknya. Yang terbukti di
produksi: berkas kode terkirim utuh + API produksi sehat.

---

## P1 — menyatukan read-state (2026-12-13)

### Bug dibuktikan dengan data nyata, bukan dugaan

Dibuat pesanan `INT-131226001`, studio mengirim pesan, lalu diukur:

```
sebelum:  inbox(customer).totalUnread = 1   |  chat(customer).total = 0   <- badge bohong
sesudah:  inbox(customer).totalUnread = 1   |  chat(customer).total = 1   (chat=0 order=1)
setelah ditandai dibaca: inbox=0, chat=0
```

Dampaknya nyata: badge lonceng di header (`InboxButtons`) memakai `/api/chat/unread`,
jadi pelanggan **tidak pernah diberi tahu** ada balasan studio. PortalPage memakai fungsi
yang sama.

### Perbaikan

`storeRepo.getUnreadTotals(role, ref)` = jumlah pesan chat belum dibaca + pesan pesanan belum
dibaca (dua query paralel). `/api/chat/unread` memakainya; respons ditambah `chat` dan
`order`, `total` tetap ada demi klien lama. Kedua sumber memang sama-sama tampil di kotak
masuk, jadi menjumlahkan bukan menghitung ganda.

### Verifikasi

- Uji mutasi: mengembalikan `/api/chat/unread` ke perilaku lama → 1 tes gagal; dipulihkan →
  hijau. Tes: `server/routes/unread-agreement.test.ts` (3 kasus: pesan pesanan masuk badge,
  isolasi lintas pelanggan, admin jalur sama).
- Render nyata di `/portal`: badge header menampilkan **1** dengan aria-label
  `"Buka pesan, 1 belum dibaca"` dan tombol "Pesan studio" juga **1**.
- Kinerja: `/api/chat/unread` ~31 ms hangat, setara `/api/inbox`.
- Gerbang: lint 0, **326/326** tes lulus (dari 323), build 0.

### Catatan proses

Tes pertama saya memakai `spawn` proses server sehingga gagal "server tidak siap"; repo ini
memakai pola `createApiApp()` + `node:http` (lihat `inbox.session.test.ts`). Login admin
memakai `password` (`ADMIN_PASSWORD` env atau hash DB), bukan `ADMIN_SECRET`; respons
`POST /api/orders` berbentuk `{ order: { code } }`, bukan `{ code }`. Ketiganya saya
perbaiki setelah membaca respons aslinya.

### Belum terbukti

- Angka badge tidak diuji dengan percakapan **chat** yang belum dibaca (belum ada data chat di
  lingkungan uji). Yang diuji: pesan pesanan, yang persis kasus bug-nya.
- Belum ada penanda "dibaca" di level chat untuk pesan pesanan dari sisi UI; hitungan konsisten,
  tetapi pesan baru berhenti dihitung setelah pesanan dibuka lewat `PATCH .../messages/read`.

## P2 — target sentuh 44px (2026-12-13)

### Angka lama di AGENTS.md salah, dan perbaikan "selesai" ternyata belum

Backlog §5 P2 menulis: ikon header 36×36, filter bersegmen ~26px, toggle ringkas 40×24.
Pengukuran nyata pada viewport 390px (lebar DOM + `elementFromPoint`) memberi angka berbeda:

```
header "Buka pesan"/"Buka notifikasi": 36x36  (bukan 36x36 di semua lebar: 40x40 pada 1280)
tombol menu mobile:                    40x40
logo header:                           93x20
tautan footer (.footer-link):          69-145 x 16
.chip (tema/teks besar):              115x34
toggle push (compact):                 40x24
--- 18 dari 34 elemen interaktif < 44px
```

`InboxButtons` **sudah** memakai `before:-inset-1` sebelum putaran ini, jadi klaim "belum
diperbaiki" di backlog sudah basi. Yang benar-benar belum: footer, `.chip`, dan toggle push.

### Perbaikan: perluas area tangkap, jangan visual

`:before` transparan yang dipusatkan (`top:50%; translateY(-50%)`) menambah tinggi area sentuh
tanpa memindahkan satu piksel pun elemen visual — tata letak yang sudah disetujui tidak berubah.
`@media (pointer: coarse)` menambah `min-height:44px` untuk `.footer-link`/`.chip` hanya di
perangkat sentuh, karena di sana ruang ekstra itu tidak merusak estetika desktop.

### Dua kesalahan pengukuran yang harus dicatat

1. `preview_resize` **tidak langsung berlaku**; panggilan pertama masih melaporkan
   `viewport: 1280x800` walau `setting: 390x844`. Pengukuran awal saya jadi tidak sah.
2. `elementFromPoint` mengembalikan `null` untuk koordinat di luar viewport. Tautan footer ada di
   `top: 1455px` pada viewport 844px, sehingga probe melaporkan 16px padahal CSS sudah 44px.
   Perbaikan: `scrollIntoView({block:'center'})` per elemen sebelum mengukur.

Tanpa menemukan dua hal ini, saya akan salah menyimpulkan bahwa CSS footer gagal.

### Verifikasi

```
320px:  34 elemen diukur, 0 < 44px, overflow 0
390px:  34 elemen diukur, 0 < 44px, overflow 0
768px:  32 elemen diukur, 0 < 44px, overflow 0
1280px: 36 elemen diukur, 0 < 44px, overflow 0
/lacak 390px: 30 elemen diukur, 0 < 44px (halaman dengan toggle push)
```

Gerbang: lint 0, 326/326 lulus, build 0.

### Belum terbukti

- Belum diuji di perangkat sentuh sungguhan; `pointer: coarse` hanya disimulasikan lewat lebar
  viewport, jadi `min-height:44px` versi sentuh belum pernah aktif.
- Halaman yang butuh login admin belum diukur (tombol aksi tabel pesanan).

## Antrean kirim ulang setelah jam tenang (2026-12-13, `84c8487`)

### Bug: notifikasi yang jatuh di jam tenang hilang selamanya

Jam tenang (`0003`) menahan push dengan benar, tetapi setelah jam tenang berakhir **tidak ada
apa pun yang mengirimnya**. Penerima yang memesan pukul 22.00 tidak pernah tahu pesanannya masuk.
Ini bukan bug tampilan: datanya memang tidak pernah dikirim.

### Perbaikan

```
notify*()  →  jam tenang?  →  quiet_push_queue (next_attempt_at = jam selesai)
                                    ↓
/api/cron/reminders  →  drainQuietQueue()  →  kirim, tunda, atau buang
```

> ⚠️ Baris kedua **belum terbukti berjalan di produksi** — lihat bagian
> "TEMUAN: drain kemungkinan belum pernah berjalan di produksi" di bawah. Kode dan tesnya
> benar; yang belum pasti adalah apakah penjadwal Vercel berhasil melewati autentikasi cron.

- `src/lib/quiet-hours-window.ts` — menghitung kapan jam tenang berakhir **di zona penerima**.
  Zona ber-DST dikoreksi dua putaran karena offset pada waktu target bisa berbeda dari `now`.
- `server/gateways/quiet-queue.ts` — `drainQuietQueue()`: kirim yang jatuh tempo; **tunda** bila
  penerima kembali masuk jam tenang (memakai `deferQuietPush`, bukan `enqueueQuietPush`, agar
  hitungan tidak ikut naik); **buang** bila push dimatikan atau tidak ada perangkat; berhenti
  setelah 3 percobaan gagal agar endpoint mati tidak membuat antrean tumbuh selamanya.
- Kunci `(recipient_type, recipient_ref, tag)`: 20 perubahan status jadi **satu** notifikasi
  dengan `suppressed_count`, bukan 20 notifikasi berturut-turut.

### Dua bug yang ditemukan saat menulis tes (bukan saat menulis kode)

1. Jalur lokal `enqueueQuietPush` **tidak** mengakumulasi `suppressed_count` — tes menangkap
   `1 !== 3`. Jalur SQL benar, jalur JSON salah; hanya terlihat karena tes memakai store lokal.
2. `setPrefs` di tes menaruh `...current` **sesudah** `...patch`, sehingga perubahan preferensi
   diam-diam terabaikan dan tes menguji keadaan yang salah. TypeScript menangkapnya lewat
   `TS2783`; saya perbaiki urutannya.

### Temuan penting: migrasi tidak dijalankan saat deploy

`api/index.js` memuat kueri `quiet_push_queue`, tetapi **tidak ada** langkah migrasi saat
startup, dan `ensureNeonSchema()` tidak membuat tabelnya. Artinya fitur ini akan gagal senyap di
produksi. DDL ditambahkan ke `ensureNeonSchema()` (yang memang sumber skema produksi), dan
`server/quiet-queue-schema-parity.test.ts` mengunci kedua sisi agar identik.

### Verifikasi

```
lint 0 · 344/344 tes lulus (dari 326) · build 0
```

Uji mutasi (semua terbukti menggigit):

| Mutasi | Akibat |
|---|---|
| Zona waktu di `quiet-hours-window` diganti `UTC` | 5 tes gagal |
| Antrean dicabut dari `notifyAdmins`/`notifyCustomer` | 5 tes gagal |
| `deferQuietPush` dihapus | 1 tes gagal |
| Unique index dihapus dari migrasi 0004 | 1 tes gagal (PGlite) |
| Kolom `attempts` dihapus dari DDL runtime | 1 tes gagal (kesetaraan skema) |

Migrasi 0004 dijalankan di **Postgres asli** (PGlite): upsert menggabungkan, `suppressed_count`
terakumulasi, `attempts` bertambah, hapus berhasil, dan `check` menolak `recipient_type` asing.

Produksi `84c84874`: `/api/health` JSON `db:postgres`, `/api/push/config` `configured:true`,
`/api/chat/unread` 401, `/api/inbox` 403, `/api/cron/reminders` 401 tanpa secret.

### Belum terbukti

- **Tabel `quiet_push_queue` di database produksi belum diperiksa langsung.** Tidak ada
  `DATABASE_URL` lokal dan tidak ada endpoint baca untuk tabel ini, jadi saya tidak bisa
  memastikan `ensureNeonSchema()` berhasil membuatnya. `ensureNeonSchema()` menelan galat per
  statement, sehingga kegagalan pun tidak akan muncul di `/api/health`. Cara memeriksa:
  `select column_name from information_schema.columns where table_name='quiet_push_queue';`
  di konsol Neon.
- Pengiriman ulang ke **perangkat sungguhan** belum diuji; semua tes memakai endpoint palsu
  (`example.invalid`) yang memang gagal.
- `drainQuietQueue()` hanya berjalan lewat `/api/cron/reminders` (harian). Bila penerima memakai
  jam tenang pendek, kirim ulang bisa terlambat sampai ~24 jam. Diperlukan cron lebih sering
  (mis. tiap jam) — belum diubah karena `vercel.json` mengatur jadwalnya.

### TEMUAN: drain kemungkinan belum pernah berjalan di produksi

Ditemukan pada putaran berikutnya, **setelah** `84c8487` di-merge. Ini mengoreksi kesan bahwa
fitur antrean sudah bekerja ujung-ke-ujung.

`/api/cron/reminders` hanya menerima `Authorization: Bearer <CRON_SECRET>`
(`server/routes/wa.ts`). Vercel menjadwalkan cron **tanpa** header tersebut. Bukti:

```
curl https://in-torma.vercel.app/api/cron/reminders
  → 401 {"ok":false,"error":"Unauthorized cron trigger."}
```

Jadi kecuali `CRON_SECRET` sudah diisi di environment Vercel **dan** penjadwal mengirim header
itu, setiap pemanggilan terjadwal berakhir 401 — `drainQuietQueue()` tidak pernah tercapai dan
notifikasi tertahan tetap tidak terkirim. Saya tidak bisa memastikan isi environment Vercel dari
sini, jadi ini ditulis sebagai **belum terbukti**, bukan sebagai bug yang sudah diperbaiki.

#### Rancangan yang saya coba dan BATALKAN

Saya sempat menulis `server/lib/cron-auth.ts` yang menerima header `x-vercel-cron: 1` sebagai
bukti sah. Rancangan itu **dibatalkan karena tidak aman**: header HTTP dari klien tidak bisa
dipercaya. Saya membuktikannya sendiri di produksi:

```
curl -H "X-Vercel-Id: fake::fake::spoof" https://in-torma.vercel.app/api/health
  → respons memuat  X-Vercel-Id: fake::fake:sin1::iad1::…   (nilai palsu BERTAHAN)
```

Artinya `x-vercel-id`, `x-vercel-cron`, dan `user-agent` semuanya dapat dipalsukan. Menerimanya
sebagai bukti akan membuka endpoint cron (yang menyentuh data pesanan) untuk siapa pun.

#### Yang harus dilakukan (butuh pemilik)

1. Isi `CRON_SECRET` di environment Vercel (Production), lalu
2. pastikan penjadwal mengirim `Authorization: Bearer $CRON_SECRET`, **atau**
3. putuskan skema lain yang disetujui pemilik (mis. endpoint cron terpisah dengan rahasia di URL).

Tanpa salah satu di atas, antrean jam tenang tidak akan pernah terkuras di produksi. Kode belum
diubah ke arah mana pun karena tiap pilihan mengubah permukaan keamanan endpoint yang memicu
pengiriman WhatsApp — keputusan itu milik pemilik, bukan agen.

## Keamanan upload Google Drive (Phase 7, prasyarat lampiran chat)

Saat mendesain lampiran chat, ditemukan **dua lubang lama** di `/api/drive/*` yang akan diwarisi
fitur apa pun di atasnya. Keduanya diperbaiki lebih dulu, sebelum menulis fitur lampiran.

### Lubang 1 — sesi upload anonim

`GET /api/upload/session` tidak memeriksa identitas sama sekali. Siapa pun bisa mendapat token,
lalu memakai `/api/drive/init-upload` untuk membuat sesi upload resumable **di folder Drive milik
studio** (service account). Orang luar bisa menitipkan file apa pun; kuota studio yang menanggung.

Bukti sebelum perbaikan: pemanggil anonim mendapat `503` (artinya lolos auth — hanya Drive yang
belum dikonfigurasi di lingkungan tes, bukan ditolak).

Sekarang: sesi hanya untuk admin, atau pelanggan yang nomornya **benar-benar punya pesanan**.
Identitas lewat `resolveCustomerCaller` (sesi bertanda tangan dipakai bila ada; header lama masih
diterima selama migrasi), dan kepemilikan diverifikasi ke data pesanan di server.

### Lubang 2 — file bisa dibaca dari kodenya saja

`GET /api/upload/:code` menyajikan file tanpa pemeriksaan apa pun. Kode dibuat dari `u` + 6
karakter sesi + timestamp base36 — mudah ditebak dan pernah dibagikan di URL. Artinya bukti
transfer pelanggan bisa dibaca siapa pun yang mendapat/menebak kodenya.

Sekarang file hanya disajikan bila salah satu benar:

1. Tautan bertanda tangan `?t=<hmac>` — dibuat server saat finalize, diberikan ke pemilik;
2. admin (bearer sah);
3. pelanggan pemilik pesanan yang kolom tautan berkasnya memuat kode upload ini.

`Cache-Control: private, no-store` ditambahkan agar berkas pribadi tidak tersimpan di proxy.

### Konsekuensi yang harus diketahui pemilik

**Pelanggan baru tidak bisa mengunggah berkas pada pesanan pertamanya.** Server menolak karena
nomor itu belum punya pesanan. Ini konsekuensi langsung dari menutup lubang 1, dan saya pilih
sadar: alternatifnya (mengizinkan nomor apa pun) berarti membuka lagi penitipan file ke Drive
studio. Pesan penolakan sekarang memberi jalan keluar ("Pesan dulu tanpa berkas, lalu unggah dari
halaman pesanan Anda"), dan klien menahan tombol unggah sampai nomor WA diisi.

Ini **perubahan perilaku yang terlihat pengguna** dan perlu keputusan pemilik: bila pelanggan
harus bisa unggah sebelum memesan, perlu desain berbeda (mis. verifikasi OTP nomor WA lebih dulu).

### Verifikasi

```
lint 0 · 355/355 lulus (dari 348) · build 0
```

Uji mutasi: mengembalikan sesi upload anonim → 2 tes gagal; menganggap kode upload sebagai
rahasia (perilaku lama) → 3 tes gagal.

### Belum terbukti

- Pengunggahan nyata ke Google Drive tidak diuji (Drive tidak dikonfigurasi di lingkungan tes);
  yang diuji adalah keputusan akses di depan jalur Drive.
- Penagihan kuota/monitoring penyalahgunaan Drive belum ada.

### Koreksi putaran berikutnya (`35032d7`): pelanggan baru boleh unggah lagi

Keputusan "hanya pemesan terdaftar" di atas **membuat regresi nyata**: pelanggan baru tidak bisa
mengunggah berkas cetak, padahal berkas dipilih SEBELUM pesanan dikirim. Regresi ini ditutup
tanpa membuka kembali lubang lama, dengan tiga lapis:

1. **Sesi upload**: nomor WA valid (lama maupun baru) boleh; anonim tetap 403.
2. **Klaim sekali pakai**: berkas pelanggan ditandai `claimable_until` (1 jam) dan dipakai untuk
   SATU pesanan baru. Klaim atomik di Postgres:
   ```sql
   update uploads set claimed_by_order = $2
    where code = $1 and claimed_by_order is null
      and claimable_until is not null and claimable_until >= $3
   returning code
   ```
3. **Bisa diklaim ≠ bisa dibaca**: `GET /api/upload/:code` tetap menolak tanpa tautan bertanda
   tangan, admin, atau pesanan pemiliknya. Dikunci oleh tes `upload-claim.test.ts`.

Token sesi kini ikut menandatangani identitas pemohon (`admin`/`customer`), jadi token yang bocor
tidak bisa dipakai dengan peran lain.

#### Dua bug yang ditemukan tes baru (bukan bagian dari desain klaim)

**Bug A — unggahan Drive tidak pernah bisa dipakai memesan.** Validasi `fileLink` hanya menerima
URL `http(s)` absolut, sedangkan `/api/drive/finalize-upload` menghasilkan tautan **relatif**
`/api/upload/<kode>?t=...`. Akibatnya setiap berkas hasil unggah ditolak `400`. Dibuktikan di
server lokal: sebelum perbaikan `400`, sesudah `201`. Tautan berbahaya (`javascript:`, `file:`,
path traversal, `/api/admin/...`) tetap ditolak dan dikunci tes.

**Bug B — `uploads` di riwayat migrasi berbeda bentuk dari kenyataan.** Migrasi `0001` membuat
`uploads (id, order_code, file_id, file_name, created_at)`, sedangkan kode memakai
`(code, mime, size, storage, drive_file_id, drive_web_link, ...)`. Di produksi ini tidak terlihat
karena `ensureNeonSchema()` yang membuat tabelnya — tetapi artinya **membangun database dari
migrasi menghasilkan aplikasi yang rusak**. Migrasi `0005` menambahkan kolom yang hilang secara
aditif, mengisi `code` untuk baris lama (`legacy-<id>`) tanpa menghapus data, dan membuat indeks
unik dengan blok `exception` agar data lama yang berkonflik tidak menghentikan migrasi.

#### Verifikasi

```
lint 0 · 366/366 lulus (dari 355) · build 0
```

Uji mutasi (semua menggigit): klaim tanpa cek kedaluwarsa (jalur lokal) → 2 gagal · klaim berulang
→ 2 gagal · SQL tanpa cek kedaluwarsa → 1 gagal · SQL tanpa cek sekali-pakai → 1 gagal · tolak
tautan relatif → 2 gagal.

End-to-end di server lokal: pelanggan baru minta sesi upload → `503` (lolos auth, Drive mati) ·
pesanan dengan `fileLink` relatif → `201` (dulu `400`) · anonim baca berkas → `403`.

#### Jebakan proses yang saya alami (jangan diulang)

Uji mutasi pertama **tidak pernah benar-benar diterapkan**: `node -e` dengan string bersarang
gagal sintaks, skrip berjalan sebagai ESM (`require is not defined`), dan `Out-File` lama menulis
CRLF/BOM. Hasilnya "22/22 lulus" padahal tidak ada yang diubah. Mutasi HARUS memakai berkas
skrip `.cjs` dan **memverifikasi bahwa penyisipan berhasil** sebelum menyimpulkan apa pun.

#### Belum terbukti (koreksi ini)

- ~~Batas kuota unggahan per nomor belum ada~~ — **ditambahkan di `1ca6fe7`.**
- Pengunggahan nyata ke Google Drive masih belum diuji.

### Kuota unggahan per nomor (`1ca6fe7`)

Tanpa batas, nomor WA mana pun (termasuk pelanggan baru tanpa pesanan) bisa memakai folder Drive
studio sebagai penyimpanan gratis. Sekarang dibatasi **jendela bergulir 1 jam**:

| Batas | Nilai |
|---|---|
| Berkas per nomor per jam | 10 |
| Total byte per nomor per jam | 300 MB |
| Admin | tidak dibatasi |

Melewati batas → `429` beserta ringkasan pemakaian. Nomor pemilik ikut ditandatangani di dalam
token sesi upload, sehingga kuota **tidak bisa dilewati** dengan memakai token nomor lain; token
berbentuk lama (5 bagian, tanpa nomor) ditolak.

Angka 10 berkas / 300 MB adalah **pilihan saya**, bukan hasil pengamatan perilaku pelanggan nyata.
Bila pelanggan sering mengganti berkas karena salah pilih, batas ini bisa terasa sempit.

#### Bug yang ditimbulkan oleh tes kuota

Jalur penyimpanan JSON tidak mengisi `created_at` pada record unggahan. Karena kuota menyaring
berdasarkan waktu, **semua** unggahan lokal dianggap di luar jendela dan `count` selalu `0` —
kuota tidak akan pernah berlaku di lingkungan lokal. Hanya terlihat karena tes membandingkan dua
nomor. Diperbaiki di `recordUpload`.

#### Bukti

```
lint 0 · 369/369 lulus (dari 366) · build 0
```

Uji mutasi: kuota abaikan jendela waktu → 1 gagal · kuota tidak membedakan nomor → 2 gagal ·
`created_at` lokal tidak diisi → berkas tes runtuh (terdeteksi) · validasi nomor pemilik dihapus →
berkas tes runtuh (terdeteksi).





---

## Alat cetak: stiker nama undangan (2026-12-16)

Permintaan pemilik: *"perbaiki UI UX dan card BCA … buat agar canvas nya solid bukan
outline dengan ukuran 3x6cm + jarak nya 0.1cm pada ukuran 33x54cm … bikin agar
bisa di pakai untuk umum … juga perbaiki untuk hasil download nya karena saya
buka d corel jadi nya cume text dan minta jenis font pada corel"*.

### Akar masalah Corel (BUKAN bug Corel)

PDF buatan jsPDF memakai **standard 14 fonts** (Helvetica, Times, Courier,
Symbol, ZapfDingbats). PDF hanya menulis **NAMA** font itu, berkasnya tidak
disertakan, karena dulu dianggap setiap pembaca PDF pasti memilikinya.
CorelDRAW tidak punya Helvetica (itu font Adobe/Linotype), jadi saat membuka PDF
ia menampilkan dialog **"Substitute font"** — persis keluhan pemilik. Teks juga
tetap teks hidup, bukan bentuk.

**Perbaikan:** font **Geist** (SIL OFL 1.1, boleh disematkan & dimodifikasi)
diunduh dari repo resmi `vercel/geist-font` (path `fonts/Geist/ttf/`, 4 bobot,
±125 KB masing-masing, magic bytes diverifikasi `00 01 00 00`) ke
`public/fonts/`, lalu ditanam ke PDF lewat `pdf-lib` + `@pdf-lib/fontkit`.
PDF jadi mandiri: tidak ada permintaan font ke sistem.

### Koreksi penting yang saya lakukan terhadap pekerjaan saya sendiri

| Hal | Yang saya kerjakan dulu | Yang benar (terbukti) |
|---|---|---|
| Ukuran stiker | 30 mm lebar x 60 mm tinggi (potret), karena menafsirkan "3x6cm" sebagai lebar x tinggi | **60 x 30 mm (landscape)**. Spec menulis eksplisit "60 mm x 30 mm, Landscape" dan "lebar efektif teks **52 mm**" (= 60 − 2x4). Dengan lebar 30 mm, area teks hanya 22 mm |
| Nama muat 1 baris | 80 dari 452 | **435 dari 452** setelah lebar teks 52 mm |
| Nama perlu 2 baris | 372 dari 452 | **17 dari 452** |
| Font di bawah 9,5 pt | 166 nama | **0 nama** (batas bawah spec 9,5 pt terpenuhi) |
| Kolom x baris | 10 x 8 = 80 | **5 x 17 = 85**. Spec menulis "5 x 16 = 80" tetapi mengabaikan jarak 0,1 mm; 17x30 + 16x1 = 526 mm <= 540 mm |
| Jumlah lembar | 452/80 -> 6 | 452/85 -> **6** (kebetulan sama) |

Kesimpulan luas: arah salah selama satu putaran hanya bisa dibuktikan dengan
menghitung ulang dari sumber primer (spec), bukan dari ingatan.

### Bug yang tertangkap tes saya sendiri, bukan oleh mata

1. **PDF 1,1 KB tanpa satu pun glif.** `buatPdfStiker` meng-embed font ke
   `PDFDocument` **lain** dari yang dipakai menggambar. pdf-lib tidak melempar
   galat; PDF-nya keluar kosong. Tertangkap karena tes memeriksa **bytes** PDF,
   bukan sekadar "tidak ada error".
2. **Pencarian `/FontFile2` memberi 0 kemunculan** padahal font tertanam:
   pdf-lib mengemas kamus font ke `/Type /ObjStm` (stream Flate). Harus
   didekompres dulu. Saya hampir menyimpulkan "font belum tertanam" dari
   pengukuran yang salah.
3. **`drawSvgPath` menerima `x,y` sebagai titik `M`**, jadi perintah `M` tidak
   boleh membawa offset. Saya menambahkan `x0` di keduanya sehingga bentuk
   tergambar 285 mm ke kanan.
4. **`color` pdf-lib harus `rgb()`**, bukan objek `{r,g,b}` biasa.
5. Bentuk dimulai dari sudut kanan-atas sehingga titik `awal` salah; heksagon
   tidak menutup jalurnya.

### Uji mutasi yang menggigit (M1–M3)

| Mutasi | Perubahan | Tes yang gagal |
|---|---|---|
| M1 | `embedFont(fontBytes)` -> `StandardFonts.Helvetica` (meniru jsPDF) | "WAJIB ada /FontFile2" |
| M2 | embed font ke dokumen LAIN (bug asli #1) | "WAJIB ada /FontFile2" |
| M3 | `mmKePt(tinggi - y)` -> `mmKePt(y)` (sumbu Y tidak dibalik) | "awal.y harus 200 + 60 mm" |

### Yang benar-benar dijalankan & hasilnya

```
npm run lint   -> exit 0 (tsc --noEmit)
npm test       -> 509 tes, 509 lulus, 0 gagal
npm run build  -> exit 0 (api/index.js 453,93 kB)
restore-mutations --check -> tidak ada sisa mutasi
```

Bukti PDF nyata dengan **452 nama asli** (`stiker-452-nama.pdf`, 40,5 KB,
6 halaman, 330 x 540 mm per halaman):

- `/FontFile2` tertanam, `BaseFont = /Geist-SemiBold-7448`, `/Subtype /Type0`
  + `/CIDFontType2` + `/Encoding /Identity-H`.
- **Tidak ada** `Helvetica`, **tidak ada** `/Subtype /Type1`, **tidak ada**
  `/WinAnsiEncoding` — yaitu tidak ada jejak standard-14.
- Dibaca ulang dengan pdf.js: **469 item teks** pada 6 halaman, 457 unik —
  nama benar-benar tergambar sebagai teks vektor, bukan gambar.
- Seluruh 452 nama diperiksa kata per kata: **0 kata hilang**.

### Yang BELUM terbukti (jujur)

- **PDF belum dibuka di CorelDRAW sungguhan.** Yang terbukti: font tertanam,
  tidak ada referensi standard-14, dan teks terbaca pdf.js. Dialog "Substitute
  font" seharusnya tidak muncul lagi, tetapi ini **belum diuji di mesin
  pemilik**. Perlu pemilik membuka `stiker-452-nama.pdf` di Corel dan
  melaporkan hasilnya.
- Bila Corel tetap menanyakan font untuk pengeditan, jalur cadangan adalah
  ekspor **SVG outline** (huruf jadi `<path>`, tanpa teks hidup). Modul
  `ekspor-svg` belum ditulis.
- UI React untuk alat ini belum ada; saat ini modul murni + tes. Tidak ada
  rute baru, jadi tidak ada URL publik yang berubah.
- Data 452 nama **tidak** di-commit (privasi pelanggan);
  `nama-data.test.ts` memakai data sintetis dan menjelaskan alasannya.

### Berkas baru

- `src/lib/sticker/geometry.ts` + `.test.ts` (9 tes) — mm kanonik, 60x30 landscape,
  lembar 330x540, jarak 1 mm, margin otomatis center.
- `src/lib/sticker/nama.ts` + `.test.ts` + `nama-data.test.ts` — urai gelar
  depan/belakang, pasangan, smart line breaking.
- `src/lib/sticker/ekspor-pdf.ts` + `.test.ts` (10 tes) — PDF vektor dengan font
  tertanam, 5 bentuk potongan (persegi/lengkung/kapsul/lingkaran/heksagon).
- `public/fonts/Geist-{Regular,Medium,SemiBold,Bold}.ttf` + `OFL.txt`.
- `src/types-opentype.d.ts` — deklarasi tipe untuk `opentype.js`.

### Alat Stiker: UI produksi (`/admin/stiker`)

Halaman baru `AdminStickerToolPage`, menu "Alat Stiker" di grup Produksi, metadata
rute sendiri (`noindex`). Semua pemrosesan di browser; **tidak ada nama yang
dikirim ke server**.

Fitur: unggah XLSX/CSV (deteksi kolom otomatis + pembuangan header, baris
kosong, duplikat, nomor HP), tempel manual, preset ukuran (undangan 6x3,
label produk 4x2, kartu 9x5,4, amplop, tag 5x5), lembar A4/A3/A3+/33x54/kustom,
5 bentuk potongan (persegi, lengkung, kapsul, lingkaran, heksagon), pratinjau
SVG satu lembar, ekspor PDF vektor berfont tertanam.

### Dibuktikan dengan menjalankan, bukan dengan membaca kode

| Bukti | Hasil |
|---|---|
| Halaman render di browser | judul "Alat Stiker", pratinjau tampil, console bersih |
| Unggah XLSX asli 452 nama | 452 nama terbaca dari kolom "Nama", **0 dilewati**, header tidak tercetak |
| Angka di UI | 5 kolom x 17 baris = 85/lembar; 6 lembar; teks efektif 52,0 mm; 227x113 px |
| Muat 1 baris | 441 dari 449 (dengan dedup) |
| Ekspor dari UI | `stiker-449-nama-6-lembar.pdf`, 39.810 B, terunduh |
| PDF hasil UI diperiksa | `/FontFile2` tertanam, `BaseFont /Geist-SemiBold-3494`, **tanpa Helvetica/Type1/WinAnsiEncoding**, pdf.js membaca 457 teks di 6 halaman |
| Responsif 320/360/390/768/1024/1280/1920 | **0 elemen keluar layar**, tidak ada gulir horizontal di semua lebar |
| Target sentuh 44px | 29 -> 2; sisa 2 adalah `<input type="file">` ber-`hidden` (bukan target, dibuka lewat tombol) |

### Cacat nyata yang ditemukan & diperbaiki putaran ini

1. **Seluruh navigasi sidebar admin melanggar 44px.** Diukur di browser:
   29 tautan 36px dengan `position: static` dan `::before` `content: none` —
   tidak ada perluasan sama sekali. Tes 44px yang ada tidak menangkapnya
   karena hanya memeriksa header/footer publik. Diperbaiki dengan pola
   `::before` ber-absolute (tata letak tidak bergeser) + tes baru
   `touch-target-44.test.ts` yang dikunci mutasi M4.
2. **`pilihKolom` tidak pernah melihat header.** Saya membuang baris header
   lebih dulu lalu memanggil `pilihKolom` dengan sisa barisnya, sehingga
   `adaHeader` selalu `false` dan judul kolom ("Nama") ikut tercetak sebagai
   nama tamu — tepat cacat yang ingin dicegah. Tertangkap 6 tes sekaligus.
3. **SheetJS `read(data, {type:'array'})` diam-diam mengembalikan 0 baris**
   bila diberi `Uint8Array`. Tidak ada galat, hanya buku kerja kosong.
   Diperbaiki dengan `{ type: 'buffer' }` + uji berkas nyata.
4. Tombol "Cari perintah admin" (32px), logo konsol (20px), dan tombol
   Tema/Lihat Toko/Keluar (36px) juga diperluas.

### Kesimpulan yang menipu dan koreksinya

UI menampilkan "449 nama" padahal berkas berisi 452. Itu **bukan bug**:
berkas asli memang memuat 3 nama kembar persis (`Ibu. Santi & Suami`,
`Bp. Aku & Istri`, `Bp. Joni & Istri`) dan opsi "Buang nama duplikat" aktif.
Karena nama kembar bisa jadi memang dua tamu berbeda, UI kini menampilkan
**baris mana** yang dibuang beserta isinya, bukan hanya jumlahnya.

Juga ditemukan di data asli: satu baris terbaca `"Bp. Hermanto siter"` —
itu data yang terpotong di berkas sumber ("& isteri" kehilangan "& i"), bukan
salah urai parser. Parser sengaja tidak "menambal" data pelanggan.

### Belum terbukti (jujur)

- **PDF belum dibuka di CorelDRAW pemilik.** Yang terbukti: font tertanam,
  tidak ada jejak standard-14, teks terbaca pdf.js. Perlu pemilik mengunduh
  dan membukanya untuk memastikan dialog "Substitute font" hilang.
- Ekspor **SVG outline** (huruf jadi `<path>`, tanpa teks hidup) belum
  ditulis. Ini jalur cadangan bila Corel masih menanyakan font.
- Pratinjau baru menampilkan halaman pertama; navigasi halaman & zoom belum ada.
- Alat lain dari rencana pemilik (enhance image, remove background, auto
  mockup, QR/barcode, teks otomatis untuk sertifikat) belum dibuat.
### Ekspor SVG outline + insiden data pelanggan (2026-12-16)

#### Ekspor SVG: huruf menjadi bentuk, bukan teks

Karena PDF berfont tertanam belum tentu menghilangkan dialog "Substitute font"
di semua versi CorelDRAW, ditambahkan ekspor kedua: SVG dengan setiap huruf
diubah menjadi `<path>` lewat `opentype.js`. Berkasnya **tidak memuat satu pun
`<text>` atau `font-family`**, jadi tidak ada font untuk ditanyakan.

Terverifikasi pada berkas ZIP yang benar-benar diunduh dari UI (452 nama,
6 lembar): `<text>` = 0, `font-family` = 0, `scale(1 -1)` = 0, `<path>` = 85,
`width="330mm" height="540mm"` OK. Dirender ke PNG: stiker terisi solid, teks
terbaca normal, nama lengkap dengan pasangan.

Berkas bervolume besar (472 KB per lembar untuk 85 stiker) karena setiap huruf
menjadi kurva. Itu konsekuensi wajar dan disebuttkan di UI.

#### Cacat yang tertangkap HANYA lewat render, bukan lewat tes

Huruf SVG saya **tercermin vertikal** (terbalik). Penyebabnya: `getPath`
opentype.js menghasilkan glyph dengan Y ke atas, dan saya "membalik bidang"
dengan `scale(1 -1)` â€” dua kali percobaan, dua-duanya salah:

| Percobaan | Transformasi | Akibat |
|---|---|---|
| 1 | `<g transform="translate(0 tinggi) scale(1 -1)">` | Seluruh lembar tercermin, urutan baris terbalik |
| 2 | `<path transform="translate(0 2*dasar) scale(1 -1)">` | Masih tercermin; membalik di level path sama saja |
| 3 (benar) | tanpa transformasi sama sekali | Baseline SVG = `pusatBaris + (asc+desc)/2*uk` |

**Pelajaran:** tes koordinat saya LULUS karena bounding box huruf tetap di dalam
stiker. Yang tidak diperiksa adalah ARAH huruf. Tes baru
"huruf TIDAK dicerminkan" + "baseline di bawah pusat baris" menutup celah itu;
mutasi M7 (mengembalikan cermin) menggigit 4 tes.

#### Insiden: data pelanggan nyaris masuk repo

Saya menyalin berkas XLSX undangan asli menjadi `temp-nama.xlsx` di dalam repo
untuk menguji fitur impor, lalu `git add -A` pada commit WIP ikut meng-stage
berkas itu â€” beserta 452 nama tamu sungguhan, dan 3 PNG bukti render.

Tindakan: commit WIP **belum di-push**, jadi diselesaikan dengan
`git reset --soft origin/main` (tanpa menulis ulang riwayat remote), berkas
dihapus dengan `git rm --cached`, dan `origin/main` diperiksa dengan
`git ls-tree` untuk memastikan data itu **tidak pernah sampai ke remote**.

Pencegahan permanen: `src/lib/no-customer-data.test.ts` (4 tes) yang menolak
commit berkas `temp-*.xlsx`, `data-undangan*`, `bukti-*.png`, `.data/`, dst.,
dan menolak berkas tes yang memuat lebih dari 40 literal nama bergelar.
Mutasi M8 (meng-stage ulang `temp-nama.xlsx`) menggigit tes ini.

#### Mutasi yang membuktikan tes bukan hiasan

| Mutasi | Perubahan | Hasil |
|---|---|---|
| M5 | huruf SVG dikembalikan ke `<text>` hidup | 2 tes gagal |
| M6 | hilangkan translasi cermin (percobaan pertama saya) | 1 tes gagal setelah tes koordinat ditambahkan |
| M7 | kembalikan `scale(1 -1)` (cacat tercermin) | **4 tes gagal** |
| M8 | stage ulang `temp-nama.xlsx` | 1 tes gagal |

#### Gerbang

```
npm run lint   -> exit 0
npm test       -> 514 tes, 514 lulus, 0 gagal
npm run build  -> exit 0
restore-mutations --check -> tidak ada sisa mutasi
```

#### Belum terbukti (jujur)

- **Belum dibuka di CorelDRAW pemilik**, baik PDF maupun SVG.
- Ekspor SVG memuat satu berkas per lembar (ZIP bila lebih dari satu); belum
  ada pilihan menggabung semua lembar ke satu SVG panjang.
- Pratinjau UI belum menampilkan halaman ke-2 dan seterusnya; baru halaman 1.
- Alat lain dari rencana pemilik (enhance image, remove background, auto mockup,
  QR/barcode, teks otomatis untuk sertifikat) belum dibuat.
- `fflate` ditambahkan untuk ZIP (Â±8 KB, MIT); `npm audit` tetap 4 moderate
  yang sudah ada sebelumnya (bukan dari fflate).

### Perbaikan UI: scrollbar, garis tab aktif, footer CMYK (2026-12-17)

Permintaan pemilik dari lima tangkapan layar, dikerjakan sebagai satu putaran:

1. **"kok msh ada scrollbar bukan nya d app ini scrollbar itu di hide dan cuma fungsi nya aja"**
2. **"itu garis apa bisa gk d hapus"** â€” garis aksen di tepi atas tab aktif bottom nav
3. **"perbaiki itu"** â€” baris statistik yang bertabrakan (LAYANAN AKTIF â€¦ RATING RATA-RATA)
4. **"itu juga"** â€” kartu langkah bernomor di mode terang
5. **"itu hapus aja"** â€” deretan titik tinta + label "CMYK studio" di footer

#### 1. Scrollbar. Akar masalahnya bukan aturan yang hilang, melainkan WARISAN CSS.

`html { scrollbar-width: none }` sudah ada sejak lama, tetapi `scrollbar-width`
**tidak diwarisi**. Diukur dengan probe HTML di dalam iframe 390 px:

| Elemen | `scrollbar-width` terukur | Akibat |
|---|---|---|
| `html` | `none` | benar |
| `body` | **`auto`** | bilah tetap tampak di Firefox/Edge |
| `ASIDE` sidebar `/admin/stiker` | **`auto`** | bilah tampak (overflow-y-auto) |
| `TEXTAREA` di `/order` | **`auto`** | bilah tampak |

Perbaikan: selektor universal `* { scrollbar-width: none; -ms-overflow-style: none; }`
di samping `*::-webkit-scrollbar` yang sudah ada. Gulir tetap berfungsi penuh â€”
dijaga oleh tes yang menolak `overflow: hidden` global.

Diukur ulang setelah perbaikan: `tanpa-none=0` di semua 9 rute yang diperiksa
(`/`, `/katalog`, `/kalkulator`, `/lacak`, `/ulasan`, `/admin`, `/admin/pesanan`,
`/admin/stiker`, `/order`).

#### 2. Garis tab aktif bottom nav.

Garis 2,5 px (pelanggan) dan 2 px (admin, dua tempat) di `absolute top-0`
dihapus. Penanda aktif sekarang hanya latar lembut `--accent-soft` di belakang
ikon + warna `--accent-on-soft` â€” sama seperti tombol nav lain di in.torma.
`aria-current="page"` tetap ada untuk pembaca layar.

#### 3. Baris statistik â€” sudah benar, dikonfirmasi ulang lewat pengukuran.

`<dl>` di HomePage memakai label DI ATAS nilai (perubahan sebelumnya). Diukur
ulang di 320/390/768/1280 px: **0 tabrakan teks**, `overflowX=0` di semua lebar,
dan lebar sel 148/183/177/300 px. Tangkapan layar pemilik diambil sebelum
perubahan itu masuk, jadi tidak ada yang perlu diubah lagi di sini.

#### 4. Kartu langkah bernomor â€” bagiannya sudah tidak ada di kode.

Teks "Pilih & atur spesifikasi" / "Tentukan layanan, ukuran, bahan, dan
finishing" tidak ditemukan lagi di src; yang tersisa hanya
`01. Layanan & Spesifikasi` di OrderPage (bagian dari formulir, bukan kartu
langkah). Tidak ada perubahan yang dilakukan.

#### 5. Footer: titik tinta CMYK + "CMYK studio" dihapus.

Deretan lima titik warna `--brand-1..5` + label `CMYK studio` di
`Footer.tsx` dihapus atas permintaan pemilik. Ikon/logo tetap ada.

#### Yang diverifikasi

- Probe HTML nyata di iframe (bukan dugaan): 9 rute Ã— beberapa lebar.
- `/admin/stiker` 390/768/1280 px: `overflowX=0`, `bocor=0`, judul benar.
- 695 tes lulus (dari 688; +7 tes penjaga baru di
  `src/lib/ui-nav-scrollbar.test.ts`).
- Mutasi N1 (hapus selektor `*`), N2 (kembalikan garis pelanggan),
  N3 (kembalikan garis admin): **ketiganya menggigit**, masing-masing menurunkan
  hasil ke 6 pass / 1 fail.
- `npm run lint` exit 0, `npm run build` exit 0,
  `restore-mutations --check` bersih.

#### Belum terbukti

- **Belum dirender di Firefox/Edge sungguhan.** Semua pengukuran memakai
  Chromium (probe via Chrome). `scrollbar-width` dipercaya dari spesifikasi,
  bukan dari observasi browser kedua.
- **Belum diuji di perangkat iOS/Android nyata**; safe-area inset hanya
  diverifikasi lewat kode.
- Tangkapan layar mode terang dari pemilik belum diperbarui setelah putaran ini.
- `body` masih `scrollbar-width: auto` bila dilihat lewat `getComputedStyle` â€”
  tetapi `*` memasang `none` pada `body` juga (selektor universal mencakup
  body); pengukuran "tanpa-none=0" membuktikannya.


---

## Alat QR & Barcode (2026-12-17)

Halaman admin baru **/admin/qr** — "Alat QR & Barcode". Modelnya sama dengan
Alat Stiker: tempel banyak baris data (satu isi kode per baris), pilih kertas,
ukuran, lalu ekspor SVG vektor per lembar (ZIP bila lebih dari satu).

### Berkas

- `src/lib/sticker/grid-kode.ts` — grid sel tetap di tengah kertas, rumus
  `floor((lembar + jarak) / (ukuran + jarak))` (bukan `floor(lembar/ukuran)`,
  yang bisa meluber), plus jembatan `keTataLetakKode()` ke `TataLetak`.
- `src/lib/sticker/lembar-barcode.ts` — lembar barcode Code 128: satu barcode
  per baris, melaporkan baris yang bukan ASCII 32–126 dan baris yang barcode-nya
  lebih lebar dari sel. `halaman` wajib; nilai hilang ditolak `RangeError`
  (pelajaran sama dengan `lembar-qr`).
- `src/lib/sticker/lembar-qr.ts` — ditambah opsi `jarakMm` (bawaan 1, tidak
  mengubah tes lama).
- `src/pages/admin/AdminQrBarcodePage.tsx` — halaman. Seluruh geometri & SVG
  berasal dari modul yang diuji; halaman hanya memilih opsi dan memicu unduhan.
- Rute terdaftar di `src/App.tsx` (lazy), `src/components/layout/admin-nav.ts`
  (grup Produksi, ikon QrCode), `src/lib/route-meta.ts`.

### Tes baru

`grid-kode.test.ts` (8), `lembar-barcode.test.ts` (10),
`alur-kode.test.ts` (3), `ui-qr-barcode.test.ts` (8). Total **737 tes lulus**
(dari 722; 0 gagal).

### Mutasi yang dibuktikan menggigit

| Mutasi | Perubahan | Hasil |
| --- | --- | --- |
| O1 | checksum Code 128 bobot posisi mulai 0 | 1 tes gagal (setelah tes nilai checksum ditambah) |
| O2 | Stop dihapus dari pola | 3 gagal |
| O3 | set C dipakai untuk digit ganjil | 1 gagal |
| O4 | barcode tidak diawali bar | 2 gagal |
| P1 | penjaga `halaman` dihapus | 1 gagal |
| P2 | kepanjangan tidak dilaporkan | 1 gagal |
| P3 | halaman 2 mengulang halaman 1 | 1 gagal |
| P4 | `jarakMm` diabaikan (selalu 1) | 1 gagal |
| P5 | isi tidak valid tidak dilaporkan | 1 gagal |
| Q1 | `jarakMm` lembar QR diabaikan | 1 gagal (setelah tes jarak ditambah) |
| R1 | margin jembatan 0 | 1 gagal |
| R2 | gridLebar jembatan 0 | 1 gagal |
| R3 | posisiSelKode mengabaikan jarak | 1 gagal (setelah sampling baris penuh) |

### Yang diverifikasi

- `npm run lint` exit 0 · `npm test` 737 lulus / 0 gagal · `npm run build` exit 0.
- Render nyata di dev server 3300 (login admin lokal):
  - 1280 px: judul "Alat QR & Barcode", form & pratinjau QR ter-render
    (`viewBox="0 0 18.5 18.5"`, path 4.546 karakter), `scrollWidth === clientWidth`.
  - 390 px: `scrollWidth === clientWidth === 390`, 0 elemen bocor, SVG 160 px.
  - 320 px: `scrollWidth === clientWidth === 320`, 0 elemen bocor.
- Barcode Code 128 diverifikasi terdekode dari PNG hasil render (bukan hanya
  struktur): Start 104, 17 simbol, checksum 35 cocok, Stop 106, isi
  `INTORMA-2026-001` pulih persis. Ambang lebar modul diturunkan dari simbol
  Start (11 modul), bukan dari elemen tersempit.

### Belum terbukti

- **QR belum dipindai dari kertas cetak nyata** (hanya diverifikasi matriks &
  geometri). Pindaian dengan ponsel nyata belum dilakukan.
- **Barcode belum dipindai pemindai fisik** — hanya terdekode dari raster PNG
  yang di-render Chromium.
- **Ekspor ZIP multi-lembar belum diunduh di browser** — fungsi `zipTeks` sudah
  teruji di tes lain, halaman ini belum diuji klik-nya.
- **Belum diuji di CorelDRAW** — SVG hanya diperiksa isinya (path, viewBox,
  ukuran mm), belum dibuka di aplikasi.


---

## Putaran: Customer Vault Phase 4 (ed07b58)

### Berubah

- `src/pages/admin/AdminCustomersPage.tsx`: pencarian pelanggan didebounce
  250 ms, hasil dibatasi 20 dengan tombol "Tampilkan semua", peringatan nomor
  WhatsApp duplikat (digrup lewat `normalizeWA`), dan tautan "Pesan Lagi"
  per riwayat pesanan (memakai `buildReorderHref`, hanya bila
  `settings.reorderEnabled` dan layanan masih ada).
- `src/lib/customer-vault.test.ts`: 3 penjaga membaca sumber halaman.
- `docs/INTORMA-PRINT-MANAGEMENT-SYSTEM-ROADMAP.md`: roadmap pemilik masuk repo.

### Dijalankan

- `npm run lint` -> 0 kesalahan.
- `npm test` -> 827 lulus, 0 gagal (sebelumnya 824; +3 dari penjaga baru).
- `npm run build` -> 0 (dist/ dan api/index.js).
- Uji mutasi: `Pesan Lagi` diganti penanda -> tes gagal (menggigit), lalu
  berkas dipulihkan. Catatan jujur: pemulihan lewat `git checkout` sempat
  membuang perubahan lain; dikerjakan ulang dan gerbang diulang setelahnya.
- `/api/health` produksi -> `commit: ed07b589`.

### Belum terbukti

- Perubahan ini belum dibuka di browser nyata (mobile/desktop); hanya gerbang
  tipe, tes, dan build.
- Item roadmap lain (state machine SPK, papan produksi, mutasi stok teraudit,
  pengambilan parsial, audit performa before/after, backup/restore) belum
  dikerjakan.


---

## Putaran: batch modul fondasi + hardening log (5a4fcd6)

### Berubah (commit berurutan, sudah push main)

- `ecc8249` feat(admin): endpoint OWNER-only `POST /api/admin/users` untuk membuat akun divisi baru (store `createAdminAccount` scrypt, role default ADMIN, mode DB). Tes: `server/routes/admin-account-create.test.ts` (4 tes: 400/409/401 + bootstrap).
- `ae90f0f` feat(spk): mesin transisi SPK terpusat `src/lib/spk-state-machine.ts` (10 tahap, pembatalan sebelum done, pemetaan status lama) + 8 tes.
- `2ed3cb9` feat(stok): `src/lib/stok-audit.ts` validasi konsistensi mutasi stok (aritmatika in/out/adjust/reserve/waste/release) + 7 tes.
- `3d54b71` feat(produksi): `src/lib/papan-produksi.ts` urutkan/pengelompokkan papan (prioritas/tenggat/FIFO), hitung terlambat + 5 tes.
- `a489895` feat(qc): `src/lib/rework.ts` pelacakan tugas rework QC (status/riwayat/transisi/hitung per order) + 6 tes.
- `23b9321` feat(log): `src/lib/phone-mask.ts` util penyamaran nomor telepon + 4 tes.
- `ec62aff` feat(order): `src/lib/payment-guard.ts` penjaga pembayaran sebelum masuk produksi + 6 tes.
- `6f7a60a` feat(spk): `src/lib/spk-completeness.ts` penjaga kelengkapan SPK + 5 tes.
- `f8c3c75` feat(revisi): `src/lib/revisi.ts` permintaan revisi dengan alasan wajib + 5 tes.
- `c93745a` feat(pickup): `src/lib/pickup-audit.ts` validasi pencatatan pengambilan parsial/final + 6 tes.
- `d34d408` feat(payment): `src/lib/idempotency.ts` kunci idempotensi settlement + 3 tes.
- `0cbfe83` feat(util): `src/lib/sla.ts` + `src/lib/audit-log.ts` + tes.
- `f105019` build: regenerasi `api/index.js`.
- `5a4fcd6` fix(log): samarkan nomor telepon di log terstruktur server (`server/logger.ts` sanitizeFields + masking pada `msg`/field wa/phone/pola nomor; `server/routes/drive.ts` console.error -> logger.error). Tes: `server/logger.test.ts` (5 tes, termasuk jalur emit logger.error yang memverifikasi nomor tidak bocor).

### Dijalankan

- `node scripts/recovery/restore-mutations.mjs --check` -> bersih (setiap putaran).
- `npm run lint` -> 0 (berulang).
- `npm test` -> 916 lulus, 0 gagal (naik dari 847 baseline handoff; +69 tes baru total termasuk batch ini).
- `npm run build` -> 0 (api/index.js diregenerasi).
- Uji mutasi (logger, putaran terakhir): `sanitizeFields` dipaksa mengembalikan input mentah (`return fields`) -> `server/logger.test.ts` gagal (nomor mentah masih ada di output) -> dipulihkan, tes hijau lagi. Mutasi dilakukan dengan backup+restore dalam rantai perintah yang sama.
- Produksi GET `/api/health`: commit `5a4fcd60`, mode production.

### Belum terbukti

- Modul-modul murni baru (`spk-state-machine`, `stok-audit`, `papan-produksi`, `rework`, `payment-guard`, `spk-completeness`, `revisi`, `pickup-audit`, `idempotency`, `sla`, `audit-log`, `phone-mask`) **belum dihubungkan ke alur UI/rute nyata** kecuali prinsipnya sudah dipakai sebagian (payment gate & QC gate sudah ada di rute admin sebelum batch ini). Integrasi/wiring ke endpoint & layar masih perlu satu per satu dengan tes perilaku.
- Endpoint `POST /api/admin/users` baru diuji di mode lokal (DB-less) yang menolak dengan 409; **belum diuji terhadap database Neon/Postgres nyata** (butuh DB).
- Penyamar log nomor telepon terbukti di unit test (sanitizeFields + jalur emit); **belum diaudit menyeluruh terhadap semua jalur log produksi** (ada kemungkinan format nomor non-standar lolos pola).
- Tidak ada perubahan UI yang diverifikasi di browser nyata pada putaran ini.
- Item handoff yang masih terbuka: wiring state machine SPK ke transisi nyata end-to-end, papan produksi khusus, mutasi stok reservasi/waste teraudit penuh, audit performa before/after, dan checklist QA roadmap yang belum dicentang.


---

## Putaran: audit performa baseline + kurangi precache SW (a2a61f6)

### Baseline build (diukur)

- `index` 777.65 kB (gzip 253.64 kB)
- `AdminStickerToolPage` 1,232.58 kB (gzip 532.16 kB) — lazy admin
- `Mockup3D` 626.03 kB (gzip 158.20 kB) — lazy
- `xlsx` 488.37 kB (gzip 159.82 kB) — lazy
- SW precache sebelum: **169 entri / 5510.27 KiB**

### Berubah

- `vite.config.ts`: tambah `workbox.globIgnores` untuk `AdminStickerToolPage-*.js`, `Mockup3D-*.js`, `xlsx-*.js` agar chunk admin berat tidak dipre-cache saat install SW pelanggan.
- `src/lib/pwa.test.ts`: tes penjaga konfigurasi globIgnores.

### Hasil sesudah

- SW precache sesudah: **166 entri / 3218.28 KiB** (turun ~2292 KiB, -41%).

### Dijalankan

- `npm run lint` -> 0.
- `npm test` -> 917 lulus, 0 gagal.
- `npm run build` -> 0 (dua kali; angka precache diambil dari output build).
- Uji mutasi: hapus `globIgnores` dari `vite.config.ts` -> `src/lib/pwa.test.ts` gagal (tidak match) -> dipulihkan (cp+restore dalam rantai perintah sama).
- Produksi GET `/api/health`: commit `a2a61f6c`, mode production.

### Belum terbukti

- Dampak nyata pada waktu install SW / first-load perangkat mobile pelanggan **belum diukur** di perangkat nyata (hanya ukuran precache build).
- Chunk `index` 777 kB masih besar; belum ada analisis komposisi/before-after untuk main bundle.
- Perilaku offline untuk halaman admin yang chunk-nya tidak dipre-cache **belum diuji** (secara desain masih bisa dimuat saat online; offline admin butuh API sehingga tradeoff diterima, tapi belum dibuktikan).

---

## Putaran: form UI tambah akun divisi di Pengaturan Admin (lanjutan ecc8249)

### Berubah

- `src/lib/api.ts`: tambah `api.adminCreateUser(...)` -> `POST /api/admin/users` (Bearer admin).
- `src/pages/admin/AdminSettingsPage.tsx`: form "Tambah akun divisi" di kartu `AdminUserRolesCard` (label, username, password awal, role ADMIN/DESIGNER/PRODUCTION/INVENTORY_QC). Submit memanggil `api.adminCreateUser`, reset form, reload daftar user. Akses server-side tetap dijaga `users:manage` (OWNER) di route `POST /api/admin/users` (commit `ecc8249`).
- `src/lib/admin-create-user-ui.test.ts`: 2 tes penjaga sumber (API client expose endpoint + halaman memuat form & memanggil `api.adminCreateUser`).

### Dijalankan

- `node scripts/recovery/restore-mutations.mjs --check` -> bersih.
- `npm run lint` -> 0.
- `npm test` -> 919 lulus, 0 gagal (+2 tes).
- `npm run build` -> 0 (api/index.js ikut diregenerasi oleh build).
- Uji mutasi: `api.adminCreateUser(` di `AdminSettingsPage.tsx` diganti `api.adminCreateUserX(` (cp+restore dalam satu blok perintah) -> `src/lib/admin-create-user-ui.test.ts` gagal (1 fail) -> dipulihkan, tes hijau lagi (2 pass).

### Belum terbukti

- Form belum diuji di browser nyata / perangkat nyata (hanya lint+test+build+uji mutasi sumber).
- Pembuatan akun belum diuji melawan database Neon/Postgres produksi (butuh sesi OWNER nyata dan DB). Mode lokal (tanpa DB) memang menolak dengan 409 sesuai desain (`createAdminAccount`).
- Tidak ada validasi UX lanjutan (mis. indikator kekuatan password, konfirmasi) — sengaja minimal agar tidak menambah permukaan.
- `api/index.js` berubah karena regenerasi build; tidak ada perubahan perilaku server pada putaran ini.

---

## Putaran: pecah gsap/motion dari bundel awal (lazy MotionEffects + BcaBankCard)

### Berubah

- `src/App.tsx`: `MotionEffects` diubah dari impor statis menjadi `React.lazy` di dalam `Suspense fallback={null}` (komponen ini hanya efek, render `null`).
- `src/pages/customer/HomePage.tsx`: `BcaBankCard` di-lazy dengan `Suspense` fallback slot berukuran sama (`.bca-card-slot`) agar tidak ada pergeseran layout.
- Tujuan: modul efek gerak (gsap + plugin, motion) tidak lagi berada di jalur impor awal.

### Hasil terukur (build lokal)

- `index` sebelum: 777.74 kB (gzip 253.64 kB). Sesudah: **618.5 kB** (gzip ~) — turun ~159 kB (-20%).
- Chunk terpisah baru: `gsap-*.js` 68.3 kB, `motion-*.js` 55.7 kB.
- Precache SW: 166 -> 175 entri, 3220.60 KiB (praktis sama; chunk baru tetap dipre-cache).

### Dijalankan

- `node scripts/recovery/restore-mutations.mjs --check` -> bersih (tidak ada mutasi tersisa).
- `npm run lint` -> 0.
- `npm test` -> 919 lulus, 0 gagal.
- `npm run build` -> 0 (api/index.js diregenerasi).

### Belum terbukti

- Belum diuji di browser/perangkat nyata: animasi hero/reveal dan kartu BCA setelah dimuat lazy (secara desain tetap muncul setelah chunk selesai; fallback kartu berukuran sama).
- Waktu muat awal nyata (field/LCP) belum diukur; angka di atas hanya ukuran bundel build.
- `motion` masih dimuat melalui `BlurFade` yang dipakai hero HomePage (eager), jadi penghematan utama berasal dari gsap + plugin MotionEffects.

---

## Putaran: sembunyikan form tambah akun bila bukan OWNER

### Berubah

- `src/pages/admin/AdminSettingsPage.tsx`: saat `GET /api/admin/users` ditolak (403 / akses ditolak), kartu menampilkan pesan "Hanya OWNER..." dan menyembunyikan form tambah akun + daftar role. Ini UX guard; penegakan tetap di server (`users:manage`).
- `src/lib/admin-create-user-ui.test.ts`: tambah 1 tes penjaga (flag `forbidden` + pesan + cabang render).

### Dijalankan

- `npm run lint` -> 0.
- `npm test` -> 920 lulus, 0 gagal (+1).
- `npm run build` -> 0.
- Uji mutasi: hapus pesan guard di `AdminSettingsPage.tsx` (cp+restore satu blok) -> tes gagal (1 fail) -> dipulihkan, hijau.

### Belum terbukti

- Belum diuji dengan sesi admin non-OWNER nyata di browser/produksi.
- Deteksi forbidden berbasis pesan error (`/akses ditolak|forbidden|403/i`); bila format error berubah, fallbacknya hanya menampilkan error biasa (tetap aman karena server menolak).

---

## Putaran: pesan error upload Drive lebih jelas (ukuran/nama)

### Berubah

- `server/lib/request-schemas.ts`: `driveUploadInitRequestSchema` memberi pesan Indonesia yang jelas untuk ukuran tidak valid / terlalu besar (`maks 200 MB`) dan nama file terlalu panjang.
- `server/routes/request-schemas.test.ts`: tes diperkuat untuk mem-pin pesan error (bukan hanya boolean gagal).

### Dijalankan

- `npm run lint` -> 0.
- `npx tsx --test server/routes/request-schemas.test.ts` -> 7 pass.
- `npm test` -> 920 lulus, 0 gagal.
- `npm run build` -> 0.
- Uji mutasi: pesan `maks 200 MB` diubah jadi `Too big.` (cp+restore satu blok) -> tes schema gagal (1 fail) -> dipulihkan, hijau.

### Belum terbukti

- Format file memang sengaja tidak dibatasi (produk menerima "berkas apa pun"); checklist roadmap "format/ukuran tidak valid" baru tertutup untuk ukuran/nama, bukan pembatasan format.
- Belum diuji dengan upload nyata lewat UI browser ke endpoint Drive produksi.

---

## Putaran: tes integrasi penjaga pembayaran (gerbang produksi)

### Berubah

- `server/routes/api.integration.test.ts`: tambah tes `gerbang pembayaran memblokir produksi sebelum pembayaran terkonfirmasi`. Skenario: order baru (belum bayar) -> PATCH status `dikerjakan` ditolak 409 dengan pesan "Pembayaran belum terkonfirmasi"; setelah ditandai `paid:true, payment_status:'approved'` -> transisi ke `dikerjakan` diterima.

### Dijalankan

- `npx tsx --test server/routes/api.integration.test.ts` -> 9 pass (termasuk tes baru).
- Uji mutasi: guard pembayaran di `server/routes/admin.ts` dilemahkan (`if (false && ... )`, cp+restore satu blok) -> tes gagal (expected 409, actual 200) -> dipulihkan, hijau.
- `node scripts/recovery/restore-mutations.mjs --check` -> bersih.
- `npm run lint` -> 0.
- `npm test` -> 921 lulus, 0 gagal.
- `npm run build` -> 0 (regenerasi `api/index.js` metadata build).

### Belum terbukti

- Hanya mem-pin jalur `menunggu -> dikerjakan` (transisi valid yang kena guard pembayaran). Jalur `dikerjakan -> selesai` saat belum bayar tidak diuji end-to-end di test ini (diblok juga oleh guard yang sama di kode, tapi belum ada tes terpisah yang memaksanya lewat jalur status valid tanpa bayar).
- `forceStatus` melewati guard pembayaran (sesuai kode saat ini) — perilaku ini sengaja ada, tapi belum ada tes yang mem-pin batas/risikonya.
- Belum diverifikasi terhadap order nyata produksi.

---

## Putaran: tes integrasi gerbang proof (persetujuan desain)

### Berubah

- `server/routes/api.integration.test.ts`: tambah tes `gerbang proof memblokir selesai saat proof menunggu atau diminta revisi`. Skenario: order dibayar + masuk `dikerjakan` + workflow desain `siap` + proof dikirim (menunggu) -> `selesai` ditolak 409 "menunggu persetujuan pelanggan"; pelanggan memutuskan `revisi` dengan catatan -> `selesai` ditolak 409 "masih meminta revisi".

### Dijalankan

- `npx tsx --test server/routes/api.integration.test.ts` -> 10 pass (termasuk tes baru).
- Uji mutasi: guard proof di `server/routes/admin.ts` (`if (latestProof && latestProof.status !== 'disetujui')`) dilemahkan jadi `false && ...` (cp+restore satu blok) -> tes gagal (pesan jadi gate workflow, bukan pesan proof) -> dipulihkan, hijau.
- `node scripts/recovery/restore-mutations.mjs --check` -> bersih.
- `npm run lint` -> 0.
- `npm test` -> 922 lulus, 0 gagal.
- `npm run build` -> 0 (regenerasi `api/index.js` metadata build).

### Belum terbukti

- Jalur "proof disetujui lalu selesai" belum diuji end-to-end di test ini (akan tetap kena gate QC karena QC default belum); gate proof-nya sendiri sudah ter-pin untuk cabang menunggu & revisi.
- Belum diuji dengan browser/sesi pelanggan nyata (keputusan proof dipanggil via header identitas di test lokal).
- `forceStatus` masih melewati gate pembayaran (perilaku kode saat ini, belum diputuskan apakah ini risiko yang harus ditutup).

---

## Putaran: hardening gerbang pembayaran (forceStatus & bulk)

### Berubah

- `server/routes/admin.ts` (PATCH satuan): gerbang pembayaran **tidak lagi bisa dilewati `forceStatus`** (aturan uang). Gate membaca status bayar *efektif* (`body.paid`/`body.payment_status` bila dikirim, kalau tidak nilai existing) sehingga pola simpan satu-kali admin (tandai lunas + ubah status sekaligus) tetap sah.
- `server/routes/admin.ts` (bulk `/api/admin/orders/bulk`): tambah gerbang pembayaran untuk `dikerjakan`/`selesai` (sebelumnya hanya proof/workflow/QC untuk `selesai`). Menghormati `paid:true` efektif dari body bulk.
- `server/routes/api.integration.test.ts`: tambah 2 tes — (1) `forceStatus` tidak bisa melewati gerbang pembayaran (409), (2) simpan satu-kali lunas+`dikerjakan` dalam satu request tetap sah (200). Tes QC disesuaikan prasyarat bayar (karena gate pembayaran kini aturan keras); maksud tes QC tetap sama.

### Dijalankan

- `npx tsx --test server/routes/api.integration.test.ts` -> 12 pass.
- Uji mutasi 1: kembalikan bypass `!body.forceStatus &&` pada gate pembayaran -> tes forceStatus gagal (200 bukan 409), dipulihkan.
- Uji mutasi 2: paksa gate baca `existing.paid` saja (abaikan body) -> tes simpan-satu-kali gagal (409 bukan 200), dipulihkan.
- `node scripts/recovery/restore-mutations.mjs --check` -> bersih.
- `npm run lint` -> 0.
- `npm test` -> 924 lulus, 0 gagal.
- `npm run build` -> 0 (regenerasi `api/index.js` metadata build).

### Belum terbukti

- Perubahan perilaku: admin UI yang mengirim `forceStatus:true` (quick status/simpan) kini **akan ditolak** bila memindahkan order belum-bayar ke `dikerjakan/selesai` tanpa menyertakan konfirmasi bayar efektif. Ini sesuai roadmap ("belum memenuhi aturan pembayaran tidak dapat masuk produksi"), tetapi belum diuji di browser admin produksi.
- Belum ada tes integrasi khusus endpoint bulk untuk kasus "bulk dikerjakan tanpa bayar ditolak" (gate sudah ditambah, tapi belum di-pin tes terpisah).
- `payment_status` yang dihitung "terkonfirmasi" oleh gate ini masih `paid===true || payment_status==='approved'` (bukan `dp`); modul `payment-guard.ts` punya model lain — belum disatukan.

**Addendum (tes bulk):** tambah tes integrasi `gerbang pembayaran bulk memblokir produksi tanpa bayar dan menerima bayar+satu-kali` (bulk dikerjakan tanpa bayar -> 409; bulk paid+dikerjakan satu request -> 200). Mutasi: `if (!paidOk)` dilemahkan -> tes gagal (200 bukan 409), dipulihkan. `npm run lint` 0, `npm test` 925/0, `npm run build` 0.

---

## Putaran: idempotensi settlement Midtrans + konsistensi status bayar

### Berubah

- `server/store.payment-idempotency.test.ts` (baru): pin idempotensi `storeRepo.settleMidtransOrder` (local mode) — settle pertama `newlySettled=true` + order lunas; settle ulang `newlySettled=false` dan status tetap lunas. Juga pin penolakan settlement saat nominal tagihan tidak cocok (`amount` mismatch -> `null`, order tetap belum bayar).
- `server/store.ts`: settlement jalur DB menulis `payment_status='approved'` (sebelumnya `'paid'`, tidak cocok dengan tipe `PaymentReviewStatus` dan tidak konsisten dengan jalur lokal yang sudah menulis `'approved'`). Nilai `paid=true` tetap diset; query idempotensi existing tidak bergantung pada `payment_status`.
- `server/routes/api.integration.test.ts`: tambah tes order lunas legacy (`paid=true, payment_status='paid'`) tetap boleh masuk produksi.

### Dijalankan

- `npx tsx --test server/store.payment-idempotency.test.ts server/routes/api.integration.test.ts` -> 16 pass.
- Uji mutasi: `newlySettled` dipaksa `true` di jalur lokal `settleMidtransOrder` (cp+restore) -> tes idempotensi gagal (true !== false), dipulihkan.
- `node scripts/recovery/restore-mutations.mjs --check` -> bersih.
- `npm run lint` -> 0.
- `npm test` -> 928 lulus, 0 gagal.
- `npm run build` -> 0.

### Belum terbukti

- Tes idempotensi settlement berjalan di mode lokal (JSON store), **bukan** jalur Postgres/Neon produksi. Perubahan `'paid' -> 'approved'` pada jalur DB adalah penyelarasan tipe/konstanta satu kata dan belum diuji terhadap DB nyata.
- Belum ada tes integrasi HTTP webhook Midtrans end-to-end (signature + fetch status Midtrans perlu mock/kondisi khusus).
- Masih ada kemungkinan row produksi lama dengan `payment_status='paid'`; guard menerima karena `paid===true` (diverifikasi lewat tes), tapi normalisasi data lama belum dilakukan.

**Addendum (log drive):** `server/routes/drive.ts` masih punya `console.error` mentah di catch streaming upload (padahal logger sudah ada). Diganti ke `logger.error` dengan field terstruktur. Tes sumber `navigation-guards.test.ts` diperbarui untuk mem-pin pola logger (mutasi: kembalikan console.error -> tes gagal, dipulihkan). `npm run lint` 0, `npm test` 928/0, `npm run build` 0.

**Addendum (kontrak forceStatus):** Dua tes integrasi baru mem-pin batas `forceStatus`: (1) `forceStatus` **boleh** melewati transisi status tidak valid (escape hatch) dan status tetap tercatat; (2) `forceStatus` **tidak** melewati gerbang pembayaran untuk target `dikerjakan`. Mutasi: hapus `&& !body.forceStatus` -> tes (1) gagal; tambah `!body.forceStatus &&` ke gate pembayaran -> tes (2) gagal; keduanya dipulihkan. Gerbang: lint 0, test 930/0, build 0.

**Addendum (bulk limit):** `POST /api/admin/orders/bulk` sekarang menolak payload >100 kode (400 "Maksimal 100 pesanan per aksi massal") sebelum lookup DB. Tes integrasi baru + mutasi (kondisi dimatikan -> 200 lolos, dipulihkan). Gerbang: lint 0, test 931/0, build 0.

**Addendum (bulk workflow gate):** Tes integrasi baru mem-pin bahwa bulk `selesai` ditolak bila workflow/desain belum siap (409, pesan menyebut kode+alasan). Mutasi: gate workflow bulk dimatikan -> pesan berubah jadi blocker QC (tes gagal), dipulihkan. Gerbang: lint 0, test 932/0, build 0.

---

## Putaran: redesain navigasi bergaya sidebar YouTube + perbaikan overflow `/admin`

### Berubah

- `src/components/layout/admin-nav.ts`: tambah `ADMIN_PRIMARY_NAV_KEYS` (empat pill utama: Pesanan, Pembayaran, Inventaris, Pesan pelanggan — sejajar bottom nav) dan `ADMIN_NAV_GROUP_META` (ikon + warna token per grup: Pemilik `--warning`, Produksi `--accent`, Operasional `--info`, Pertumbuhan `--success`, Pengelolaan `--text-secondary`; latar ikon `color-mix` lembut). `ADMIN_NAV` dan `ADMIN_NAV_GROUPS` tidak berubah; semua key/href lama tetap ada. Tipe `icon` diperlebar menerima `strokeWidth`.
- `src/lib/nav-groups.ts` (baru): helper murni status lipat `parseCollapsedGroups`, `toggleCollapsedGroup`, `withGroupExpanded`, `isGroupCollapsed`, `readCollapsedGroups`, `writeCollapsedGroups`. Semantik peta: `{ [grup]: true }` = dilipat; grup absen = terbuka (default). Aman terhadap JSON rusak, nilai non-boolean, dan `localStorage` yang melempar.
- `src/lib/use-collapsed-groups.ts` (baru): hook `useCollapsedGroups(storageKey, groups, activeGroup?)` — persistensi localStorage + auto-buka grup yang memuat halaman aktif.
- `src/components/layout/AdminShell.tsx`: sidebar admin ditata ulang mengikuti referensi gaya YouTube — tombol cari pill "Cari halaman atau alat" (Ctrl K), empat pill utama `rounded-full` (aktif = pill terang `bg-[var(--text-primary)] text-[var(--bg)]` di tema gelap), lima grup lipat dengan ikon berwarna + chevron berputar + `aria-expanded`/`aria-controls`, anak grup menjorok dengan **garis konektor vertikal** + titik aktif `bg-[var(--accent)]` dan pill `bg-[var(--accent-soft)]`. Status lipat tersimpan di `localStorage['intorma-admin-nav-groups']`. Avatar peran dipertahankan (tautan `/workspace`) dan diberi titik status biru `bg-[var(--info)]` ala live dot. Aksi bawah (tema, Lihat Toko, Keluar), header, dan bottom nav portal tidak berubah kontraknya.
- `src/components/layout/Header.tsx`: drawer pelanggan seluler kini punya pill utama "Beranda" + dua grup lipat ("Belanja & hitung": `/katalog`, `/order`, `/kalkulator`; "Pesanan & bantuan": `/lacak`, `/ulasan`, `/faq`) dengan ikon, chevron, garis konektor, status tersimpan di `localStorage['intorma-customer-nav-groups']`, auto-buka grup aktif, dan tombol grup tertutup menampilkan titik penanda bila memuat halaman aktif. Keenam URL lama tetap; CTA/aksi/tema tidak diubah; nav desktop (`NAV_LINKS`) tidak disentuh. Tautan bantuan WhatsApp di footer drawer (`text-xs`) diberi varian `link-underline-tight` agar area sentuhnya >= 44px (sebelumnya 39,5px).
- `src/index.css`: tambah modifier `.link-underline-tight::before` (`top/bottom: -16px`) untuk tautan teks kecil; memberi area tangkap 16 + 32 = 48px tanpa menggeser tata letak. `.link-underline` untuk teks 20px tidak berubah.
- `src/pages/admin/AdminOrdersPage.tsx`: **perbaikan overflow nyata `/admin`**. Sebelumnya delapan filter + pencarian dipaksa dalam satu baris `flex` tanpa wrap; diukur di 1296x888 `documentElement.scrollWidth = 1626` vs `clientWidth = 1296`. Kini filter memakai grid membungkus `grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6` dengan tiap kontrol `w-full min-w-0`; pencarian di baris sendiri (`sm:max-w-sm`); tombol hapus rentang tanggal `col-span-2 sm:col-span-1`; toggle Tabel/Papan menyembunyikan label di layar sempit, punya `aria-label`/`aria-pressed`/`title`; padding header admin `px-3 sm:px-6` + jarak `gap-2 sm:gap-3` (memperbaiki sisa overflow 20px di 320px).
- Tes baru: `src/lib/nav-groups.test.ts` (4 tes), `src/lib/nav-redesign.test.ts` (4 tes), dan 1 tes tambahan di `src/lib/touch-target-44.test.ts` untuk `.link-underline-tight`; assertion guard tautan WA ditambah di `nav-redesign.test.ts`. `api/index.js` diregenerasi lewat `npm run build` (hanya metadata build + `builtAt`).

### Dijalankan

- `npm run lint` -> exit 0.
- `npm test` -> **941 lulus, 0 gagal** (sebelumnya 932; +9 tes baru).
- `npm run build` -> exit 0 (`dist/` + `api/index.js`).
- Browser lokal (Chromium via tab OpenCode, pengukuran di iframe `/admin` dan `/`):
  - Overflow `/admin`: `scrollWidth === clientWidth` di 320, 390, 768, 1024, 1280, 1296, 1440 (sebelum perbaikan di 1296: 1626 vs 1296; di 320 sempat 340 vs 320 lalu diperbaiki).
  - Sidebar admin di 1280: pill utama aktif "Pesanan" berlatar `rgb(250, 250, 250)`, teks `rgb(9, 9, 11)`, radius pill; 5 tombol grup masing-masing 44px; uji 35 elemen interaktif `aside` (termasuk `::before`) -> 0 di bawah 44px.
  - Lipat/buka: klik grup "Produksi" -> `aria-expanded="false"`, panel `hidden`, `localStorage` `{"Produksi":true}`; isi `localStorage` dengan `{"Produksi":true}` lalu buka `/admin/studio` -> grup auto-buka, anak aktif "Studio & SPK" (`aria-current="page"`, latar `rgba(254, 80, 13, 0.16)`, teks `rgb(255, 115, 51)`), konektor `1px` tinggi ~300px, titik aktif 8px. Navigasi SPA klik "Studio & SPK" -> URL `/admin/studio`, `<h1>Studio & SPK</h1>`, grup tetap terbuka.
  - Drawer pelanggan di 390 & 320: `scrollWidth === clientWidth`; "Beranda" `aria-current="page"`; dua grup punya `aria-expanded`/`aria-controls` dengan panel ada; konektor 1px; lipat "Belanja & hitung" -> `{"belanja":true}`; `/faq` dengan `bantuan` tersimpan terlipat -> grup auto-buka, "Pertanyaan umum" aktif `rgba(254, 80, 13, 0.16)`; klik tautan FAQ di drawer -> navigasi SPA ke `/faq`, drawer tertutup.
  - Tema terang di `/admin/studio`: `aside` `rgb(244, 244, 245)`, teks utama `rgb(9, 9, 11)`, anak aktif `rgb(154, 52, 18)` di atas `rgba(194, 65, 12, 0.1)`; tanpa overflow di 1280.
  - Area sentuh tautan bantuan WhatsApp di drawer (390px): `::before` terhitung `top/bottom: -16px`; `elementFromPoint` menangkap tautan pada -15..+17px di sekitar kotak teks 16px (area efektif 48px). Satu-satunya kontrol terukur < 44px yang tersisa hanyalah tombol `sr-only` "Tutup menu" (1px, hanya tampil saat fokus keyboard).
  - Console error tab browser: 0.
- Uji mutasi (semua lewat `scripts/recovery/run-mutation.mjs`, spesifikasi di folder temp di luar repo, pulih otomatis + hash 5 berkas sumber dibandingkan sebelum/sesudah = identik):
  - M87 `parseCollapsedGroups` menerima nilai truthy non-boolean -> `nav-groups.test.ts` gagal (menggigit).
  - M88 `toggleCollapsedGroup` memutasi objek lama -> gagal (menggigit).
  - M89 `withGroupExpanded` selalu membuat objek baru -> gagal (menggigit).
  - M90 `readCollapsedGroups` tidak menangkap `localStorage` melempar -> gagal (menggigit).
  - M91 `AdminShell` berhenti auto-buka grup aktif -> `nav-redesign.test.ts` gagal (menggigit).
  - M92 pill utama aktif admin kembali ke aksen oranye -> gagal (menggigit).
  - M93 garis konektor anak grup admin dihapus -> gagal (menggigit).
  - M94 href `/faq` di drawer pelanggan diubah -> gagal (menggigit).
  - M95 drawer pelanggan berhenti auto-buka grup aktif -> gagal (menggigit).
  - M96 toolbar filter `/admin` kembali flex satu baris -> gagal (menggigit).
  - M97 `ADMIN_PRIMARY_NAV_KEYS` kehilangan Inventaris & Pesan -> gagal (menggigit).
  - M98 area sentuh 44px (`before:h-11`) anak grup admin dihapus -> `touch-target-44.test.ts` gagal (menggigit).
  - M99 tautan bantuan WhatsApp kembali tanpa `link-underline-tight` -> `nav-redesign.test.ts` gagal (menggigit).
  - M100 `.link-underline-tight` dilemahkan ke -8px (32px < 44px) -> `touch-target-44.test.ts` gagal (menggigit).
- `node scripts/recovery/restore-mutations.mjs --check` -> "tidak ada sisa mutasi".
- Regresi penjaga lama ikut dijalankan dan hijau: `touch-target-44`, `admin-sidebar-badge`, `admin-sidebar-overlap`, `ui-nav-scrollbar`, `ui-ux-hardening`, `admin-headings`, `mobile-bottom-nav`, `accent-repo-guard`, `gambar/ui-gambar`.

### Belum terbukti

- **Hanya diuji di Chromium lokal** (iframe probe di dalam tab OpenCode). Belum diuji di Safari/Firefox, HP fisik, atau pembaca layar nyata (NVDA/VoiceOver/TalkBack).
- Audit aksesibilitas otomatis (axe/Lighthouse) belum dijalankan; kontras mengandalkan tes token yang ada + pembacaan computed style, bukan audit WCAG menyeluruh.
- Peran selain `OWNER` (ADMIN/DESIGNER/PRODUCTION/INVENTORY_QC) belum diuji visual di browser; logika `canAccessNavKey` tidak diubah, hanya pemisahan pill utama vs anak grup.
- Tombol "Tutup menu" `sr-only` di drawer sengaja 1x1px (hanya muncul saat fokus keyboard), bukan target sentuh visual.
- Perubahan di-commit dan di-push ke `main`; bukti deploy produksi (commit di `/api/health`, aset HTML, GET halaman) dicatat pada addendum setelah verifikasi.
- Preferensi lipat grup hanya tersimpan di `localStorage` peramban (tidak disinkronkan lintas perangkat).

**Addendum (bukti commit & deploy produksi):** Perubahan di-commit sebagai `5f22566` (`feat(nav): redesain sidebar admin & drawer pelanggan ala YouTube + perbaikan overflow /admin`) dan di-push ke `origin/main`. Vercel auto-deploy dari `main`; `GET https://in-torma.vercel.app/api/health` membalas `ok:true`, `db:"postgres"`, `build.commit:"5f225663"`, `builtAt:"2026-12-22T12:00:31.453Z"`, `mode:"production"`, seluruh gateway `true`. Bukti GET produksi (tanpa menulis data):
- `/` HTTP 200, `<title>in.torma — Studio Desain & Cetak</title>`, render browser 1296px tanpa overflow (`scrollWidth === clientWidth === 1296`), 0 console error.
- CSS produksi `assets/index-Drl12TQl.css` (133.819 byte) identik dengan build lokal dan memuat `link-underline-tight`.
- Chunk `assets/AdminShell-BgU8oFKv.js` (28.072 byte, ukuran sama dengan build lokal `AdminShell-8yGDdqP9.js`) memuat `intorma-admin-nav-groups`, "Cari halaman atau alat", dan seluruh nama grup; bundle utama memuat `intorma-customer-nav-groups`, "Belanja & hitung", "Pesanan & bantuan".
- `/admin` tanpa sesi mengarah ke `/admin/login` (HTTP 200, `<h1>Masuk Admin</h1>`), 0 console error.
- Aset utama produksi `assets/index-CNZXbTwr.js` (636.808 byte) berbeda hash dari build lokal (`index-IvC50wXQ.js`) karena pipeline build Vercel; ukuran setara dan fitur baru terverifikasi ada di chunk terkait.

---

## Putaran: perbaikan logika pilihan divisi saat login admin

### Masalah

Memilih divisi **Produksi** (atau divisi lain selain Owner) di halaman login lalu masuk dengan akun admin lama (`roles: ["OWNER"]`) membuat aplikasi diam-diam mengarahkan ke `/admin/pemilik` dengan workspace `OWNER`. Penyebabnya: `AdminLoginPage` hanya menghormati pilihan bila `roles.includes(selectedRole)`, lalu jatuh ke `roles[0]` untuk akun satu role; `getEffectiveWorkspaceRole` juga menolak workspace aktif yang tidak ada di daftar role server, sehingga pilihan divisi tidak pernah berlaku untuk akun OWNER.

### Berubah

- `src/lib/workspace-session.ts`:
  - `getAllowedWorkspaceRoles(serverRoles?)`: OWNER di server boleh membuka semua workspace divisi (workspace = lensa menu; izin data tetap dari role server dan penjaga API). Role lain hanya workspace miliknya; tanpa role server tetap fallback `OWNER` (kompatibilitas).
  - `getEffectiveWorkspaceRole`: memakai daftar workspace yang diizinkan, sehingga OWNER dengan workspace aktif `PRODUCTION` benar-benar mendapat role efektif `PRODUCTION`; role lain tetap tidak bisa naik jadi `OWNER` lewat localStorage.
  - `resolveLoginWorkspace(selectedRole, rawServerRoles)`: fungsi murni penentu tujuan setelah login — `enter` (divisi cocok), `choose` (`/workspace` untuk multi-role tanpa pilihan), atau `denied` (divisi tidak dimiliki; membawa daftar role yang tersedia).
- `src/pages/admin/AdminLoginPage.tsx`: memakai `resolveLoginWorkspace`; cabang `denied` menampilkan pesan jelas ("Akun ini tidak memiliki akses ke workspace ... Divisi yang tersedia untuk akun ini: ...") dan **tidak** menyimpan token, tidak redirect diam-diam. Token baru disimpan setelah divisi lolos. Jalur compat server lama (tanpa `roles`) menghormati divisi yang dipilih.
- `src/pages/WorkspaceSelectorPage.tsx`: menyegarkan role dari `/api/admin/me` saat halaman dibuka (tidak hanya percaya cache localStorage), lalu menampilkan workspace yang diizinkan; teks catatan diperbarui (Owner bisa semua workspace, role lain terbatas, izin data tetap server).
- Tes baru: `src/lib/workspace-session.test.ts` (5 tes) dan `src/lib/workspace-login-guard.test.ts` (2 tes). `api/index.js` diregenerasi lewat `npm run build` (metadata build).

### Dijalankan

- `npm run lint` -> exit 0.
- `npm test` -> **948 lulus, 0 gagal** (sebelumnya 941; +7 tes baru).
- `npm run build` -> exit 0 (`dist/` + `api/index.js`).
- Browser lokal (Chromium, dev server `localhost:3300`, mode local-json, akun env `roles: ["OWNER"]`):
  - **Reproduksi sebelum perbaikan:** pilih chip "Produksi", isi password admin, submit -> URL `/admin/pemilik`, `<h1>Ruang Pemilik</h1>`, `localStorage['intorma-admin-workspace'] = "OWNER"`, `intorma-admin-roles = ["OWNER"]`.
  - **Sesudah perbaikan:** pilih "Produksi" + password yang sama -> URL `/admin`, `<h1>Pesanan & Produksi</h1>`, workspace `PRODUCTION`, `roles` tetap `["OWNER"]`; judul tombol peran "Ganti workspace (sekarang: Produksi)"; menu sidebar terfilter menjadi Pesanan, Inventaris, Pesan pelanggan, Operasional (Notifikasi); `scrollWidth === clientWidth` (800).
  - `/workspace`: menampilkan 5 kartu workspace untuk OWNER dengan kartu Produksi bertanda "Aktif"; `intorma-admin-roles` tetap `["OWNER"]`.
  - **Simulasi penolakan** (respons `/api/admin/login` distub di halaman berisi `roles: ["PRODUCTION"]`, pilih chip "Owner / Pemilik"): tetap di `/admin/login`, pesan tampil "Akun ini tidak memiliki akses ke workspace Owner / Pemilik. Divisi yang tersedia untuk akun ini: Produksi.", form password tetap tampil, token/workspace/roles tidak tersimpan.
  - Console browser: tidak ada error aplikasi; hanya pesan WebSocket HMR Vite saat halaman dev masuk back-forward cache.
- Uji mutasi (lewat `scripts/recovery/run-mutation.mjs`, spesifikasi di folder temp luar repo, pulih otomatis, hash 3 berkas sumber sebelum/sesudah identik):
  - M101 OWNER kembali hanya boleh workspace OWNER (`[...ROLE_KEYS]` -> `['OWNER']`) -> `workspace-session.test.ts` gagal (menggigit).
  - M102 divisi yang tidak dimiliki dialihkan diam-diam ke role pertama, bukan `denied` -> `workspace-session.test.ts` gagal (menggigit).
  - M103 `getEffectiveWorkspaceRole` kembali memeriksa `serverRoles.includes(active)` -> tes workspace OWNER + Produksi gagal (menggigit).
  - M104 pesan penolakan divisi dihapus frasa jelasnya -> `workspace-login-guard.test.ts` gagal (menggigit).
  - M105 selector workspace memakai `getAllowedWorkspaceRoles()` tanpa role segar dari `/api/admin/me` -> `workspace-login-guard.test.ts` gagal (menggigit).
- `node scripts/recovery/restore-mutations.mjs --check` -> "tidak ada sisa mutasi".

### Belum terbukti

- Login dengan akun non-OWNER sungguhan (mis. akun PRODUCTION yang dibuat di Pengaturan) belum diuji langsung di browser/produksi karena butuh kredensial akun tersebut; logikanya ditutup tes murni (`workspace-session.test.ts`) dan simulasi respons server di browser. Penolakan divisi terjadi di klien memakai daftar role dari respons login server; endpoint login sendiri tidak menerima field divisi, dan penjaga izin tetap di server untuk setiap API.
- Konsol dev menampilkan pesan WebSocket HMR saat navigasi halaman masuk back-forward cache; bukan error aplikasi produksi, tetapi belum diuji di tab produksi baru setelah deploy.
- Belum diuji di Safari/Firefox atau perangkat fisik.
- Deploy produksi (commit di `/api/health`, aset/chunk baru) dicatat di addendum setelah verifikasi.

### Addendum: bukti deploy produksi `0f249469`

- Setelah push `3b812db` lalu `0f24946`, `GET https://in-torma.vercel.app/api/health` (tanpa cache) mengembalikan `ok:true`, `db:"postgres"`, `gateways.midtrans:true`, `gateways.wa:true`, `gateways.drive:true`, `build.commit:"0f249469"`, `build.mode:"production"`, `build.builtAt:"2026-12-22T12:18:05.619Z"`.
- `GET /` -> 200 memuat `assets/index-Dh68yCLw.js` dan `assets/index-Drl12TQl.css`; `GET /admin/login` -> 200.
- Chunk produksi `assets/AdminLoginPage-gh9pZ3_0.js` (6.804 byte) memuat pesan penolakan baru (`tidak memiliki akses ke workspace`, `Divisi yang tersedia untuk akun ini`); `assets/WorkspaceSelectorPage-Dpb7ETDp.js` (3.642 byte) memuat catatan baru (`Owner dapat membuka semua workspace divisi`) dan pemanggilan `adminMe`.
- Verifikasi browser produksi (GET-only, tanpa kredensial produksi): awalnya service worker lama masih menyajikan app shell lama `assets/index-CNZXbTwr.js` walau URL memakai `?cb=`; setelah cache/SW dibersihkan di tab uji, halaman memuat `assets/index-Dh68yCLw.js`. Simulasi respons `/api/admin/login` distub di klien (`roles:["OWNER"]`, tanpa POST ke server produksi), pilih chip "Produksi" lalu submit -> URL `/admin`, `<h1>Pesanan & Produksi</h1>`, `localStorage['intorma-admin-workspace'] = "PRODUCTION"`, `intorma-admin-roles = ["OWNER"]`, judul tombol peran "Ganti workspace (sekarang: Produksi)", sidebar terfilter (Pesanan, Inventaris, Pesan pelanggan, Operasional/Notifikasi); `scrollWidth === clientWidth` (800). Semua permintaan lanjutan diblokir di stub (503) agar tidak ada data produksi tersentuh; konsol menampilkan dua 401 dari token uji palsu.
- Belum terbukti di produksi: login nyata dengan akun non-OWNER (butuh kredensial), pengujian Safari/Firefox/perangkat fisik, dan perilaku service worker terhadap tab pengguna lama - tab yang sudah terpasang SW sebelumnya bisa tetap memuat app shell lama sampai reload kedua/cache dibersihkan; tidak diubah pada putaran ini.

---

## Putaran: SPK Cerdas - triage risiko, aksi cerdas, dan riwayat tahap server

### Tujuan

Membuat sistem SPK di Studio & SPK lebih cerdas dan dapat diaudit tanpa menambah ketergantungan AI eksternal: mesin aturan deterministik murni untuk menilai risiko SPK, merekomendasikan aksi berikutnya, memilih desainer paling longgar, dan mencatat riwayat perpindahan tahap desain di server. URL, alur pesanan/pembayaran, tema gelap default, dan kontrak API lama tidak diubah.

### Berubah

- `src/lib/spk-intelligence.ts` (baru, murni tanpa I/O): mesin SPK Cerdas deterministik.
  - `faktorRisikoSpk` / `nilaiRisikoSpk`: skor 0-100 dari tenggat (terlambat/mepet), tahap desain (revisi, menunggu verifikasi), proof, pembayaran belum terkonfirmasi, QC rework berulang, file follow-up, tanpa PIC, prioritas urgent, dan tanpa tenggat; ambang `kritis >= 70`, `waspada >= 40`, `aman` di bawahnya.
  - `pembayaranTerkonfirmasi` menerima `paid === true` atau `payment_status === 'approved'`; `sisaJamSpk`, `kekuranganDasarSpk`, `kekuranganSpk`, `langkahSpk` (checklist SPK).
  - `cekGerbangTahapSpk`: blocker (mis. desainer/folder kosong) dan peringatan pre-flight/proof/pembayaran sebelum tahap `siap`.
  - `rekomendasiAksiSpk`: aksi berikutnya sesuai tahap, proof, pembayaran, QC, dan lapangan.
  - `hitungBebanDesainer` + `rekomendasiDesainer`: memilih desainer dengan beban paling longgar dari order aktif (revisi dan keterlambatan diberi bobot), mengecualikan order target.
  - `analisisSpk`, `analisisAntreanSpk` (pengurutan risiko + ringkasan antrean), dan checklist langkah SPK.
- `src/lib/types.ts`: tipe `SpkHistoryEvent` (`at`, `actor`, `from`, `to`, `note`) dan field wajib `history` pada `OrderWorkflow`.
- `src/lib/workflow.ts`: riwayat tahap milik server.
  - `normalizeHistory` membuang entri rusak, memberi default aktor `admin`, membatasi panjang aktor/catatan, dan memotong ke `SPK_HISTORY_MAX = 40`; workflow lama dinormalisasi dengan `history: []`.
  - `sanitizeWorkflowPatch` **mengabaikan** `history` kiriman klien dan menambahkan event hanya saat `design_stage` benar-benar berubah, memakai aktor + waktu server + catatan; kedua endpoint `PATCH /api/admin/orders/:code` dan `PATCH /api/admin/orders/:code/design` sudah meneruskan `auth.actor`.
  - `spkText` diperluas dengan Prioritas, status Bayar, Spesifikasi, File, dan bagian `RIWAYAT TAHAP` (10 event terakhir).
- `src/pages/admin/AdminStudioPage.tsx`: pusat komando "SPK Cerdas" (6 statistik ringkasan: kritis, waspada, terlambat, mepet <=72 jam, tanpa PIC, siap produksi), daftar prioritas penanganan (4 teratas), pil risiko + saran cerdas di kartu SPK, aksi utama cerdas (`Tugaskan <nama>` / aksi tahap) dengan tombol tahap lama tetap tersedia sebagai fallback, pengurutan default `Urut: Cerdas` dengan opsi `Urut: Tahap`, chip beban desainer, dan bagian "Analisis SPK Cerdas" di drawer detail (faktor risiko, checklist SPK, aksi cepat). Perbaikan responsif: grid daftar kartu memakai `grid-cols-1` (bukan track auto min-content) + `min-w-0` pada artikel + `min-h-11` pada tombol prioritas.
- `src/components/ui/WorkflowPanel.tsx`: kotak "Saran cerdas", peringatan/blocker gerbang tahap, bagian "Riwayat tahap" (dari -> ke, aktor, waktu, catatan), dan sinkronisasi form saat `order.workflow?.updated_at` berubah dari luar panel (mis. aksi cepat Studio).
- Tes baru: `src/lib/spk-intelligence.test.ts` (11 tes), `src/lib/spk-ui.test.ts` (4 tes), 3 tes tambahan di `src/lib/workflow.test.ts`, dan 1 tes integrasi di `server/routes/api.integration.test.ts` (kedua endpoint mencatat riwayat dengan aktor sesi, riwayat palsu klien diabaikan, patch non-tahap tidak menambah event, data tersimpan di dashboard). `src/lib/customer-projection.test.ts` menyesuaikan literal workflow dengan `history: []`. Total tes naik 19 (948 -> 967). `api/index.js` diregenerasi lewat `npm run build`.

### Dijalankan

- `npm run lint` -> exit 0.
- `npm test` -> **967 lulus, 0 gagal** (948 + 19 tes baru).
- `npm run build` -> exit 0 (`dist/` + `api/index.js`).
- Browser lokal (Chromium, dev server `localhost:3311` dengan salinan data lokal terisolasi di folder temp, `ADMIN_PASSWORD` lokal; bukan data produksi):
  - `/admin/studio` merender panel SPK Cerdas, ringkasan risiko rata-rata 42/100, 3 kartu SPK, urutan cerdas, aksi cerdas, dan chip beban desainer.
  - Drawer detail menampilkan "Analisis SPK Cerdas" (faktor risiko, checklist SPK, tombol aksi) dan tombol "Kirim ulang hasil revisi" berhasil memindahkan `INT-291126003` dari **Revisi desain** ke **Menunggu verifikasi**; toast muncul, panel workflow ikut tersinkron (tahap menjadi "Menunggu verifikasi", saran berubah menjadi "Verifikasi & siap produksi"), dan bagian "Riwayat tahap" menampilkan event `Revisi desain -> Menunggu verifikasi` dengan aktor `admin (env)`, waktu, dan catatan `Geser margin QR 5 mm dan kirim proof v2.`
  - Overflow kartu SPK: **sebelum perbaikan** diukur 320px `scrollWidth 426` vs `clientWidth 320` (overflow 106) dan 390px `scrollWidth 426` vs `clientWidth 390` (overflow 36) akibat track grid auto = min-content artikel 397px. **Sesudah perbaikan**: 320/390/768/1280 px `scrollWidth === clientWidth`, drawer detail `scrollWidth === clientWidth` di 320/390 px.
  - Konsol browser: 0 error aplikasi. Pesan error WebSocket HMR Vite muncul karena port HMR 24678 bentrok dengan dev server lain di mesin yang sama; tidak ada di build produksi.
- Uji mutasi (semua lewat `scripts/recovery/run-mutation.mjs`, spesifikasi JSON di folder temp luar repo, tiap mutasi dipulihkan otomatis dan dicatat `pulih: ...`; `git status` bersih dan `restore-mutations.mjs --check` bersih sebelum/sesudah):
  - M106 faktor terlambat tidak pernah aktif (`sisa < 0` -> `sisa < -1e9`) -> `spk-intelligence.test.ts` gagal (menggigit, 2 gagal).
  - M107 ambang kritis dinaikkan di atas 100 -> gagal (2 gagal).
  - M108 pembayaran `approved` diabaikan bila `paid=false` -> gagal (1 gagal).
  - M109 gerbang siap tidak memblokir folder kerja kosong -> gagal (2 gagal).
  - M110 proof `menunggu` tidak lagi diprioritaskan -> gagal (1 gagal).
  - M111 skor beban desainer mengabaikan bobot revisi/terlambat -> gagal (1 gagal).
  - M112 rekomendasi desainer ikut menghitung order target -> gagal (1 gagal).
  - M113 antrean diurutkan risiko terendah lebih dulu -> gagal (1 gagal).
  - M114 data dasar tanpa brief tidak dilaporkan -> gagal (1 gagal).
  - M115 riwayat tahap tidak dicatat saat tahap berubah -> `workflow.test.ts` gagal (2 gagal).
  - M116 `sanitizeWorkflowPatch` memakai patch klien sebagai workflow sebelumnya (riwayat bisa dipalsukan) -> gagal (3 gagal).
  - M117 batas 40 riwayat dihapus -> gagal (1 gagal).
  - M118 SPK teks tidak lagi memuat riwayat tahap -> gagal (1 gagal).
  - M119 form WorkflowPanel tidak sinkron saat workflow diubah dari luar -> `spk-ui.test.ts` gagal (1 gagal).
  - M120 urutan cerdas tidak lagi memakai skor risiko -> `spk-ui.test.ts` gagal (1 gagal).
  - M121 endpoint desain mencatat aktor tetap `admin` -> `api.integration.test.ts` gagal (1 gagal, 18 lulus).
  - M122 grid kartu SPK kembali tanpa `grid-cols-1` -> `spk-ui.test.ts` gagal (1 gagal, 3 lulus).
  - Semua mutasi diverifikasi menggigit lewat tes, bukan error sintaks/runtime.
- Setelah pemulihan mutasi, seluruh gerbang dijalankan ulang: `npm run lint` exit 0, `npm test` 967/0, `npm run build` exit 0.

### Belum terbukti

- Mesin SPK Cerdas adalah **aturan heuristik deterministik**, bukan model AI/ML yang dilatih data; bobot risiko (mis. tenggat 24 jam = 24, revisi = 18) belum divalidasi terhadap data historis produksi atau keputusan operator nyata.
- Browser baru diuji di Chromium lokal dengan data salinan local-json (bukan Postgres/Neon produksi); belum diuji di Safari/Firefox, HP fisik, atau pembaca layar. Pengukuran responsif memakai iframe Chromium, bukan viewport perangkat nyata.
- Aksi cepat yang ditulis di browser hanya menyentuh salinan data lokal sementara; belum ada pembuktian alur yang sama di produksi (verifikasi produksi tetap GET-only).
- Sinkronisasi dua admin yang mengubah SPK bersamaan belum diuji sebagai uji balapan nyata; riwayat mengandalkan baca-ubah-tulis workflow yang sudah ada.
- Belum ada notifikasi push/WA otomatis dari saran cerdas; saran hanya tampil di UI.
- Push ke `main` dan bukti deploy produksi (commit di `/api/health`, aset HTML/chunk) dicatat di addendum setelah verifikasi.

### Addendum: bukti deploy produksi `935ca5e8`

- Commit fitur `935ca5e` di-push ke `origin/main` (setelah `git fetch origin main`, `HEAD` di depan 3 commit dan tidak tertinggal). Vercel auto-deploy dari `main`.
- `GET https://in-torma.vercel.app/api/health?cb=...` (tanpa cache, GET-only) mengembalikan `ok:true`, `db:"postgres"`, `gateways.midtrans:true`, `gateways.wa:true`, `gateways.drive:true`, `build.commit:"935ca5e8"`, `build.builtAt:"2026-12-22T13:03:29.095Z"`, `build.mode:"production"`, `node:"v26.15.1"`.
- `GET /` -> HTTP 200, `<title>in.torma - Studio Desain &amp; Cetak</title>`, memuat `assets/index-BeCfeLwS.js` (637.842 byte) dan `assets/index-DiwjGa3V.css` (133.905 byte; hash CSS sama dengan build lokal, memuat `.grid-cols-1`, `.min-w-0`, `.min-h-11`).
- `GET /admin/login` -> HTTP 200; `GET /admin` -> HTTP 200 (cangkang SPA).
- Chunk produksi `assets/AdminStudioPage-CCxNulQ8.js` (27.018 byte) memuat fitur baru: `SPK Cerdas`, `Prioritas penanganan`, `Analisis SPK Cerdas`, `Urut: Cerdas`, `Tugaskan `, dan kelas `grid-cols-1 gap-3`. Chunk `assets/WorkflowPanel-mQ7jOkGf.js` (28.671 byte) memuat `Saran cerdas`, `Riwayat tahap`, `Riwayat tahap SPK`, `Belum ada perubahan tahap`, dan pesan gerbang `Folder kerja wajib diisi sebelum verifikasi.`
- Semua verifikasi produksi di atas hanya memakai `GET`; tidak ada pesanan, pembayaran, atau data produksi yang ditulis. Render interaktif Studio di produksi dengan sesi admin nyata belum dilakukan (butuh kredensial produksi); bukti interaksi berasal dari browser lokal dengan salinan data.
- Setelah addendum ini di-commit dan di-push, `GET /api/health` diverifikasi ulang agar commit dokumentasi juga terkonfirmasi ter-deploy.

---

## Putaran: Mesin SPK terpadu - proyeksi tahap kanonik dan penegakan gerbang di server

### Tujuan

Menyatukan potongan mesin SPK yang selama ini terpisah dan sebagian tidak terpakai (`spk-state-machine.ts`, `spk-intelligence.ts`, `workflow.ts`, `qc.ts`) menjadi satu mesin deterministik `src/lib/spk-engine.ts`, lalu memakai fungsi yang SAMA di UI dan server agar definisi "boleh lanjut" tidak bisa saling bertentangan. Sekaligus menutup tiga celah penegakan yang ditemukan saat pemetaan: endpoint produksi bisa memindahkan status tanpa cek transisi/pembayaran, endpoint QC bisa membuka ulang QC pesanan selesai, dan audit `ORDER_STATUS_CHANGED` dicatat sebelum validasi selesai (audit palsu saat request ditolak).

### Berubah

- `src/lib/spk-engine.ts` (baru, murni tanpa I/O): mesin SPK terpadu.
  - `proyeksiTahapSpk(order)`: satu tahap kanonik dari data nyata (status, tahap desain + kunci verifikasi, pembayaran, checklist produksi, QC) dengan label dan progres (`SPK_STAGE_LABEL`, `SPK_STAGE_PROGRESS`).
  - `gerbangSpk(order, { proofStatus })`: lima gerbang (`pembayaran | desain | proof | qc | lapangan`) yang memakai aturan penegakan server (`workflowCompletionBlocker`, `qcCompletionBlocker`, status proof).
  - `blokirMulaiProduksi` (aturan uang), `blokirPenyelesaianSpk` (proof -> workflow -> QC), `blokirPerubahanQc` (pesanan selesai hanya boleh diubah ke lolos/tidak wajib).
  - `susunItemMesinSpk`, `evaluasiSpk`, `evaluasiAntreanSpk`: item per pesanan (tahap, transisi sah dari state machine, gerbang, blocker, peringatan pre-flight, aksi cerdas, risiko) dan ringkasan antrean per tahap (`terblokir`, `siapProduksi`).
- `server/routes/admin.ts`:
  - `PATCH /api/admin/orders/:code`: gerbang pembayaran dan gerbang penyelesaian memakai `blokirMulaiProduksi`/`blokirPenyelesaianSpk` dengan nilai body efektif (simpan satu-kali tetap sah); audit `ORDER_STATUS_CHANGED` dipindah ke SETELAH update berhasil; field diagnostik lama (`designStage`, `qcStatus`) dipertahankan.
  - `PATCH /api/admin/orders/:code/production`: perubahan status kini melewati `canTransition` dan gerbang pembayaran `blokirMulaiProduksi` (sebelumnya pintu belakang tanpa cek).
  - `PATCH /api/admin/orders/:code/qc`: memakai `blokirPerubahanQc` sehingga QC pesanan selesai tidak bisa dibuka ulang dari endpoint ini.
  - Aksi massal `selesai`/produksi memakai `blokirPenyelesaianSpk`/`blokirMulaiProduksi` dengan format pesan lama (`Pesanan <kode>: ...`).
  - `GET /api/admin/spk/engine` (baru, `verifyAdminHeader`): mengembalikan `evaluasiAntreanSpk(orders, { proofStatusByCode })` - antrean aktif terurut risiko lengkap dengan tahap kanonik, gerbang, blocker, dan ringkasan.
- `src/pages/admin/AdminStudioPage.tsx`: peta `mesinByCode` + blok "Tahap SPK" (label, progres bar ARIA, gerbang pertama yang gagal) di setiap kartu SPK, dan bagian "Mesin SPK" di drawer detail (progres, lima gerbang lolos/gagal, transisi sah, peringatan).
- `src/components/ui/WorkflowPanel.tsx`: blok "Tahap SPK" kanonik (label, progres, chip lima gerbang, blocker pertama) di atas pemilih tahap desain.
- Tes baru: `src/lib/spk-engine.test.ts` (7 tes: proyeksi tahap, lima gerbang, blokir*, transisi dari state machine, evaluasi satuan, evaluasi antrean) dan 1 tes source-guard di `src/lib/spk-ui.test.ts`; 5 tes integrasi baru di `server/routes/api.integration.test.ts` (endpoint produksi menegakkan transisi + pembayaran, endpoint QC menolak buka ulang pesanan selesai, `GET /api/admin/spk/engine` 401 tanpa sesi lalu proyeksi tahap/gerbang/proof sebelum dan sesudah kerja, audit transisi tidak palsu saat ditolak dan tercatat saat sukses, aksi massal `selesai` menolak proof yang belum disetujui). Total tes naik 13 (967 -> 980). `api/index.js` diregenerasi lewat `npm run build`.

### Dijalankan

- `npm run lint` -> exit 0.
- `npm test` -> **980 lulus, 0 gagal** (967 + 13 tes baru).
- `npm run build` -> exit 0 (`dist/` + `api/index.js`).
- Uji mutasi M123-M141 (19 mutasi; semua lewat `scripts/recovery/run-mutation.mjs`, spesifikasi JSON di folder temp luar repo, tiap mutasi dipulihkan otomatis di blok yang sama, `restore-mutations.mjs --check` bersih sebelum/sesudah):
  - M123 proyeksi tahap menganggap desain siap tanpa kunci verifikasi -> `spk-engine.test.ts` gagal (menggigit).
  - M124 gerbang proof mengabaikan status revisi pelanggan -> gagal.
  - M125 `blokirMulaiProduksi` selalu meloloskan -> gagal.
  - M126 `blokirPenyelesaianSpk` mengabaikan proof menunggu -> gagal.
  - M127 `blokirPerubahanQc` meloloskan rework pada pesanan selesai -> gagal.
  - M128 checklist selesai tidak memindahkan tahap ke QC -> gagal (2 gagal).
  - M129 ringkasan antrean tidak menghitung siap produksi -> gagal.
  - M130 transisi sah ikut memuat tahap sendiri -> gagal.
  - M131 endpoint produksi tidak memblokir mulai kerja sebelum bayar -> `api.integration.test.ts` gagal (1 gagal, 23 lulus).
  - M132 endpoint produksi tidak menolak transisi tidak sah -> gagal.
  - M133 endpoint QC tidak menolak buka ulang QC pesanan selesai -> gagal.
  - M134 audit `ORDER_STATUS_CHANGED` dicatat sebelum validasi -> gagal.
  - M135 endpoint mesin SPK mengabaikan status proof -> gagal.
  - M136 aksi massal `selesai` mengabaikan gerbang proof -> gagal.
  - M137 transisi status sukses tidak menulis audit -> gagal.
  - M138 kartu Studio tidak memakai label tahap kanonik -> `spk-ui.test.ts` gagal.
  - M139 WorkflowPanel tidak menampilkan blok tahap SPK kanonik -> gagal.
  - M140 simpan satu-kali lunas+produksi memakai status bayar lama -> `api.integration.test.ts` gagal.
  - M141 update satuan `selesai` mengabaikan gerbang proof -> gagal.
  - Semua mutasi diverifikasi menggigit lewat tes, bukan error sintaks/runtime.
- Setelah pemulihan mutasi, seluruh gerbang dijalankan ulang: `npm run lint` exit 0, `npm test` 980/0, `npm run build` exit 0.

### Belum terbukti

- Mesin SPK adalah **aturan deterministik**, bukan model AI/ML terlatih; bobot risiko tetap warisan SPK Cerdas dan belum divalidasi terhadap data historis produksi.
- Proyeksi tahap adalah pemetaan heuristik dari status/tahap desain/checklist/QC yang ada; belum ada kolom tahap SPK tersimpan di database (sengaja aditif nol migrasi), jadi kalau data lama tidak konsisten, proyeksinya mengikuti data apa adanya.
- Endpoint `GET /api/admin/spk/engine` belum dipanggil oleh UI (UI menghitung mesin di klien dari data dashboard yang sama); kontraknya baru diuji lewat integrasi HTTP.
- Uji integrasi memakai store lokal sementara (bukan Postgres/Neon produksi); perilaku sama diharapkan karena logika murni, tetapi tidak dijalankan terhadap data produksi.
- Belum diuji di Safari/Firefox, HP fisik, atau pembaca layar; tata letak baru hanya dijaga tes source-guard, bukan E2E browser.
- Push ke `main` dan bukti deploy produksi (commit di `/api/health`, aset HTML/chunk) dicatat di addendum setelah verifikasi.

### Addendum: bukti deploy produksi `de6a9343`

- Commit fitur `e9335bb` dan commit build `de6a934` (regenerasi `api/index.js`) di-push ke `origin/main` setelah `git fetch origin main` (`922f64c..de6a934`, `PUSH_EXIT=0`). Vercel auto-deploy dari `main`.
- `GET https://in-torma.vercel.app/api/health?cb=...` (tanpa cache, GET-only) mengembalikan `ok:true`, `db:"postgres"`, `build.commit:"de6a9343"`, `build.builtAt:"2026-12-22T14:33:32.781Z"`, `build.mode:"production"`. Commit tersebut adalah keturunan langsung `e9335bb`, jadi fitur mesin SPK ikut ter-deploy.
- `GET /` -> HTTP 200, memuat `assets/index-D88fDV6z.js` dan `assets/index-DiwjGa3V.css`; `GET /admin` dan `GET /admin/login` -> HTTP 200.
- Chunk produksi `assets/AdminStudioPage-jMoovLKt.js` memuat `Tahap SPK`, `Mesin SPK`, `Gerbang SPK`, dan `Transisi sah`; `assets/WorkflowPanel-DDz0MR_h.js` memuat `Tahap SPK kanonik`, `Gerbang SPK`, dan `Tahap SPK`.
- Semua verifikasi produksi hanya memakai `GET`; tidak ada pesanan, pembayaran, atau data produksi yang ditulis. Render interaktif Studio di produksi dengan sesi admin nyata belum dilakukan (butuh kredensial produksi); bukti interaksi tetap dari tes/integrasi lokal.
- Setelah addendum ini di-commit dan di-push, `GET /api/health` diverifikasi ulang agar commit dokumentasi juga terkonfirmasi ter-deploy.

---

## Putaran: tugas rework QC dapat ditelusuri

### Tujuan

Menutup celah QA "QC gagal menghasilkan tugas rework yang bisa ditelusuri". Modul murni `rework.ts` sudah ada sejak sebelumnya tetapi belum terhubung ke `qc.ts`, server, maupun UI. Kini setiap QC masuk `rework` membuat tugas beralasan yang tersimpan di `qc.rework_tasks` (JSONB `orders.qc`, tanpa migrasi DB), QC `lolos` menutup tugas terbuka, kiriman `rework_tasks` dari klien diabaikan, dan panel QC menampilkan daftar tugas beserta status/riwayatnya. Kontrak API lama tetap sama; field baru bersifat aditif.

### Berubah

- `src/lib/types.ts`: `QcRecord.rework_tasks?: TugasRework[]` (opsional agar literal `QcRecord` lama tetap sah).
- `src/lib/rework.ts`:
  - `REWORK_STATUS_LABEL`, batas `REWORK_ALASAN_MAX = 500`, `REWORK_TUGAS_MAX = 20`, `REWORK_RIWAYAT_MAX = 40`.
  - `normalisasiTugasRework(raw, orderCodeFallback)`: menyelamatkan tugas dari JSON lama/rusak, membuang item tanpa id/status/alasan/createdAt yang valid, mengisi kode pesanan cadangan, merapikan riwayat, dan mempertahankan 20 tugas / 40 event riwayat terbaru.
- `src/lib/qc.ts`:
  - `emptyQcRecord` menyertakan `rework_tasks: []`; `normalizeQcRecord` menormalisasi daftar tugas.
  - `sanitizeQcPatch(input, previous, now, orderCode)`: tugas selalu berasal dari data server, bukan `row.rework_tasks` kiriman klien.
  - Saat masuk `rework` dari status non-rework, atau data lama berstatus `rework` tanpa tugas, dibuat tugas lewat `buatRework` dengan id deterministik `rw-<kode>-<rework_count>` (ditambah timestamp bila id bentrok). Menyimpan ulang rework tidak menggandakan tugas dan tidak mengganti alasan aslinya.
  - Saat status `lolos`, semua tugas `open`/`in_progress` ditutup lewat `transisiRework(tugas, 'done', 'QC lolos', at)` sehingga `updatedAt` dan riwayat tercatat.
- `server/routes/admin.ts`: `PATCH /api/admin/orders/:code` dan `PATCH /api/admin/orders/:code/qc` meneruskan `code` sebagai argumen keempat `sanitizeQcPatch`; audit `ORDER_QC_UPDATED` menambah `tugas_rework=<jumlah>` bila ada tugas.
- `src/components/ui/QcPanel.tsx`: blok "Tugas rework" dengan ringkasan `N terbuka · M total` (via `reworkTerbuka`), label status (`REWORK_STATUS_LABEL`), alasan, waktu dibuat/ditutup, dan jumlah riwayat.
- `src/pages/admin/AdminOrdersPage.tsx`: `QcPanel` di drawer memakai key `qc-<kode>` agar tidak bentrok dengan `OrderProofPanel` bersaudara yang juga memakai `key={activeOrder.code}` (menghilangkan peringatan React duplicate key yang ditemukan saat verifikasi browser).
- Tes: `src/lib/qc.test.ts` (+4 tes), `src/lib/rework.test.ts` (+3 tes), `src/lib/qc-rework-ui.test.ts` (baru, 3 tes source-guard: QcPanel menampilkan tugas, key unik panel QC vs proof, penerusan kode pesanan di kedua endpoint), `server/routes/api.integration.test.ts` (+1 tes integrasi HTTP untuk kedua endpoint, penolakan tugas palsu, siklus rework kedua, dashboard, dan audit). Total tes 980 -> 991. `api/index.js` diregenerasi lewat `npm run build`.

### Dijalankan

- `npm run lint` -> exit 0.
- `npm test` -> **991 lulus, 0 gagal** (980 + 11 tes baru).
- `npm run build` -> exit 0 (`dist/` + `api/index.js`).
- Browser lokal (Chromium/CDP, dev server `localhost:3313` dengan salinan data lokal terisolasi di folder temp dan `ADMIN_PASSWORD` lokal; bukan data produksi):
  - Membuat pesanan uji `INT-231226001`, lalu lewat endpoint QC: rework ("Warna aksen bergeser dari brief") -> lolos -> rework kedua ("Tepi potong masih kasar").
  - Drawer pesanan menampilkan blok **Tugas rework** dengan ringkasan `1 terbuka · 2 total`, Rework #2 berstatus Terbuka beralasan "Tepi potong masih kasar" (1 riwayat), dan Rework #1 berstatus Selesai beralasan "Warna aksen bergeser dari brief" (2 riwayat, ditutup).
  - Overflow halaman: 320 px `scrollWidth === clientWidth === 320`, 390 px `390`, 768 px `768`, 1280 px `1280`; blok panel selebar 253/323/429/429 px.
  - Konsol: sebelum perbaikan key muncul `Encountered two children with the same key, INT-231226001` (dari `OrderProofPanel` dan `QcPanel` bersaudara ber-key sama); sesudah `QcPanel` memakai key `qc-<kode>` konsol bersih (0 error).
- Uji mutasi M142-M157 (16 mutasi; semua lewat `scripts/recovery/run-mutation.mjs`, spesifikasi JSON di folder temp luar repo, tiap mutasi dipulihkan otomatis di blok yang sama, `restore-mutations.mjs --check` bersih sebelum/sesudah):
  - M142 batas 20 tugas dihapus dari normalisasi -> `rework.test.ts` gagal (menggigit).
  - M143 batas 40 event riwayat dihapus -> `rework.test.ts` gagal (menggigit).
  - M144 label status `done` diubah menjadi teks mentah -> `rework.test.ts` gagal (menggigit).
  - M145 QC gagal tidak membuat tugas rework (`if (false)`) -> `qc.test.ts` gagal (menggigit).
  - M146 menyimpan ulang rework menggandakan tugas (`if (true)`) -> `qc.test.ts` gagal (menggigit).
  - M147 QC `lolos` tidak menutup tugas terbuka -> `qc.test.ts` gagal (menggigit).
  - M148 catatan penutupan diubah dari `QC lolos` -> `qc.test.ts` gagal (menggigit).
  - M149 normalisasi QC mengosongkan `rework_tasks` -> `qc.test.ts` gagal (menggigit).
  - M150 sanitizer memakai `rework_tasks` kiriman klien -> `qc.test.ts` gagal (menggigit).
  - M151 tugas dibuat dengan `orderCode` salah (`SALAH`) -> `qc.test.ts` gagal (menggigit).
  - M152 endpoint `/qc` tidak meneruskan kode pesanan -> `api.integration.test.ts` gagal (menggigit).
  - M153 endpoint `PATCH /api/admin/orders/:code` tidak meneruskan kode pesanan -> `api.integration.test.ts` gagal (menggigit).
  - M154 audit QC tidak lagi mencatat jumlah tugas -> `api.integration.test.ts` gagal (menggigit).
  - M155 judul `Tugas rework` diubah -> `qc-rework-ui.test.ts` gagal (menggigit).
  - M156 semua tugas dihitung terbuka -> `qc-rework-ui.test.ts` gagal (menggigit).
  - M157 panel menampilkan id alih-alih alasan tugas -> `qc-rework-ui.test.ts` gagal (menggigit).
  - M158 `QcPanel` kembali memakai `key={activeOrder.code}` (sama dengan `OrderProofPanel`) -> `qc-rework-ui.test.ts` gagal (menggigit).
  - Semua mutasi diverifikasi menggigit lewat tes, bukan error sintaks/runtime.
- Setelah pemulihan mutasi, seluruh gerbang dijalankan ulang: `npm run lint` exit 0, `npm test` 991/0, `npm run build` exit 0. Perubahan metadata `api/index.js` hasil build dicatat di commit build terpisah (`3f91e6e`).

### Belum terbukti

- Render `QcPanel` sudah dilihat di Chromium lokal (4 lebar, konsol bersih), tetapi belum diuji di Safari/Firefox, HP fisik, atau pembaca layar.
- Uji integrasi HTTP dan browser lokal memakai store JSON lokal sementara (bukan Postgres/Neon produksi); tidak ada verifikasi admin interaktif di produksi (verifikasi produksi tetap GET-only).
- Data lama berstatus `rework` tanpa tugas baru dibuatkan tugas saat disimpan ulang lewat endpoint; tidak ada backfill massal untuk data tersimpan yang belum pernah disentuh.
- Status `tidak_wajib` tidak menutup tugas rework terbuka (hanya `lolos` yang menutup); belum ada aksi manual di UI untuk mengubah status tugas menjadi `in_progress`/`cancelled`/`done` di luar transisi QC.
- Tugas disimpan di JSONB `orders.qc` tanpa tabel/indeks khusus; belum ada laporan lintas pesanan untuk tugas rework.
- Push ke `main` dan bukti deploy produksi (commit di `/api/health`, aset HTML/chunk) dicatat di addendum setelah verifikasi.

### Addendum: bukti deploy produksi `3f91e6e9`

- Commit fitur `65e9f3a` (`feat(qc)`), build `b0aeaaa`, `3edbee6`, perbaikan key `6c2f490`, build `bf3eb23`, dan `3f91e6e` di-push ke `origin/main`; remote `main` di `3f91e6e9cff96f584ae3e353cc5547bc6fba5820`. Push pertama sempat menunggu dialog Git Credential Manager "Select an account"; akun `BEEYOGS` (pemilik repo) dipilih lewat UI Automation, lalu push selesai.
- `GET https://in-torma.vercel.app/api/health?cb=...` (tanpa cache, GET-only) mengembalikan `ok:true`, `db:"postgres"`, `gateways.midtrans:true`, `gateways.wa:true`, `gateways.drive:true`, `build.commit:"3f91e6e9"`, `build.builtAt:"2026-12-23T11:18:46.271Z"`, `build.mode:"production"`, `node:"v26.15.1"`.
- `GET /` -> HTTP 200, `<title>in.torma — Studio Desain &amp; Cetak</title>`, memuat `assets/index-D2X7shzw.js` (639.184 byte) dan `assets/index-DiwjGa3V.css`; `GET /admin` dan `GET /admin/login` -> HTTP 200.
- Chunk produksi `assets/AdminOrdersPage-ChNE0kYi.js` (90.824 byte) memuat fitur baru: string `Tugas rework`, label `Terbuka`/`Dikerjakan`/`Dibatalkan`, teks `terbuka · total`, penanda key `qc-`, dan teks penutupan `QC lolos`.
- Semua verifikasi produksi hanya memakai `GET`; tidak ada pesanan, pembayaran, atau data produksi yang ditulis. Render/interaksi admin QC di produksi dengan sesi nyata belum dilakukan (butuh kredensial produksi); bukti interaksi berasal dari Chromium lokal dengan salinan data.
- Setelah addendum ini di-commit dan di-push, `GET /api/health` diverifikasi ulang agar commit dokumentasi juga terkonfirmasi ter-deploy.

---

## Putaran: papan produksi memakai urutan prioritas dan hitungan terlambat

### Tujuan

Menghubungkan modul murni `src/lib/papan-produksi.ts` yang sebelumnya belum dipakai ke papan produksi di `AdminOrdersPage.tsx`. Papan kini mengurutkan kartu secara deterministik (prioritas -> tenggat -> tanggal dibuat -> kode -> urutan asli), menampilkan hitungan terlambat per kolom, serta badge `Urgent` dan label tenggat dari `deadlineBadgeInfo`. Tidak ada URL, kontrak API, maupun alur pesanan/pembayaran yang diubah.

### Berubah

- `src/lib/papan-produksi.ts`:
  - `itemPapanDariOrder(order)` memetakan `Order` ke item papan: `stage = status`, prioritas `urgent` atau `normal`, `dueAt = deadline_at ?? null`, dan `createdAt`.
  - `waktuMs` mengembalikan `Number.POSITIVE_INFINITY` untuk tanggal kosong/rusak sehingga tanggal tersebut diurutkan paling akhir, bukan menghasilkan `NaN` yang merusak urutan.
  - `urutkanPapan` tie-break dengan kode lalu indeks asli; `kelompokkanPerTahap` mengurutkan tiap tahap memakai aturan yang sama.
  - `STATUS_TUNTAS` (`done`, `cancelled`, `selesai`, `batal`) dikecualikan dari `hitungTerlambat`, begitu pula tanggal kosong/rusak.
- `src/pages/admin/AdminOrdersPage.tsx`:
  - Memo `papanProduksi` membangun item dengan `itemPapanDariOrder`, mengelompokkan dengan `kelompokkanPerTahap` untuk tiap `BOARD_STAGES`, dan menghitung `hitungTerlambat(stageItems, now)` per tahap.
  - Kolom papan memakai `papanProduksi.columns[colStatus]` (bukan filter mentah `filteredOrders.filter`), header menampilkan chip `${colTerlambat} terlambat` bila lebih dari 0 dengan warna `bg-[var(--danger)]/10 text-[var(--danger-fg)]`.
  - Kartu menampilkan badge `Urgent` (`bg-[var(--danger)] text-[var(--on-accent)]`) dan label tenggat `sla.label` dengan warna sesuai tone `deadlineBadgeInfo`.
- Tes: +5 tes unit di `src/lib/papan-produksi.test.ts` (total 10 tes di berkas itu) dan +2 tes source-guard baru di `src/lib/papan-produksi-ui.test.ts`; total tes 991 -> 998.

### Dijalankan

- `node scripts/recovery/restore-mutations.mjs --check` -> `tidak ada sisa mutasi.` sebelum dan sesudah uji mutasi.
- `npm run lint` -> exit 0.
- `npm test` -> **998 lulus, 0 gagal** (sebelumnya 991; +7 tes).
- `npm run build` -> exit 0 (`dist/` + `api/index.js`). Setelah commit fitur `9a6524f`, `api/index.js` diregenerasi dan metadata build mencatat `9a6524f2` di commit `ecb91a9`; setelah mutasi dan verifikasi browser, build dijalankan ulang sehingga metadata mencatat `ecb91a99` di commit `9d4bd53`.
- Uji mutasi M159-M169 (11 mutasi; semua lewat `scripts/recovery/run-mutation.mjs`, spesifikasi JSON di folder temp luar repo, tiap mutasi dipulihkan otomatis di blok yang sama, `restore-mutations.mjs --check` bersih sebelum/sesudah):
  - M159 `itemPapanDariOrder` membuang prioritas urgent -> `papan-produksi.test.ts` gagal (menggigit).
  - M160 bobot prioritas diabaikan saat mengurutkan -> gagal (menggigit).
  - M161 tanggal rusak mengembalikan `NaN` alih-alih paling akhir -> gagal (menggigit).
  - M162 tie-break kode dihapus dari urutan papan -> gagal (menggigit).
  - M163 status `selesai`/`batal` kembali dihitung terlambat -> gagal (menggigit).
  - M164 `hitungTerlambat` tidak mengecualikan status tuntas -> gagal (menggigit).
  - M165 `kelompokkanPerTahap` tidak mengurutkan tiap tahap -> gagal (menggigit).
  - M166 papan kembali memfilter mentah tanpa urutan modul -> `papan-produksi-ui.test.ts` gagal (menggigit).
  - M167 hitungan terlambat per kolom tidak lagi memakai modul -> gagal (menggigit).
  - M168 kartu papan tidak lagi memakai `deadlineBadgeInfo` -> gagal (menggigit).
  - M169 badge `Urgent` diubah teksnya -> gagal (menggigit).
  - Semua mutasi diverifikasi menggigit lewat tes, bukan error sintaks/runtime.
- Setelah pemulihan mutasi, seluruh gerbang dijalankan ulang: `npm run lint` exit 0, `npm test` 998/0, `npm run build` exit 0. Metadata `api/index.js` hasil build dicatat di commit build terpisah (`9d4bd53`).
- Browser lokal (Chromium/CDP, dev server `localhost:3313` dengan salinan data lokal terisolasi `intorma-papan-dev` di folder temp dan `ADMIN_PASSWORD` lokal; bukan data produksi), viewport 320/390/768/1280 px:
  - Papan ditemukan dan kondisi halaman lulus (`scrollWidth === clientWidth` level halaman) di keempat lebar; konsol 0 error.
  - Kolom Menunggu: urutan `INT-231226001` (urgent, tanpa tenggat) lalu `INT-011226002` (terlambat); header `Menunggu 1 terlambat 2`; kartu pertama menampilkan `Urgent`, kartu kedua menampilkan label `Terlambat ...`.
  - Kolom Dikerjakan: `INT-011226001` dengan header `Dikerjakan 1` tanpa hitungan terlambat dan label `Sisa 2 hr 23 j`.
  - Kolom Revisi: `INT-291126003` dengan header `Revisi 1 terlambat 1` dan label terlambat.
  - Kolom Selesai: `INT-281126002`, `INT-301126001` dengan header `Selesai 2` dan tanpa hitungan/label terlambat meskipun tenggat tersimpan sudah lewat.

### Belum terbukti

- Render dan interaksi papan hanya diverifikasi di Chromium lokal dengan salinan store JSON sementara, bukan di Postgres/Neon produksi; verifikasi produksi tetap GET-only dan tidak ada sesi admin nyata di produksi.
- Belum diuji di Safari/Firefox, perangkat HP fisik, atau pembaca layar. Pengukuran overflow hanya level halaman; beberapa elemen internal (mis. tombol ikon/comfort-target) masih terdeteksi `scrollWidth > clientWidth` di pengukuran dan tidak ditelusuri sebagai temuan baru putaran ini.
- Urutan papan dihitung di klien pada setiap render dari data dashboard, tidak disimpan di server; `hitungTerlambat` membandingkan waktu klien sehingga selisih jam klien dapat menggeser status terlambat.
- Tanggal tenggat kosong/rusak sengaja diurutkan paling akhir dan tidak dihitung terlambat; modul tidak memperbaiki data tanggal yang rusak.
- Push ke `main` dan bukti deploy produksi (commit di `/api/health`, aset HTML/chunk) dicatat di addendum setelah verifikasi.

### Addendum: bukti deploy produksi `8a69152d`

- Commit fitur `9a6524f` (`feat(produksi)`), build `ecb91a9`, build metadata `9d4bd53`, dan docs `8a69152` di-push ke `origin/main` (`4ffacb8..8a69152`, `PUSH_EXIT=0`; remote `main` = `8a69152d2fd862d91528bcc1de7cf218afd00d97`). Push sempat menunggu dialog Git Credential Manager "Select an account"; akun `BEEYOGS` dipilih lewat UI Automation, lalu push selesai.
- `GET https://in-torma.vercel.app/api/health?cb=...` (tanpa cache, GET-only) mengembalikan `ok:true`, `db:"postgres"`, `gateways.midtrans:true`, `gateways.wa:true`, `gateways.drive:true`, `build.commit:"8a69152d"`, `build.builtAt:"2026-12-23T11:40:37.741Z"`, `build.mode:"production"`, `node:"v26.15.1"`. `build.commit` produksi mengikuti commit deployment terbaru (`8a69152d`), bukan metadata statis `ecb91a99` yang tertulis di `api/index.js` repo; commit tersebut adalah keturunan langsung fitur papan produksi.
- `GET /` -> HTTP 200, `<title>in.torma — Studio Desain &amp; Cetak</title>`, memuat `assets/index-Diiuj3lo.js` dan `assets/index-DiwjGa3V.css`; `GET /admin` dan `GET /admin/login` -> HTTP 200.
- Chunk produksi `assets/AdminOrdersPage-DtY1n_af.js` (93.126 byte) HTTP 200 memuat penanda fitur: `terlambat`, `pesanan melewati tenggat`, `Urgent`, dan `Tugas rework` (fitur putaran sebelumnya tetap ada).
- Semua verifikasi produksi hanya memakai `GET`; tidak ada pesanan, pembayaran, atau data produksi yang ditulis. Render/interaksi papan di produksi dengan sesi admin nyata belum dilakukan (butuh kredensial produksi); bukti interaksi berasal dari Chromium lokal dengan salinan data.
- Verifikasi di atas terikat pada deployment `8a69152d` sebelum addendum ini di-push; setelah addendum di-push, `GET /api/health` cukup dipastikan tetap `ok:true` karena tidak ada kode aplikasi yang berubah.

---

## Putaran: dedupe replay webhook Midtrans

### Tujuan

Menutup celah P1 di `docs/security/current-state.md` §7: replay notifikasi webhook Midtrans yang tanda tangannya sah masih memicu `getMidtransStatus` dan pemrosesan settlement ulang karena belum ada catatan event yang sudah diproses. Penanda dedupe ditambahkan secara aditif (tabel baru `webhook_events` + migrasi `0013`, fallback store JSON lokal, dan short-circuit di handler webhook). Kontrak respons webhook lama tetap dipertahankan; field `deduped:true` hanya muncul pada balasan replay.

### Berubah

- `db/migrations/0013-webhook-events.sql` + `0013-webhook-events.down.sql`: tabel `webhook_events` dengan primary key gabungan `(provider, event_key)` dan indeks `(order_code, received_at desc)`, hanya metadata event (tanpa data pelanggan/rahasia). Down migration mengembalikan skema ke 0012.
- `server/store.ts`: tipe `WebhookEventRecord`; field lokal `webhookEvents` di `LocalStoreState`, state awal, dan pembacaan store JSON; DDL `webhook_events` di `ensureNeonSchema()` **di luar** blok `if (!hasOrders)` (pola sama dengan `rate_limit_hits`/`admin_sessions`, agar DB produksi yang sudah berisi `orders` tetap mendapat tabel); `findWebhookEvent(provider, eventKey)` dan `recordWebhookEvent(...)` dengan `on conflict (provider, event_key) do nothing` untuk Postgres dan pengecekan duplikat untuk fallback lokal.
- `src/lib/idempotency.ts`: tipe `EventWebhookMidtrans` dan `kunciEventMidtrans(...)` yang membentuk kunci dari tiga field yang dicakup tanda tangan Midtrans saja (`order_id`, `status_code`, `gross_amount`) lewat `buatKunci`; field wajib kosong menghasilkan string kosong.
- `server/routes/payment.ts` (`POST /api/payment/webhook`):
  - `orderCode` diparse dan divalidasi sebelum panggilan status; kunci event dihitung dari field bertanda tangan.
  - Lookup event tersimpan sebelum `getMidtransStatus`; bila sudah ada, balas `{ ok:true, code, transactionStatus: <status tersimpan>, deduped:true }` tanpa memanggil Midtrans, tanpa settlement/audit/notifikasi. Kegagalan lookup hanya dicatat `warn` dan alur lama tetap berjalan.
  - Event dicatat hanya setelah hasil definitif: settlement berhasil (`newlySettled` atau sudah lunas) atau status non-settled biasa. Tidak dicatat saat verifikasi status gagal (`503`), `settleMidtransOrder` mengembalikan null, status `capture`/`authorize` (fraud challenge belum final), atau settled dengan invoice tidak cocok — agar notifikasi ulang tetap bisa menyelesaikan pembayaran.
  - Kegagalan pencatatan event hanya dicatat `warn`; tidak menggagalkan pembayaran karena `settleMidtransOrder` tetap idempoten.
- Tes: +12 tes (total 998 -> 1010): 2 di `src/lib/idempotency.test.ts` (kunci stabil/membedakan status & nominal; kunci kosong bila field wajib tidak lengkap), 4 di `server/store.webhook-dedupe.test.ts` (catat sekali, event berbeda terpisah, provider berbeda tidak saling menimpa, input tidak lengkap ditolak), 5 di `server/routes/payment-webhook-dedupe.test.ts` (replay settlement tidak memanggil status lagi & audit tidak ganda; pending lalu settlement tetap diproses terpisah; capture fraud challenge tidak mengunci event; settled mismatch invoice tidak mengunci event; gagal 503 tidak mengunci event), 1 di `server/migrations-sql.test.ts` (PK/insert/lookup nyata di PGlite). `server/schema-legacy-db.test.ts` diperluas untuk DDL `webhook_events` di jalur DB lama dan paritas kolom dengan migrasi.

### Dijalankan

- `node scripts/recovery/restore-mutations.mjs --check` -> `tidak ada sisa mutasi.` sebelum dan sesudah uji mutasi.
- `npm run lint` -> exit 0.
- `npm test` -> **1010 lulus, 0 gagal** (sebelumnya 998; +12 tes).
- `npm run build` -> exit 0 (`dist/` + `api/index.js`). Commit fitur `a999447` (`feat(payment)`), lalu `api/index.js` hasil build di-commit terpisah `453900c` (`build(api)`).
- Uji mutasi M170-M178 (9 mutasi; semua lewat `scripts/recovery/run-mutation.mjs`, spesifikasi JSON di folder temp luar repo, tiap mutasi dipulihkan otomatis di blok yang sama):
  - M170 short-circuit replay dimatikan (`findWebhookEvent` diabaikan) -> tes webhook gagal (4 gagal), menggigit.
  - M171 pencatatan event dimatikan -> tes webhook gagal (4 gagal), menggigit.
  - M172 kunci event tidak lagi membedakan `status_code` -> tes idempotency + webhook gagal (2 gagal), menggigit.
  - M173 penjaga fraud challenge (`capture`/`authorize`) dimatikan -> tes challenge gagal (1 gagal), menggigit.
  - M174 cabang mismatch invoice dimatikan -> tes mismatch gagal (1 gagal), menggigit.
  - M175 DDL `webhook_events` di `ensureNeonSchema()` diubah hilang -> `schema-legacy-db.test.ts` gagal (3 gagal), menggigit.
  - M176 primary key migrasi 0013 diubah menjadi `(event_key)` saja -> `migrations-sql.test.ts` gagal (1 gagal), menggigit.
  - M177 pengecekan duplikat fallback lokal dimatikan -> `store.webhook-dedupe.test.ts` gagal (1 gagal), menggigit.
  - M178 penjaga field wajib `kunciEventMidtrans` dimatikan -> `idempotency.test.ts` gagal (1 gagal), menggigit.
- Setelah pemulihan mutasi, `restore-mutations.mjs --check` bersih dan seluruh gerbang dijalankan hijau sebelum push.

### Belum terbukti

- Tes integrasi HTTP memakai fallback store JSON lokal sementara, bukan Postgres/Neon; jalur kueri Postgres `findWebhookEvent`/`recordWebhookEvent` hanya diuji bentuknya lewat PGlite (`migrations-sql.test.ts`, `schema-legacy-db.test.ts`), belum terhadap database produksi.
- Di produksi, tabel `webhook_events` baru dibuat saat `ensureNeonSchema()` berjalan setelah deploy. Sebelum itu lookup/pencatatan gagal dan hanya dicatat `warn` (pembayaran tidak diblokir, tetapi dedupe belum aktif). Tidak ada verifikasi langsung isi tabel produksi (verifikasi produksi tetap GET-only).
- Pengiriman dan replay webhook Midtrans nyata ke produksi tidak diuji (butuh `POST`/transaksi nyata); perilaku status `capture` challenge/accept, mismatch invoice, dan 503 dibuktikan dengan stub `fetch` lokal.
- Dua notifikasi identik yang tiba **bersamaan** masih bisa sama-sama lolos lookup sebelum salah satunya mencatat event (select-lalu-insert tidak atomik); replay berurutan sudah dicegah dan settlement tetap idempoten. Belum ada uji konkurensi terhadap Postgres nyata.
- Tabel `webhook_events` belum punya kebijakan retensi/pembersihan sehingga baris event terus bertambah.
- Balasan replay memakai `transaction_status` yang tersimpan dari pemrosesan pertama; tidak diverifikasi ulang ke gateway.
- Ringkasan push dan bukti deploy produksi dicatat di addendum setelah verifikasi.

### Addendum: bukti deploy produksi `8980f1d8`

- Commit fitur `a999447` (`feat(payment)`), build `453900c`, dan docs `8980f1d` di-push ke `origin/main` (`abf6915..8980f1d`, `PUSH_EXIT=0`; remote `main` = `8980f1d8a8d6e6b68ec5fb6471ee65f08ac835e7`). Push sempat menunggu dialog Git Credential Manager "Select an account"; akun `BEEYOGS` dipilih lewat UI Automation, lalu push selesai.
- `GET https://in-torma.vercel.app/api/health?cb=...` (tanpa cache, GET-only) mengembalikan `ok:true`, `db:"postgres"`, `gateways.midtrans:true` (`midtransEnv:"production"`), `gateways.wa:true` (`fonnte`), `gateways.drive:true`, `build.commit:"8980f1d8"`, `build.builtAt:"2026-12-23T12:14:29.536Z"`, `build.mode:"production"`, `node:"v26.15.1"`.
- `GET /` -> HTTP 200, `<title>in.torma — Studio Desain &amp; Cetak</title>`, memuat `assets/index-CJ-rrv_l.js` (HTTP 200) dan `assets/index-DiwjGa3V.css`; `GET /admin` dan `GET /admin/login` -> HTTP 200.
- Semua verifikasi produksi hanya memakai `GET`; tidak ada notifikasi webhook, pesanan, atau pembayaran nyata yang dikirim ke produksi. Karena perubahan putaran ini ada di server (bukan chunk klien), bukti deploy terbatas pada `/api/health` dan halaman GET di atas.
- Keberadaan tabel `webhook_events` di Postgres produksi tidak bisa diperiksa langsung tanpa akses DB/query tulis; pembuatannya diandalkan pada `ensureNeonSchema()` saat API pertama kali melayani request setelah deploy (pola sama dengan `rate_limit_hits`/`admin_sessions`), dan bentuk DDL-nya dikunci tes PGlite. Bila tabel belum sempat dibuat, handler webhook menangani kegagalan lookup/pencatatan dengan `warn` tanpa memblokir pembayaran (dedupe baru aktif setelah tabel ada).
- Verifikasi di atas terikat pada deployment `8980f1d8` sebelum addendum ini di-push; setelah addendum di-push, `GET /api/health` cukup dipastikan tetap `ok:true` karena tidak ada kode aplikasi yang berubah.

---

## Putaran: panel kelola pesanan disederhanakan

### Tujuan

Panel "Kelola" pesanan (`AdminOrdersPage.tsx`) dulu satu tumpukan panjang: brief, verifikasi Drive, proof, checklist, SPK, QC, serah terima, percakapan, baru form edit di paling bawah - banyak istilah teknis sekaligus dan tombol simpan hanya di ujung gulir. Putaran ini menatanya ulang agar sederhana tanpa menghapus kemampuan apa pun: ringkasan + aksi utama menempel di atas, form hanya berisi hal yang sering diubah, detail teknis dilipat, dan alat operasional masuk bagian yang bisa dibuka satu per satu. Tidak ada URL, kontrak API, maupun alur pesanan/pembayaran yang berubah.

### Berubah

- `src/pages/admin/AdminOrdersPage.tsx`:
  - Header drawer menempel (`sticky top-0`) berisi kode, badge status, layanan + nama, harga, status bayar, tanggal masuk, tombol **Simpan** (submit ke form lewat atribut `form="order-edit-form"`), **Chat WA**, dan **Nota**.
  - `Atur pesanan`: satu kartu form `id="order-edit-form"` yang hanya memuat status, harga, tenggat (dengan preset cepat), dan centang lunas. Field yang jarang dipakai (sumber order, kondisi file, prioritas, spesifikasi internal, catatan pelanggan) pindah ke `<details>` **"Detail lainnya (opsional)"** yang tertutup secara default. Tombol Tutup + Simpan Perubahan tetap di bawah form.
  - Alat operasional dibungkus `CollapsibleSection`: **Percakapan pelanggan**, **Desain & persetujuan** (Drive + proof + SPK), **Produksi**, **Cek kualitas (QC)**, **Serah terima**, dan **Riwayat & tindakan lain** (log, salin spesifikasi, buat serupa, tandai diberitahu, hapus). Bagian percakapan otomatis terbuka bila ada pesan belum dibaca, desain bila proof menunggu/revisi, QC bila sedang rework.
  - Permintaan pembatalan pelanggan dipindah ke paling atas isi drawer (sebelum form) agar tidak terkubur.
  - Label teknis diganti bahasa sehari-hari ("Status pesanan", "Harga pesanan (Rp)", "Tenggat pengerjaan", "Pembayaran sudah lunas?", "Catatan untuk pelanggan") dengan keterangan singkat di bawahnya.
  - Seluruh isi drawer diberi `key={activeOrder.code}` sehingga state panel (lipatan, verifikasi Drive) tidak terbawa saat berpindah pesanan.
- `src/components/ui/CollapsibleSection.tsx` (baru): bagian yang bisa dilipat dengan `aria-expanded`/`aria-controls`, isi tetap ter-mount saat tertutup (`hidden`, bukan unmount) agar data yang dimuat panel tidak hilang.
- Tes: `src/lib/order-drawer-simple.test.ts` (5 tes) mengunci ringkasan sticky + tombol simpan header, form utama vs detail terlipat, label sehari-hari (dan tidak kembalinya label teknis lama), enam bagian beserta petunjuk dan urutannya, serta perilaku lipatan yang menyembunyikan tanpa melepas isi. Total tes 1010 -> 1015.

### Dijalankan

- `node scripts/recovery/restore-mutations.mjs --check` -> `tidak ada sisa mutasi.` sebelum dan sesudah uji mutasi.
- `npm run lint` -> exit 0.
- `npm test` -> **1015 lulus, 0 gagal** (sebelumnya 1010; +5 tes). Tes lama yang membaca halaman ini tetap lulus (`qc-rework-ui`, `papan-produksi-ui`, `nav-redesign`, `order-payment-filter`).
- `npm run build` -> exit 0 (`dist/` + `api/index.js`). Commit fitur `7c02272` (`feat(orders)`), lalu metadata build `api/index.js` di-commit terpisah `50d80d9` (`build(api)`, hanya `commit`/`builtAt`).
- Uji mutasi M179-M185 (7 mutasi, semua lewat `scripts/recovery/run-mutation.mjs` dengan spesifikasi JSON di folder temp luar repo; tiap mutasi dipulihkan otomatis di blok yang sama):
  - M179 tombol simpan header kehilangan `form="order-edit-form"` -> 1 tes gagal (menggigit).
  - M180 lipatan detail dibuka default (`<details open>`) -> 1 gagal (menggigit).
  - M181 label "Status pesanan" dikembalikan ke "Status Produksi" -> 1 gagal (menggigit).
  - M182 petunjuk bagian QC diganti tanpa makna -> 1 gagal (menggigit).
  - M183 isi bagian tertutup di-unmount (`{open ? children : null}`) -> 1 gagal (menggigit).
  - M184 judul "Percakapan pelanggan" diganti "Percakapan" -> 1 gagal (menggigit).
  - M185 aksi "Buat Serupa" diganti "Duplikat" -> 1 gagal (menggigit).
- Browser lokal (Chromium/CDP, dev server `localhost:3313` dengan salinan data `intorma-papan-dev` di folder temp dan `ADMIN_PASSWORD` lokal; bukan data produksi), viewport 320/390/768/1280 px:
  - Drawer terbuka dari tombol `Kelola`, tanpa overflow (`documentElement.scrollWidth === clientWidth`, isi drawer tidak melebar).
  - Header menampilkan `INT-231226001 Menunggu Logo dan identitas · Uji Rework UI Rp250.000 Belum dibayar Masuk 23 Des 2026 Simpan Chat WA Nota`; header tetap menempel setelah isi digulir ke bawah di keempat lebar.
  - Keenam bagian ada dengan judul/petunjuk benar; semuanya awalnya tertutup dan bisa dibuka satu per satu (`aria-expanded=true`, panel tidak `hidden`).
  - "Detail lainnya" tertutup di awal (field prioritas tidak terlihat) dan isinya tampil setelah dibuka.
  - Tombol **Simpan** di header benar-benar men-submit form: toast "Pesanan ... diperbarui." muncul dan drawer tertutup (PATCH tercatat 200 di log server lokal).
  - 0 error konsol.

### Belum terbukti

- Render dan interaksi hanya diverifikasi di Chromium lokal dengan salinan store JSON sementara, bukan di Postgres/Neon produksi; verifikasi produksi tetap GET-only dan tidak ada sesi admin nyata di produksi.
- Belum diuji di Safari/Firefox, perangkat HP fisik, atau pembaca layar. Lipatan memakai tombol + `hidden` dengan `aria-expanded`/`aria-controls`, tetapi perilaku pembaca layar belum diukur.
- Atribut `form` pada tombol submit di luar `<form>` diuji di Chromium; perilaku di peramban lain mengikuti standar HTML tetapi belum diukur.
- Panel yang tertutup tetap ter-mount sehingga tetap memuat data (proof, pesan, dll.) saat drawer dibuka; ini disengaja agar data siap saat dibuka, dengan konsekuensi beberapa permintaan API tetap berjalan meski bagian belum dibuka.
- Tidak ada tangkapan layar yang ditinjau manusia; verifikasi visual terbatas pada pengukuran dan tangkapan PNG otomatis (tersimpan di folder temp, bukan repo).
- Push dan bukti deploy produksi dicatat di addendum setelah verifikasi.

### Addendum: bukti deploy produksi `3ca9475`

- Commit fitur `7c02272` (`feat(orders)`), metadata build `50d80d9`, dan docs `3ca9475` di-push ke `origin/main` (`8ff6aa9..3ca9475`, `PUSH_EXIT=0`; remote `main` = `3ca94753`).
- `GET https://in-torma.vercel.app/api/health?cb=...` (tanpa cache, GET-only) mengembalikan `ok:true`, `db:"postgres"`, `gateways.midtrans:true` (`midtransEnv:"production"`), `gateways.wa:true` (`fonnte`), `gateways.drive:true`, `build.commit:"3ca94753"`, `build.builtAt:"2026-12-23T12:52:10.068Z"`, `build.mode:"production"`, `node:"v26.15.1"`. Satu pemeriksaan mencatat `latencyMs` 19019 (jauh di atas 1,5-1,9 detik pada putaran sebelumnya, kemungkinan bangun dari idle Neon); `ok:true` dan tidak ada galat.
- `GET /` -> HTTP 200, memuat `assets/index-DaClFWkL.js` dan `assets/index-Bc10xlwS.css`; `GET /admin` dan `GET /admin/login` -> HTTP 200.
- Chunk produksi `assets/AdminOrdersPage-DpfThyXe.js` (95.703 byte, HTTP 200) memuat penanda fitur baru: `Atur pesanan`, `Detail lainnya (opsional)`, `Riwayat & tindakan lain`, `Cek kualitas (QC)`, `Pembayaran sudah lunas?`.
- Semua verifikasi produksi hanya memakai `GET`; tidak ada pesanan atau data produksi yang ditulis. Interaksi drawer (buka, lipat, simpan) hanya dibuktikan di Chromium lokal dengan salinan data; sesi admin nyata di produksi tidak dipakai.
- Verifikasi di atas terikat pada deployment `3ca94753` sebelum addendum ini di-push; setelah addendum di-push, `GET /api/health` cukup dipastikan tetap `ok:true` karena tidak ada kode aplikasi yang berubah.

---

## Putaran: audit konsistensi catatan stok ditampilkan di inventaris

### Tujuan

Menghubungkan modul murni `src/lib/stok-audit.ts` (`validasiMutasi`/`ringkasMutasi`) yang sebelumnya belum dipakai ke alur nyata: server memeriksa setiap baris mutasi stok terakhir (saldo sebelum + perubahan = saldo sesudah), API inventaris mengirim laporannya, dan halaman Inventaris menampilkan kartu hijau bila konsisten atau peringatan berisi temuan bila ada baris rusak. Tidak ada URL, kontrak API lama, atau alur stok yang diubah; field `audit` hanya tambahan pada respons yang sudah ada.

### Berubah

- `src/lib/stok-audit.ts`: tipe `TemuanMutasi`/`LaporanMutasi` dan fungsi `auditMutasi(movements)` yang menjalankan `validasiMutasi` untuk setiap baris riwayat (`ok`, `total`, `konsisten`, `temuan` berisi ringkasan + daftar error). `ringkasMutasi` kini menampilkan **selisih saldo yang benar-benar tercatat** (`new - previous`), bukan besaran `quantity`; sebelumnya baris OUT yang menurunkan stok tampil `(+2)` sehingga arah yang salah justru tidak terlihat.
- `server/routes/admin.ts`: `GET /api/admin/inventory` mengembalikan `{ items, movements, audit: auditMutasi(movements) }` (aditif, 100 mutasi terakhir).
- `src/lib/api.ts`: tipe respons `adminGetInventory` memuat `audit: LaporanMutasi`.
- `src/pages/admin/AdminInventoryPage.tsx`: kartu "Catatan stok konsisten" (hijau, menyebut jumlah transaksi yang diperiksa) atau "N catatan stok tidak konsisten" (merah) dengan maksimal 5 temuan: ringkasan mutasi, daftar error, waktu, dan aktor.
- Tes (+8, total 1015 -> 1023):
  - `src/lib/stok-audit.test.ts`: +4 tes `auditMutasi` (kosong, konsisten, baris rusak terdeteksi, arah terbalik/saldo negatif) dan +1 tes format ringkasan selisih.
  - `server/routes/api.inventory-audit.test.ts` (baru): uji integrasi HTTP - login admin, buat bahan, catat stok masuk 10 dan keluar 3, `GET /api/admin/inventory` melaporkan `audit.ok:true` dengan total sama dengan jumlah mutasi, lalu berkas store JSON sengaja dirusak (`new_quantity` 7 -> 6) dan laporan berikutnya memuat tepat satu temuan untuk baris itu.
  - `src/lib/stok-audit-ui.test.ts` (baru): penjaga wiring - tipe API, `setAudit(response.audit)`, dan tampilan `audit.temuan`/`ringkasan`/`errors`.

### Dijalankan

- `node scripts/recovery/restore-mutations.mjs --check` -> `tidak ada sisa mutasi.` sebelum dan sesudah uji mutasi.
- `npm run lint` -> exit 0.
- `npm test` -> **1023 lulus, 0 gagal** (sebelumnya 1015; +8 tes).
- `npm run build` -> exit 0. Commit fitur `74cbde7`, build `8aafd55`, metadata build `c7f0eae`, perbaikan ringkasan `5a2da40`, build `9d72787`.
- Uji mutasi M186-M191 (6 mutasi, dijalankan lewat `scripts/recovery/run-mutation.mjs`, tiap mutasi dipulihkan otomatis):
  - M186 `LaporanMutasi.ok` selalu `true` -> `stok-audit.test.ts` gagal (2 tes), menggigit.
  - M187 temuan tidak dikumpulkan -> gagal (2 tes), menggigit.
  - M188 route mengaudit daftar kosong -> integrasi HTTP gagal, menggigit.
  - M189 halaman tidak menyimpan `response.audit` -> penjaga UI gagal, menggigit.
  - M190 judul temuan tidak menyebut jumlah -> penjaga UI gagal, menggigit.
  - M191 ringkasan kembali memakai `quantity` -> tes format gagal, menggigit.
- Browser lokal (Chromium/CDP, dev server `localhost:3314` dengan salinan data temp yang sengaja berisi satu mutasi rusak `OUT 10 -> 5` qty 2 dan satu mutasi benar; bukan data produksi), viewport 320/390/768/1280 px:
  - Kartu peringatan tampil dengan judul `1 catatan stok tidak konsisten` di keempat lebar, tanpa overflow (`documentElement.scrollWidth === clientWidth`).
  - Temuan yang dirender: `OUT Kertas Uji Audit: 10 -> 5 (-5) out: new-previous (-5) != -quantity (-2) ...` - hanya baris rusak, baris benar tidak dilaporkan.
  - 0 error konsol. Putaran pertama sempat memakai server lama yang belum memuat perubahan ringkasan (masih `(+2)`); server di-restart dan pemeriksaan diulang sampai bukti di atas berasal dari kode terbaru.

### Belum terbukti

- Jalur Postgres tidak diuji terhadap Postgres/Neon nyata; uji integrasi memakai fallback store JSON lokal. Kueri `getInventoryMovements` di Postgres tidak berubah, tetapi laporan dari database produksi belum pernah dilihat.
- Audit hanya mencakup 100 mutasi terakhir yang dikirim API; baris lebih lama tidak diperiksa.
- Audit hanya **mendeteksi**, tidak memperbaiki baris rusak atau menyetel ulang saldo; keputusan koreksi tetap di tangan admin lewat stock opname.
- Kartu UI diverifikasi di Chromium lokal dengan data temp, bukan di Safari/Firefox, HP fisik, atau pembaca layar; tangkapan PNG tidak ditinjau manusia.
- Push dan bukti deploy produksi dicatat di addendum setelah verifikasi.

### Addendum: bukti deploy produksi `544a144`

- Commit fitur `74cbde7`, build `8aafd55`, metadata `c7f0eae`, perbaikan ringkasan `5a2da40`, build `9d72787`, dan docs `544a144` di-push ke `origin/main` (`32b54b9..544a144`, `PUSH_EXIT=0`; remote `main` = `544a144`).
- `GET https://in-torma.vercel.app/api/health?cb=...` (tanpa cache, GET-only) mengembalikan `ok:true`, `db:"postgres"`, `build.commit:"544a1447"`, `build.builtAt:"2026-12-23T13:17:56.474Z"`, `build.mode:"production"`.
- `GET /` -> HTTP 200, memuat `assets/index-ByoImIg1.js` dan `assets/index-D17F-VcS.css`; `GET /admin` dan `GET /admin/inventaris` -> HTTP 200.
- Chunk produksi `assets/AdminInventoryPage-ColGtYp3.js` (23.243 byte, HTTP 200) memuat penanda fitur: `Catatan stok konsisten`, `catatan stok tidak konsisten`, `transaksi terakhir diperiksa`.
- Semua verifikasi produksi hanya memakai `GET`; tidak ada transaksi stok atau data produksi yang ditulis. `GET /api/admin/inventory` tidak diverifikasi di produksi karena butuh sesi admin (akan 401 tanpa token); perilakunya dibuktikan uji integrasi lokal.
- Verifikasi di atas terikat pada deployment `544a144` sebelum addendum ini di-push; setelah addendum di-push, `GET /api/health` cukup dipastikan tetap `ok:true` karena tidak ada kode aplikasi yang berubah.

---

## Putaran: menyelaraskan dokumen rencana dan arsitektur dengan kode

### Tujuan

Menghapus klaim dokumen yang sudah tidak sesuai kode agar putaran berikutnya tidak mengambil keputusan dari status basi. Tidak ada kode aplikasi yang berubah.

### Berubah

- `docs/INTORMA_IMPLEMENTATION_PLAN.md` tabel status fase:
  - Fase 6 (Web Push): alasan diperbarui - kunci VAPID kini dibuat dan disimpan di `app_settings` (`server/lib/vapid.ts`), bukan "absent"; status pengiriman ke perangkat nyata tetap belum terbukti.
  - Fase 7 (Attachments): `Not started` -> `Implemented` - lampiran chat sudah memakai sesi upload bertanda tangan, klaim sekali pakai, dan kuota; UI-nya diverifikasi di 390px (lihat bagian Phase 7 di dokumen ini).
  - Catatan di bawah tabel tidak lagi terikat SHA `c90834a`; status mengikuti putaran terakhir di dokumen progres.
- `docs/architecture/current-state.md`:
  - Baris tabel `admin_accounts` menyebut peran tambahan di `admin_account_roles`.
  - Batasan "Satu peran admin (belum ada pembatasan per-peran di route)" diganti: akun bisa punya beberapa peran, route menegakkan izin lewat `checkAdminPermission` + `src/lib/rbac.ts`, dan `OWNER` memegang semua izin.

### Bukti klaim baru (dibaca dari kode)

- `server/routes/admin.ts` memanggil `checkAdminPermission(req, res, 'inventory:manage')`, `'users:manage'`, `'settings:manage'`, `'payment:confirm'`, dll.
- `db/migrations/0009-admin-rbac.sql` membuat `admin_account_roles`; `src/lib/rbac.ts` memetakan peran ke izin.
- `server/routes/chat.ts` menangani `attachmentCode` dan mengembalikan `attachment` dengan URL bertanda tangan; `server/store.ts` memuat DDL lampiran chat (0002/0006).
- `server/lib/vapid.ts` menyimpan kunci di `app_settings` (`vapid_keys`).

### Dijalankan

- `npm run lint` -> exit 0. Perubahan hanya dokumen (tanpa kode/artefak build), jadi `npm test`/`npm run build` tidak dijalankan ulang; gerbang terakhir untuk kode tetap hijau di commit `a3126b7`.

### Belum terbukti

- Klaim Fase 7 "Implemented" mengandalkan verifikasi UI 390px yang sudah tercatat sebelumnya, bukan pemeriksaan ulang di putaran ini.
- Klaim Fase 6 tetap terbatas: konfigurasi terbukti, pengiriman Web Push ke perangkat nyata belum.

---

## Putaran: Content-Security-Policy (A1 rencana besar)

### Tujuan

Menutup celah "CSP belum disetel aplikasi" di `docs/security/current-state.md`: helmet selama ini mematikan CSP dengan alasan "diurus Vercel", tetapi `vercel.json` hanya mengirim X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, dan HSTS. Sekarang kebijakan CSP punya satu sumber kebenaran dan benar-benar dikirim di produksi maupun oleh server Express.

### Berubah

- `server/lib/csp.ts` (baru): `buildCsp('production' | 'development')` + `CSP_HEADER`.
  - Produksi: `default-src 'self'`, `script-src 'self'` (tanpa `unsafe-inline`/`unsafe-eval`), `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`, `connect-src 'self'`, `worker-src 'self'`, `manifest-src 'self'`, `img-src 'self' data: blob:`, font/CSS Google Fonts yang masih dipakai `index.html`.
  - `style-src` tetap memuat `'unsafe-inline'` karena React memakai atribut `style` (progres bar, lebar dinamis) - tradeoff yang dicatat, bukan kelalaian.
  - Dev hanya melonggarkan `script-src` (`unsafe-inline`/`unsafe-eval`), `connect-src` (ws/http), dan `worker-src` (blob) untuk HMR Vite.
- `server/app.ts`: header `Content-Security-Policy` dipasang dari `buildCsp` (produksi bila `NODE_ENV=production`, selain itu dev).
- `index.html` + `public/theme-init.js` (baru): skrip tema inline (satu-satunya alasan butuh `unsafe-inline`) dipindah ke berkas eksternal dengan perilaku sama (kelas `dark`, `theme-color`, `data-comfort`).
- `vercel.json`: header CSP produksi untuk HTML statis; nilainya dibuat langsung dari `buildCsp('production')` sehingga tidak diketik ulang.
- `server/csp.test.ts` (baru, 5 tes): kebijakan produksi ketat, pelonggaran dev terbatas, paritas `vercel.json`, wiring Express, dan tidak ada skrip inline di `index.html`. Total tes 1023 -> 1028.

### Dijalankan

- `node scripts/recovery/restore-mutations.mjs --check` -> `tidak ada sisa mutasi.` sebelum dan sesudah uji mutasi.
- `npm run lint` -> exit 0; `npm test` -> **1028 lulus, 0 gagal**; `npm run build` -> exit 0.
- Commit fitur `2593b3e`, build `bba0e54`, metadata `058f133`.
- Uji mutasi M192-M196 (semua lewat `scripts/recovery/run-mutation.mjs`, dipulihkan otomatis):
  - M192 `frame-ancestors` dihapus dari kebijakan produksi -> 3 tes gagal (menggigit).
  - M193 CSP di `vercel.json` diubah -> tes paritas gagal (menggigit).
  - M194 header Express selalu memakai kebijakan dev -> tes wiring gagal (menggigit).
  - M195 skrip tema dikembalikan inline -> tes skrip inline gagal (menggigit).
  - M196 `script-src` produksi ditambah `unsafe-inline` -> 2 tes gagal (menggigit).
- Verifikasi browser lokal (Chromium/CDP) terhadap `dist/` hasil build yang disajikan server statis dengan header CSP produksi yang sama (port 3316):
  - 6 halaman (`/`, `/katalog`, `/lacak`, `/order`, `/admin/login`, `/pesan`): **0 pelanggaran CSP** (perekam `securitypolicyviolation` dipasang sebelum skrip halaman), tema gelap aktif (`theme-init.js` dimuat di bawah `script-src 'self'`), isi halaman tampil, tidak ada error boundary, **0 error konsol**.

### Belum terbukti

- Verifikasi browser memakai server statis lokal dengan header yang sama, bukan deployment Vercel; header produksi dicek terpisah lewat GET setelah push (addendum).
- Alur yang butuh sesi admin nyata (drawer pesanan, chat terkirim, upload) tidak dijelajahi di bawah CSP; halaman publik dan login yang diuji tidak memicu pelanggaran, tetapi halaman admin dalam yang memuat gambar/berkas eksternal bisa memunculkan pelanggaran baru.
- `img-src` sengaja belum mengizinkan domain eksternal; bila kelak ada gambar langsung dari Drive/URL luar, kebijakan harus diperbarui berdasarkan pelanggaran terukur.
- Safari/Firefox dan perangkat nyata belum diuji.

### Addendum: bukti deploy produksi `f1fdba4`

- Commit fitur `2593b3e`, build `bba0e54`, metadata `058f133`, dan docs `f1fdba4` di-push ke `origin/main` (`3380732..f1fdba4`, `PUSH_EXIT=0`).
- `GET https://in-torma.vercel.app/api/health?cb=...` mengembalikan `ok:true`, `db:"postgres"`, `build.commit:"f1fdba46"`, `build.builtAt:"2026-12-23T13:51:07.449Z"`.
- `GET /` -> HTTP 200 dengan header `Content-Security-Policy` yang sama persis dengan kebijakan produksi (`default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; ...`), tanpa `unsafe-eval`; `index.html` produksi tidak memuat skrip inline dan merujuk `/theme-init.js` (HTTP 200). `assets/index-ChPaq-oI.js` HTTP 200, `GET /admin/login` HTTP 200.
- Semua verifikasi produksi hanya memakai `GET`; tidak ada data produksi yang ditulis.
- Verifikasi di atas terikat pada deployment `f1fdba4` sebelum addendum ini di-push; setelah addendum di-push, `GET /api/health` cukup dipastikan tetap `ok:true` karena tidak ada kode aplikasi yang berubah.

---

## Putaran: penyamaran nomor telepon di audit (A2 rencana besar)

### Tujuan

Menutup celah privasi A2: detail audit bisa memuat nomor WhatsApp pelanggan mentah, tersimpan permanen di `audit_log` dan tampil di konsol admin. Penyamaran dilakukan di sumber (saat menulis) dan di tampilan (untuk entri lama), tanpa merusak kode pesanan yang juga berupa deretan angka.

### Berubah

- `src/lib/phone-mask.ts`:
  - Hanya menyamarkan **nomor seluler Indonesia** (`62 8xx` setelah normalisasi `08...`/`62...`/`+62...`, 10-15 digit) dan kandidat harus berdiri sendiri (batas kiri/kanan menolak potongan dari `INT-...` atau huruf lain).
  - `containsPhone` tidak lagi memakai `regex.test()` pada regex global (yang menyimpan `lastIndex` sehingga hasil bergantian saat dipanggil berulang) - kini iterasi eksplisit.
- `server/store.ts` (`addAudit`): detail disamarkan dengan `maskPhonesInText` sebelum disimpan, di jalur lokal maupun Postgres.
- `src/pages/admin/AdminSettingsPage.tsx` dan `src/pages/admin/AdminOwnerPage.tsx`: detail audit lama juga disamarkan saat ditampilkan.
- Tes (+9, total 1028 -> 1037): 5 tes `phone-mask` (variasi penulisan nomor, kode pesanan utuh, deret angka non-nomor utuh, teks campuran, `containsPhone` stabil), 2 tes store (`addAudit` menyamarkan & kode pesanan tetap; detail tanpa nomor tidak berubah), 2 penjaga UI (kedua halaman memakai `maskPhonesInText(entry.detail)` dan tidak merender detail mentah).

### Dijalankan

- `node scripts/recovery/restore-mutations.mjs --check` -> `tidak ada sisa mutasi.` sebelum dan sesudah uji mutasi.
- `npm run lint` -> exit 0; `npm test` -> **1037 lulus, 0 gagal**; `npm run build` -> exit 0.
- Commit fitur `97fa101`, build `c142593`, tes tambahan `d0623ed`.
- Uji mutasi M197-M200 (dipulihkan otomatis):
  - M197 `addAudit` menyimpan detail mentah -> `store.audit-mask.test.ts` gagal (menggigit).
  - M198 semua deret angka disamarkan tanpa cek nomor seluler -> awalnya **tidak menggigit**; tes yang ada hanya menguji kode `INT-...` yang sudah dilindungi batas kandidat. Ditambahkan tes nomor rekening/resi/invoice panjang non-nomor, lalu mutasi diulang -> gagal (menggigit).
  - M199 `containsPhone` kembali memakai `KANDIDAT.test` -> percobaan pertama tidak bisa disimpulkan (target memakai CRLF padahal berkas ber-LF). Spesifikasi diperbaiki dan diulang -> gagal pada tes pemanggilan berulang (menggigit).
  - M200 tampilan audit merender detail mentah -> penjaga UI gagal (menggigit).

### Belum terbukti

- Tampilan audit bertopeng belum dibuka di browser pada putaran ini; buktinya tes murni, tes store, dan penjaga sumber. Tidak ada perubahan layout yang berarti (hanya isi teks).
- Jalur Postgres `addAudit` tidak diuji terhadap database sungguhan; uji store memakai fallback JSON lokal.
- Entri audit lama di database tetap tersimpan mentah (hanya disamarkan saat tampil). Nomor yang sudah telanjur tersimpan bisa dibersihkan dengan migrasi data terpisah bila pemilik menghendaki.
- Nomor telepon kabel (mis. `021-...`) dan nomor asing tidak disamarkan; hanya seluler Indonesia.
- Penyamaran di titik tulis bersifat permanen: staf yang perlu menghubungi pelanggan harus membuka data pelanggan/pesanan, bukan audit.

### Addendum: bukti deploy produksi `a28afdf`

- Commit fitur `97fa101`, build `c142593`, tes tambahan `d0623ed`, dan docs `a28afdf` di-push ke `origin/main` (`e19d73a..a28afdf`, `PUSH_EXIT=0`).
- `GET https://in-torma.vercel.app/api/health?cb=...` mengembalikan `ok:true`, `db:"postgres"`, `build.commit:"a28afdf2"`, `build.builtAt:"2026-12-23T14:02:31.093Z"`.
- `GET /` HTTP 200 (`assets/index-Bbfki86M.js`); `GET /admin`, `/admin/pengaturan`, `/admin/owner` HTTP 200.
- Chunk bersama `assets/phone-mask-cbRCbsu9.js` (421 byte, HTTP 200) memuat kode penyamaran: pola `628[1-9]`, batas kandidat `(?<![\w-])`, dan penanda `***`. Chunk `AdminSettingsPage-oMnD0lYJ.js` dan `AdminOwnerPage-BNWUnzYO.js` keduanya mengimpor chunk tersebut - bukti penyamaran benar-benar terpasang di produksi, bukan hanya di server.
- Semua verifikasi produksi hanya memakai `GET`; tidak ada data produksi yang ditulis.
- Verifikasi di atas terikat pada deployment `a28afdf` sebelum addendum ini di-push; setelah addendum di-push, `GET /api/health` cukup dipastikan tetap `ok:true` karena tidak ada kode aplikasi yang berubah.

---

## Putaran: uji layout halaman admin di 4 lebar (C1 rencana besar)

### Tujuan

Mengukur, bukan menebak: memeriksa 8 halaman admin utama pada 320/390/768/1280 px dengan Chromium/CDP dan sesi admin lokal, lalu memperbaiki overflow yang benar-benar muncul.

### Temuan terukur (sebelum perbaikan)

| Halaman | Lebar | Meluber | Penyebab |
| --- | --- | --- | --- |
| `/admin/pemilik` | 320 & 390 | 437px | Dua grid tanpa `grid-cols-1` memakai lebar min-content anaknya |
| `/admin/layanan` | 320 | 384px | Header admin `h-14` tidak boleh membungkus, judul + dua tombol aksi tidak muat |

Halaman lain (`/admin`, `/admin/pembayaran`, `/admin/inventaris`, `/admin/pesan`, `/admin/pengaturan`, `/admin/studio`) bersih di keempat lebar.

### Berubah

- `src/components/layout/AdminShell.tsx`: header `h-14` -> `min-h-14 ... flex-wrap` (kembali `sm:h-14`), grup aksi kanan `ml-auto flex min-w-0 flex-wrap`, sehingga aksi turun ke baris kedua pada layar sempit alih-alih melebarkan halaman.
- `src/pages/admin/AdminOwnerPage.tsx`: dua grid diberi `grid-cols-1` agar trek boleh menyusut di bawah min-content.
- `src/lib/admin-layout-responsive.test.ts` (baru, 2 tes): mengunci kelas header dan grid tersebut.

### Dijalankan

- Matriks akhir: **32 kombinasi (8 halaman x 4 lebar)**, semuanya `scrollWidth === clientWidth` dan **0 error konsol**.
- `npm run lint` exit 0; `npm test` **1039 lulus, 0 gagal** (+2 tes); `npm run build` exit 0.
- Commit `8b99635` (perbaikan + tes), `fe1dd0a` (build), `d6a822e` (metadata build).
- Uji mutasi M201 (header kembali `h-14` tetap) dan M202 (grid Owner tanpa `grid-cols-1`): keduanya membuat `admin-layout-responsive.test.ts` gagal (menggigit), lalu dipulihkan otomatis.

### Koreksi catatan lama

- Addendum deploy sebelumnya menyebut `GET /admin/owner` HTTP 200. Path itu **bukan route nyata**: SPA membalas 200 untuk path apa pun (fallback `index.html`), jadi status 200 tidak membuktikan halaman ter-render. Route pemilik yang benar adalah `/admin/pemilik`. Pelajaran yang sama dengan "Bukti UI = render, bukan 200".

### Belum terbukti

- Baru 8 halaman admin yang diukur; halaman lain (promo, pelanggan, pengadaan, vendor, analitik, notifikasi, kalender, sistem, tools) belum.
- Pengukuran hanya di Chromium dan hanya level halaman (overflow elemen internal yang disengaja, mis. tabel ber-`overflow-x-auto`, dikecualikan).
- Sesi admin memakai salinan data lokal, bukan produksi; verifikasi produksi tetap GET-only.
- Tangkapan layar tidak ditinjau manusia; bukti berupa pengukuran lebar dan daftar elemen yang melebar.

### Addendum: bukti deploy produksi `ca0286c`

- Commit perbaikan `8b99635`, build `fe1dd0a`, metadata `d6a822e`, dan docs `ca0286c` di-push ke `origin/main` (`2097b53..ca0286c`, `PUSH_EXIT=0`).
- `GET https://in-torma.vercel.app/api/health?cb=...` mengembalikan `ok:true`, `db:"postgres"`, `build.commit:"ca0286c2"`, `build.builtAt:"2026-12-23T14:19:28.309Z"`.
- `GET /` HTTP 200 (`assets/index-KPylLBGK.js`). Chunk `assets/AdminShell-Dq9_xfBe.js` HTTP 200 memuat `min-h-14` dan `flex-wrap` (header boleh membungkus); chunk `assets/AdminOwnerPage-BgmTT9Az.js` HTTP 200 memuat `grid-cols-1` (grid boleh menyusut).
- Semua verifikasi produksi hanya memakai `GET`; tidak ada data produksi yang ditulis. Layout produksi dengan sesi admin nyata tidak diukur (verifikasi interaktif tetap lokal).
- Verifikasi di atas terikat pada deployment `ca0286c` sebelum addendum ini di-push; setelah addendum di-push, `GET /api/health` cukup dipastikan tetap `ok:true` karena tidak ada kode aplikasi yang berubah.

---

## Putaran: matriks layout admin diperluas ke 16 halaman (lanjutan C1)

### Tujuan

Melanjutkan C1 ke halaman admin yang belum diukur: promo, pelanggan, pengadaan, vendor, analitik, notifikasi, kalender, sistem, lapangan, tools, QR, gambar, konversi data, fisika, dan stiker.

### Temuan terukur

- Pada 320/390 px hanya `/admin/sistem` yang meluber (603px pada 320, 603px pada 390): `grid gap-4 md:grid-cols-2` tanpa `grid-cols-1` memakai lebar min-content anaknya. Setelah `grid-cols-1` ditambahkan pada kedua grid (skeleton dan kartu), halaman bersih di 320/390/768/1280.
- 14 halaman lain bersih di 320/390 px sejak awal.

### Berubah

- `src/pages/admin/AdminSystemPage.tsx`: dua grid `md:grid-cols-2` diberi `grid-cols-1`.
- `src/lib/admin-layout-responsive.test.ts`: +1 tes mengunci kedua grid halaman sistem.
- Tes total 1039 -> **1040 lulus**.

### Dijalankan

- Matriks: 15 halaman x 320/390 bersih setelah perbaikan; `/admin/sistem` diulang di 320/390/768/1280 - bersih, 0 error konsol.
- `npm run lint` exit 0; `npm test` **1040 lulus, 0 gagal**; `npm run build` exit 0.
- Commit `e35a9de` (perbaikan + tes), `9be7645` (build), `4c6b7fe` (metadata).
- Uji mutasi M203 (grid skeleton sistem dikembalikan tanpa `grid-cols-1`) -> tes gagal (menggigit), lalu dipulihkan.

### Belum terbukti

- 16 halaman admin sudah diukur, tetapi halaman publik/pelanggan dan beberapa halaman admin dalam yang butuh data khusus belum seluruhnya.
- Hanya Chromium, hanya level halaman, sesi admin memakai salinan data lokal; produksi tetap GET-only.

### Addendum: bukti deploy produksi `f14f168`

- Commit perbaikan `e35a9de`, build `9be7645`, metadata `4c6b7fe`, dan docs `f14f168` di-push ke `origin/main` (`c991d97..f14f168`, `PUSH_EXIT=0`).
- `GET https://in-torma.vercel.app/api/health?cb=...` mengembalikan `ok:true`, `db:"postgres"`, `build.commit:"f14f168b"`, `build.builtAt:"2026-12-23T14:31:28.397Z"`.
- `GET /` HTTP 200 (`assets/index-CauhLkrA.js`); chunk `assets/AdminSystemPage-D9a9qoEh.js` (12.175 byte, HTTP 200) memuat `grid-cols-1` - perbaikan layout benar-benar ter-deploy.
- Semua verifikasi produksi hanya memakai `GET`; tidak ada data produksi yang ditulis. Layout produksi dengan sesi admin nyata tidak diukur (pengukuran interaktif tetap lokal).
- Verifikasi di atas terikat pada deployment `f14f168` sebelum addendum ini di-push; setelah addendum di-push, `GET /api/health` cukup dipastikan tetap `ok:true` karena tidak ada kode aplikasi yang berubah.

---

## Putaran: matriks layout halaman pelanggan (lanjutan C1)

### Tujuan

Melengkapi pengukuran responsif ke sisi pelanggan dengan alat yang sama (Chromium/CDP, sesi admin lokal tetap dipakai untuk menyetel token agar halaman admin tidak ter-logout).

### Hasil terukur

- 8 halaman pelanggan (`/`, `/katalog`, `/order`, `/lacak`, `/pesan`, `/ulasan`, `/faq`, `/notifikasi`) x 4 lebar (320/390/768/1280) = **32 kombinasi bersih**: `scrollWidth === clientWidth`, 0 error konsol.
- 4 halaman tambahan (`/kalkulator`, `/chat`, `/hadir/0001`, `/nota/INT-231226001`) x 320/390 = **8 kombinasi bersih**.
- Tidak ada overflow yang perlu diperbaiki pada putaran ini, jadi tidak ada perubahan kode.

### Dijalankan

- Tidak ada perubahan kode, tes, atau artefak build; hanya dokumen ini dan tabel rencana yang diperbarui.
- Alat pengukur: `admin-layout-check.mjs` di folder temp (bukan repo) dengan daftar route/lebar dari environment.

### Belum terbukti

- Halaman pelanggan lain di luar daftar (mis. alur pembayaran Midtrans, halaman unduh, detail katalog/varian) belum diukur, begitu pula halaman publik di 768/1280 untuk kalkulator/chat/hadir/nota.
- Hanya Chromium; hanya level halaman; data dari salinan store lokal; tangkapan layar tidak ditinjau manusia.

---

## Putaran: konsol mockup bersih (C3)

### Tujuan

Menghapus peringatan konsol yang muncul di log dev server saat halaman mockup dibuka: `THREE.Color: Unknown color model var(--accent)`, `THREE.WebGLShadowMap: PCFSoftShadowMap has been removed`, dan `GSAP target ... not found`. Dua yang pertama adalah cacat nyata (warna diam-diam salah, opsi renderer usang), bukan sekadar noise.

### Berubah

- `src/lib/theme-color.ts` (baru): `resolveThemeColor(value, fallback)` - mengembalikan warna konkret apa adanya, menyelesaikan `var(--nama[, fallback])` lewat `getComputedStyle` bila DOM ada, dan memakai fallback di lingkungan tanpa DOM (tes/SSR).
- `src/components/ui/Mockup3D.tsx`: keempat material aksen memakai `accentColor()` (bukan `'var(--accent)'`), dan `THREE.PCFSoftShadowMap` diganti `THREE.PCFShadowMap`.
- `src/components/ui/PrintMockup.tsx`: timeline hanya menganimasikan target yang benar-benar ada (`has(PRODUCT)`, `[data-shadow]`, `[data-dim="w"]`, `[data-dim="h"]`) sehingga tampilan yang tidak punya elemen 2D tidak memicu peringatan GSAP.
- Tes (+7, total 1040 -> 1047): 4 tes `theme-color` (warna konkret, fallback tanpa DOM, nilai kosong, var bersarang tidak ditebak) dan 3 penjaga sumber (`mockup-console-ui.test.ts`).

### Dijalankan

- `node scripts/recovery/restore-mutations.mjs --check` -> bersih sebelum/sesudah.
- `npm run lint` exit 0; `npm test` **1047 lulus, 0 gagal**; `npm run build` exit 0.
- Commit `e7a3db3`, build `871376f`, metadata `9de7098`.
- Uji mutasi M204-M207 (masing-masing menggigit, lalu dipulihkan): material kembali `var(--accent)`, `PCFSoftShadowMap`, penjaga target shadow dihapus, fallback inline `var(--x, #warna)` diabaikan.
- Browser lokal (Chromium/CDP, dev server `localhost:3313`, data temp): `/kalkulator` - canvas WebGL ter-mount (1), **0 peringatan konsol** (sebelumnya GSAP/THREE memperingatkan di halaman ini). Karena canvas benar-benar ada, hasil nol bukan cek kosong.

### Belum terbukti

- Peringatan GSAP dengan target string kosong (`GSAP target  not found`) belum ditelusuri ke sumbernya; putaran ini hanya menutup target yang diketahui dari PrintMockup.
- Warna aksen dibaca saat adegan dibangun; mengganti tema tanpa rebuild adegan bisa membuat warna lama bertahan sampai mockup dimuat ulang.
- Hanya Chromium; tampilan 3D tidak dinilai secara visual oleh manusia.

### Addendum: bukti deploy produksi `f2bdc54`

- Commit `e7a3db3` (perbaikan + tes), `871376f` (build), `9de7098` (metadata), dan docs `f2bdc54` di-push ke `origin/main` (`b3489fe..f2bdc54`, `PUSH_EXIT=0`).
- `GET https://in-torma.vercel.app/api/health?cb=...` mengembalikan `ok:true`, `db:"postgres"`, `build.commit:"f2bdc546"`, `build.builtAt:"2026-12-23T14:55:42.283Z"`.
- `GET /` HTTP 200 (`assets/index-DMsb3NFr.js`). Chunk `CalculatorPage` mengimpor `assets/Mockup3D-P2flFmWX.js` (HTTP 200, 626.376 byte) yang memuat `shadowMap.type=1` (PCFShadowMap) dan `getPropertyValue` (resolusi warna tema), tanpa `color:'var(--accent)'`.
- Catatan verifikasi: string `PCFSoftShadowMap` tetap ADA di chunk karena itu bagian dari kode peringatan deprecation three.js, bukan pemakaian kita - jadi keberadaan string saja tidak membuktikan apa pun; buktinya adalah `shadowMap.type=1`.
- Semua verifikasi produksi hanya memakai `GET`; tidak ada data produksi yang ditulis.
- Verifikasi di atas terikat pada deployment `f2bdc54` sebelum addendum ini di-push; setelah addendum di-push, `GET /api/health` cukup dipastikan tetap `ok:true` karena tidak ada kode aplikasi yang berubah.

---

## Penggantian seluruh ikon UI ke Icons.d2studio.dev (`@icons-d2/react`, 2026-12-24)

### Permintaan

Pemilik: "clone repo https://github.com/BEEYOGS/intorma.git" lalu "Ganti semua icon dengan icon dari Icons.d2studio.dev".

Repo di-clone ke `intorma/` pada `main` `5ae3bb4`. Penggantian ikon dan perbaikan tipe/gerbang lint digabung dalam satu commit lokal (belum di-push).

### Perubahan

- **Dependensi:** `lucide-react` dihapus, `@icons-d2/react@^0.1.0` ditambahkan. Diff `package-lock.json` hanya menyentuh dua paket tersebut.
- **Adaptor pusat:** `src/components/ui/d2-icons.ts` memetakan seluruh 172 nama ekspor ikon lama ke `@icons-d2/react/vadivam` (set garis, bawaan stroke 2) memakai nama asli atau alias; satu ikon tanpa padanan Vadivam (`FlipHorizontal2`) memakai `FlipHorizontalLinear` (Solar) dari root `@icons-d2/react`. Tipe `LucideIcon` diganti `IconComponent`.
- **Batas klien Next.js:** `src/components/ui/d2-icons-client.ts` (`'use client'`) mengekspor ulang 10 ikon untuk 3 Server Component (`app/page.tsx`, `app/download/page.tsx`, `app/paket/page.tsx`).
- **Pemakai:** 144 berkas sumber di `src/` dan `app/` sekarang mengimpor adaptor, tanpa sisa impor `lucide-react` (diverifikasi `git grep`).
- **Isi bintang/hati:** karena setiap `<path>` ikon d2 membawa `fill="none"`, kelas `fill-*` pada `<svg>` tidak mengisi apa pun. Semua pemakaian bintang/hati yang diisi diubah ke selektor anak `[&_path]:fill-current` / `[&_path]:fill-[var(--token)]` (mis. `HomeVariants.tsx` memakai `style={{ color: onColor }}`).
- **Metadata:** `components.json` tidak lagi menyebut `iconLibrary: "lucide"` (field dihapus, bukan diisi nilai enum yang tidak sah); baris ikon `docs/INTORMA_TECH_AUDIT.md` diperbarui.
- **Tes penjaga baru:** `src/lib/icon-library.test.ts` (6 tes) mengunci dependensi, tidak adanya impor `lucide-react`, hanya adaptor pusat yang menyentuh `@icons-d2/react`, markup `data-icon` + `className`, penskalaan `strokeWidth`, dan larangan `fill-*` langsung pada `<Star>`/`<Heart>`.

### Dijalankan

- `npx tsx --test src/lib/icon-library.test.ts` → 6 lulus, 0 gagal.
- `npm test` (sebelum 9 tes kontrak data Next ditambahkan) → 1222 lulus, 0 gagal.
- `npm run build` → exit 0 (Vite web + API); `api/index.js` ikut diregenerasi oleh `build:api`.
- `npm run next:build` → exit 0; HTML pra-render `.next/server/app/paket.html` dan `.next/server/app/download.html` memuat `data-icon` (`check`, `menu`, `sparkles`; `file-check`, `printer`, `smartphone`), membuktikan batas `'use client'` untuk ikon d2 di Server Component lolos build.
- Uji mutasi (dipulihkan otomatis oleh `scripts/recovery/mutate.mjs`):
  - `Footer.tsx` dikembalikan mengimpor `lucide-react` → tes penjaga gagal seperti seharusnya.
  - `ReviewForm.tsx` memakai `fill-[var(--warning)]` pada `<Star>` → tes penjaga gagal seperti seharusnya.
  - `node scripts/recovery/restore-mutations.mjs --check` → bersih (exit 0).
- Browser lokal (Vite dev server `http://localhost:3000`, Chromium): `/`, `/ulasan`, `/katalog`, `/paket`, `/download` dirender dengan **0 `<svg>` berkelas `lucide`**, semua ikon memiliki `data-icon`, bintang terisi (`fill` terhitung bukan `none`) pada halaman yang menampilkannya, `scrollWidth - clientWidth = 0`, dan **0 error konsol**.
- `npm run lint` (`tsc --noEmit`) — semula **exit 1, 62 error TS di 46 berkas** (ketidakcocokan tipe lama wilayah migrasi Next/data `Order`, tidak ada yang menyebut ikon). Diperbaiki di putaran lanjutan di bawah; akhirnya **exit 0**.

### Putaran lanjutan: perbaikan tipe & kontrak data Next (lint hijau)

- **Saldo pembayaran:** 7 pemanggil Next `computePaymentBalance(order)` diubah memetakan `{ total: order.price, paid: order.paid }` (menghapus `dpAmount` dari field `Order` yang tidak ada): `app/admin/analitik/page.tsx`, `app/admin/owner/page.tsx`, `app/admin/page.tsx`, `app/admin/pembayaran/page.tsx`, `app/admin/pesanan/[code]/page.tsx`, `app/nota/[kode]/page.tsx`, `app/api/admin/orders/[code]/export/route.ts`. `analitik` memakai `metrics.avgPrice` (bukan `avgOrderValue` yang tidak ada).
- **Field Order lama:** `service_name` diganti `service_label` di halaman Next (`deadline`, `studio`, `pembayaran`, `portal`) dan `src/lib/csv-roster.ts`; `app/nota/[kode]/page.tsx` menampilkan `service_label` dan `brief` (bukan `note`).
- **Status pembayaran:** `payment_status: 'verified'` yang ditolak skema diganti `'approved'` di `app/admin/pembayaran/page.tsx`, `app/admin/pesanan/[code]/page.tsx`, dan `app/api/admin/orders/bulk/route.ts`.
- **Duplikat pesanan Next:** `app/api/admin/orders/[code]/duplicate/route.ts` kini mencari `Service` asal lalu memanggil `createOrder` dengan kontrak saat ini (`service`, `brief`, `fileLink`, `snapshot`, dll.); mengembalikan 409 bila layanan asal tidak ditemukan.
- **Promo Next:** `app/api/admin/promos/route.ts` memetakan tipe `flat` → `fixed` (tipe nyata `PromoCode`) dan mengisi `description` wajib.
- **Layanan Next:** `app/api/admin/services/route.ts` dan `[id]/route.ts` memetakan `unit` → `unit_label`, menormalkan `pricing_model` (`area`/`per_unit`/lainnya → `flat`), dan mengisi seluruh field `Service` yang diwajibkan tipe (`min_price`, `min_qty`, `max_qty`, `round_to`, `min_area_m2`, `requires_file`, `sort`, `price_note`, `option_groups`).
- **Anotasi tipe:** `Review | null` pada moderasi ulasan Next; fallback `InboxThread[]` pada `app/api/inbox/route.ts` dan `server/routes/inbox.ts`; `QuoteSnapshot | null` pada `server/routes/orders.ts`; parameter `mode: string` pada `plugins/build-info.ts`; cast `process.env as Record<string, string | undefined>` untuk 25 penugasan `NODE_ENV` di 21 berkas tes (menghindari `readonly` dari tipe Next); anotasi array kosong di 5 berkas tes.
- **Tes penjaga baru:** `server/next-data-contract.test.ts` (9 tes) mengunci pemetaan saldo, `service_label`/`brief`/`avgPrice`, status `approved`, promo `flat→fixed`, bentuk `Service`, kontrak duplikat, fallback `InboxThread[]`, dan `QuoteSnapshot | null`.

### Dijalankan (gabungan)

- `npm run lint` → **exit 0** (setelah perbaikan 62 error tipe di atas).
- `npm test` → **1231 lulus, 0 gagal** (1216 baseline + 6 tes ikon + 9 tes kontrak data Next).
- `npm run build` → exit 0 (Vite web + API).
- `npm run next:build` → exit 0.
- Uji mutasi ikon (dipulihkan otomatis oleh `scripts/recovery/mutate.mjs`): `Footer.tsx` mengimpor `lucide-react` → tes gagal; `ReviewForm.tsx` memakai `fill-[var(--warning)]` pada `<Star>` → tes gagal; `restore-mutations.mjs --check` bersih.

### Addendum uji mutasi (commit `15afec8`)

13 mutasi pada kode yang sudah di-commit dijalankan dengan `scripts/recovery/mutate.mjs --test server/next-data-contract.test.ts`; **13/13 menggigit** (tes gagal seperti seharusnya) dan dipulihkan otomatis:

- M209 `deadline` kembali membaca `service_name`; M210 `owner` mengirim `Order` langsung ke `computePaymentBalance`; M211 `nota` kembali membaca `order.note`.
- M212/M220 status pembayaran kembali `'verified'`; M213 promo mengirim tipe `flat` mentah; M214/M221 `unit_label` layanan dikosongkan.
- M215 duplikat kembali memakai `service_id` lama; M216/M217 fallback inbox kehilangan anotasi `InboxThread[]`; M218 snapshot kembali tanpa tipe; M219 analitik kembali ke `avgOrderValue`.

`node scripts/recovery/restore-mutations.mjs --check` → bersih (exit 0). Setelah pemulihan, gerbang penuh dijalankan ulang: `npm run lint` exit 0, `npm test` **1231 lulus, 0 gagal**, `npm run build` exit 0.

### Belum terbukti / terbuka (diperbarui)

- Uji perilaku runtime endpoint Next (`duplicate`, `bulk mark_paid`, `promos`, `services`) terhadap database nyata belum dilakukan; yang terbukti adalah tipe, tes penjaga sumber, uji mutasi, dan build Next.
- Belum ada `git push` maupun deploy produksi; verifikasi produksi hanya boleh `GET` dan belum dilakukan.
- Tampilan ikon belum ditinjau manusia di semua halaman admin/pelanggan; pemeriksaan browser putaran ini terbatas pada 5 rute Vite publik di atas, belum seluruh rute admin dan belum halaman Next.js saat runtime (`next:start`).

---

## Kartu BCA bergaya kartu hitam Mastercard (2026-12-24)

### Permintaan

Pemilik produk: "kayak gini aja kartu saya pun martercard juga asli nya" dengan referensi kartu hitam digibank by DBS "Black" World Mastercard (chip emas beraksen merah, nomor putih timbul, latar panel gelap, tanda Mastercard). Kartu BCA di beranda dan halaman Lacak disesuaikan ke arah tersebut tanpa mengubah data rekening, URL, alur pembayaran, label aksesibilitas, maupun ukuran fisik.

### Perubahan

- **Desain kartu (`src/components/ui/BcaBankCard.tsx`, `src/index.css`)**:
  - Depan & belakang berlatar hitam berpanel (gradien + garis panel halus), chip emas 2,45rem dengan aksen merah-ke-emas di tengah, nomor rekening putih timbul, logo bank putih, dan tanda Mastercard dekoratif (`role="img"`, `aria-label="Mastercard"`) di kanan bawah. Wordmark `in.torma` tetap ada di kiri atas.
  - Sisi belakang: pita atas gelap, panel verifikasi dengan garis aksen emas, salinan peringatan konfirmasi, tombol Salin / Konfirmasi (`/lacak`) / Depan tetap `h-11`.
  - Perilaku tetap: salin nomor + toast + label "Disalin", balik kartu dengan spring, fokus pindah ke tombol sisi baru, `inert`/`aria-hidden` pada sisi tersembunyi.
- **Skala panggung beranda**: bingkai tetap 8,7 × 5,5 cm; komponen hanya memperbesar proporsional sampai 11,6 cm (skala maks 4/3) bila berada di `.bca-home-card`, dan tetap dibatasi ≤ 1 di kartu pembayaran. Override lama `.bca-home-card .bca-card-frame { width:100%; height:100% }` dihapus.
- **Overflow beranda**: `<section>` pembayaran diberi `overflow-x-clip` agar cahaya dekoratif `-inset-12` tidak lagi membuat gulir horizontal di 320/390 px.
- **Tes**: `src/lib/ui-ux-hardening.test.ts` +3 tes (gaya kartu hitam/chip/Mastercard, skala panggung beranda tanpa override bingkai, `overflow-x-clip`) dan `src/lib/bca-card-physical.test.ts` diperbarui dengan angka CDP terbaru (ambang kartu pembayaran penuh 360 px ke atas).
- `api/index.js` diregenerasi lewat `npm run build`.

### Verifikasi (dijalankan)

- `npm run lint` → exit 0.
- `npm test` → **1234 lulus, 0 gagal** (sebelum mutasi dan diulang setelah pemulihan mutasi).
- `npm run build` → exit 0 (Vite web + API, `api/index.js` 574,68 kB).
- `npm run next:build` → exit 0.
- **CDP Chrome headless** (`bca-cdp.mjs`, beranda + `/lacak/INT-011226002`, depan & belakang, lebar 320/360/375/390/768/1280):
  - `scrollWidth === clientWidth` di semua lebar (tidak ada gulir horizontal halaman).
  - Kartu pembayaran: 320 px → 289,99×183,32 px (skala 0,8819); ≥360 px → 328,81×207,86 px (skala 1, tepat 8,7×5,5 cm).
  - Panggung beranda: 320 → 295,99×187,11 (0,9002); 360 → 1,0218; 375 → 1,0675; 390 → 1,1131; 768/1280 → 438,41×277,14 (1,3333 = 11,6 cm).
  - Semua `face` overflowX/overflowY 0 (setelah perbaikan padding depan 11px); tombol di dalam kartu tinggi visual 44–58,7 px; tidak ada tombol/teks keluar dari bingkai.
  - Tema terang 390 px (beranda + lacak, depan & belakang): overflow 0, tampilan kartu tetap gelap dan terbaca.
- **Interaksi CDP** di 390 px: klik Salin menyalin `8171700213` (clipboard distub), label berubah "Disalin" lalu kembali "Salin", toast muncul; Enter pada tombol Balik memutar kartu dan memindahkan fokus ke tombol "Depan", Spasi memutar balik dan mengembalikan fokus; `inert`/`aria-hidden` bergantian benar; tautan Konfirmasi menuju `/lacak`; 0 error konsol.
- **Screenshot** diperiksa untuk beranda 320/390/1280 dan lacak 320/390 (depan & belakang) serta tema terang 390.

### Uji mutasi (setelah commit `83a8a5f` dan `20112f6`)

Dijalankan dengan `scripts/recovery/run-mutation.mjs` (pulih byte-identik di blok `finally`), **6/6 menggigit**:

- M222 cabang skala panggung beranda dihapus → penjaga skala gagal.
- M223 override `.bca-home-card .bca-card-frame` dikembalikan → penjaga gaya/skala gagal.
- M224 `overflow-x-clip` bagian pembayaran beranda dihapus → penjaga overflow gagal.
- M225 lingkaran kuning Mastercard diubah hitam → penjaga Mastercard gagal.
- M226 kompensasi tinggi tombol `calc(44px / var(--bca-scale, 1))` diganti `2.75rem` → 2 tes gagal.
- M227 `max-width` slot panggung beranda dikembalikan 8,7 cm → penjaga panggung gagal.

`node scripts/recovery/restore-mutations.mjs --check` → bersih (exit 0). Setelah pemulihan gerbang penuh dijalankan ulang: `npm run lint` exit 0, `npm test` **1234 lulus, 0 gagal**, `npm run build` exit 0, `npm run next:build` exit 0.

### Belum terbukti

- Penilaian "lebih mirip referensi" bersifat visual subjektif; yang terukur hanya ukuran, overflow, interaksi, dan screenshot headless Chrome — belum ditinjau ulang oleh pemilik di perangkat nyata.
- Belum diuji di Safari/iOS atau perangkat Android fisik; khususnya `inert`, `backface-visibility`, dan clipboard nyata (penyalinan CDP memakai `navigator.clipboard` yang distub, bukan izin clipboard browser sungguhan).
- Tema terang hanya diukur di 390 px, belum di seluruh lebar.
- Wordmark dan tanda Mastercard adalah dekorasi kartu instruksi pembayaran studio sesuai permintaan pemilik, bukan penerbit kartu; tidak ada data kartu kredit/expiry palsu yang ditambahkan.
- Belum di-push dan belum diverifikasi di produksi.

### Perbaikan kartu buram (2026-12-24, commit `f8f9d9b`)

**Keluhan:** "kok blur" setelah kartu baru ter-deploy.

**Penyebab:** panggung beranda memperbesar bingkai 8,7 cm dengan `transform: scale(1.3333)`. Peramban merasterisasi isi kartu pada ukuran tata letak 1x lalu memperbesarnya di kompositor, sehingga nomor rekening, logo, dan wordmark tampak buram. Terkonfirmasi dengan membandingkan screenshot CDP 1280 px pada ukuran visual identik 438×277 px: versi transform scale buram, versi zoom tajam.

**Perbaikan:**
- `BcaBankCard.tsx`: skala bingkai memakai `zoom: scale` (zoom tata letak, rasterisasi ulang pada ukuran akhir) menggantikan inline `transform: scale()`.
- `index.css`: fallback `@supports not (zoom: 1) { .bca-card-frame { transform: scale(var(--bca-scale, 1)); } }` untuk peramban tanpa zoom; aturan kompensasi 44px tidak berubah.
- `ui-ux-hardening.test.ts`: tes baru "kartu BCA diskalakan dengan zoom tata letak agar teks tidak buram" (total tes +1).

**Verifikasi (setelah pemulihan mutasi):**
- `npm run lint` exit 0; `npm test` **1235 lulus, 0 gagal**; `npm run build` exit 0; `npm run next:build` exit 0.
- CDP 320/390/1280 beranda + lacak depan/belakang: ukuran bingkai = slot (320 beranda 296×187,13 skala 0,9002; 390 beranda 365,98×231,38 skala 1,1131; 1280 beranda 438,42×277,16 skala 1,3333; lacak 320 290×183,33 skala 0,8819; lacak 360+ 328,81×207,86 skala 1), overflow 0, tombol visual 44–58,7 px, halaman tanpa gulir horizontal.
- Interaksi 390: salin, Enter/Space balik, fokus, `inert`/`aria-hidden`, 0 error konsol.
- Screenshot 1280 depan/belakang kini tajam.
- Uji mutasi M228 (kembali ke transform scale), M229 (fallback @supports dihapus), M230 (kompensasi 44px dihapus): 3/3 menggigit; `restore-mutations.mjs --check` bersih; gerbang penuh diulang hijau.

**Belum terbukti:**
- Diuji di Chrome headless (Blink). Perilaku `zoom` + 3D flip/tilt di Safari/iOS dan Firefox belum diverifikasi; fallback transform hanya menjaga ukuran, bukan ketajaman.
- Belum diperiksa di perangkat nyata; persepsi "tajam" pada layar DPR tinggi belum diuji.

---

## Phase 7 - Lampiran pada pesan percakapan pesanan (`f65b145`, 2026-12-25)

### Permintaan / konteks

Backlog P3 Phase 7 menyisakan lampiran pada percakapan pesanan: lampiran melekat pada
PESAN (bukan pesanan), sehingga kepemilikan berkas mengikuti `uploads.owner_wa` nomor WhatsApp
pelanggan yang mengirim pesan; admin (studio) boleh melampirkan berkas apa pun.

### Perubahan

- **Backend** `server/routes/orders.ts`:
  - `GET /api/orders/:code/messages` mengembalikan `attachment` lengkap dengan URL unduhan bertanda tangan HMAC
    (`/api/upload/<code>?t=<token>` dari `uploadFileAccessToken`).
  - `POST /api/orders/:code/messages` menerima `attachmentCode` (pola `^[A-Za-z0-9_-]{2,64}$`), menolak 404 bila berkas tidak ada,
    403 bila pelanggan melampirkan berkas yang `owner_wa`-nya bukan nomor WhatsApp-nya sendiri.
  - Pesan boleh hanya berisi lampiran (body kosong sah bila ada lampiran); batas panjang teks 2000 karakter tetap berlaku.
- **Data** `db/migrations/0018-order-message-attachments.sql` + `.down.sql`:
  - Aditif: 4 kolom `attachment_code/name/mime/size` di `order_messages`.
  - Menemukan dan mengonvergensi penyimpangan lama: migrasi `0001` membuat `order_messages` bentuk lama
    (`studio boolean`, `read_at`) sedangkan runtime memakai `sender`, `read_by_customer_at`, `read_by_studio_at`.
    Migrasi 0018 menambah kolom runtime, mem-backfill dari bentuk lama (tanpa menimpa nilai baru; pesan pelanggan -> `read_by_studio_at`,
    pesan studio -> `read_by_customer_at`), lalu menambah kolom lampiran. Database yang dibangun hanya dari migrasi kini bisa dipakai runtime.
  - `ensureNeonSchema()` di `server/store.ts` diselaraskan (DDL + backfill yang sama), diuji paritas/konvergensi lewat PGlite.
- **Bug produksi yang ikut diperbaiki** `server/store.ts` `getUploadByCode()`:
  - Jalur Postgres sebelumnya tidak memilih kolom `owner_wa`, `claimable_until`, `claimed_by_order`, `created_at`.
    Akibatnya cek kepemilikan lampiran membandingkan `undefined`, sehingga di Neon SEMUA lampiran pelanggan ditolak 403
    (jalur cadangan JSON tidak menunjukkan gejala). Ini juga memperbaiki lampiran chat umum di produksi.
  - Ditambahkan hook uji `setStoreSqlForTests(sql)` agar `storeRepo` bisa diuji terhadap PGlite (SQL asli), bukan hanya JSON.
- **UI** `src/components/ui/OrderConversation.tsx`:
  - Tombol "Lampirkan" membuka input file tersembunyi berlabel; unggah memakai alur Drive bertanda tangan yang sama dengan chat
    (`/api/upload/session` -> `/api/drive/init-upload` -> PUT -> `/api/drive/finalize-upload`), menampilkan kartu lampiran pending
    (nama ukuran + pratinjau gambar) dengan tombol buang 44px.
  - Tombol Kirim aktif untuk pesan lampiran-saja walau teks kosong; `sendOrderMessage(code, body, customerWa, attachmentCode)`.
  - Bubble pesan menampilkan kartu lampiran: gambar dengan pratinjau (fallback teks bila gagal dimuat, `onError`), tautan
    unduh bertanda tangan `target="_blank" rel="noopener noreferrer"`, `aria-label="Unduh <nama> (<ukuran>)"`, nama panjang
    di-truncate (`min-w-0 truncate`) tanpa overflow, tinggi tautan `min-h-11` (44px).
  - Target sentuh 44px untuk Lampirkan/Buang lampiran (visual 36px diperluas `before:-inset-1`), Muat ulang (`before:-inset-1`),
    quick reply (`before:-inset-y-[9px]`), tombol Kirim `min-h-11`; teks fallback di dalam bubble mewarisi warna bubble
    (`--on-accent`), bukan `--text-muted`.
  - Penjaga balapan: `uploadGenRef` + `activeCodeRef` membuang hasil unggahan yang selesai setelah pengguna berpindah pesanan.
- **Tipe & API** `src/lib/types.ts`, `src/lib/api.ts`: `OrderMessage.attachment?: ChatMessageAttachment | null`, parameter opsional `attachmentCode`.
- **Tes baru (+11 tes; 1235 -> 1246)**:
  - `server/routes/order-messages.test.ts` (1 tes integrasi): kode tidak sah 400, berkas hilang 404, berkas nomor lain 403,
    pesan orang lain 404, lampiran-saja + body kosong 201 + URL HMAC, body kosong tanpa lampiran 400, teks >2000 400,
    GET riwayat memuat URL bertanda tangan, unduhan bertanda tangan lolos cek tanda tangan (503 karena Drive tak dikonfigurasi),
    tanpa tanda tangan 403, admin boleh melampirkan berkas pelanggan.
  - `server/store-pg-uploads.test.ts` (2 tes PGlite): `getUploadByCode` membaca `owner_wa` (jalur SQL); `createOrderMessage`/`getOrderMessages` menyimpan dan membaca lampiran.
  - `server/order-message-schema.test.ts` (3 tes PGlite): DDL `ensureNeonSchema` menambah kolom lampiran walau `orders` sudah ada;
    migrasi 0018 mengonvergensi bentuk lama 0001 tanpa kehilangan data (dijalankan dua kali, idempoten); DDL runtime = migrasi 0018.
  - `src/lib/order-conversation-attachments.test.ts` (5 tes guard sumber): kartu lampiran bertanda tangan/ARIA/fallback;
    kontrol lampiran 44px + label; pesan lampiran-saja diteruskan ke API; guard balapan ganti pesanan; bubble memakai `--on-accent`.
- `api/index.js` diregenerasi lewat `npm run build` (metadata commit di `3808c13`).

### Verifikasi (dijalankan)

- `npm run lint` -> exit 0.
- `npm test` -> **1246 lulus, 0 gagal** (dijalankan sebelum mutasi dan diulang setelah pemulihan mutasi).
- `npm run build` -> exit 0 (web + API, `api/index.js` 579,63 kB).
- `npm run next:build` -> exit 0.
- **CDP Chrome headless** terhadap server lokal `http://127.0.0.1:3311` (data temp terisolasi, order `INT-251226001`, 3 pesan berlampiran):
  - 320/390/768/1280px tema gelap + 390px tema terang: `scrollWidth === clientWidth` (tanpa gulir horizontal), 0 kontrol percakapan < 44px
    (`SMALL(<44): none`), tautan unduh 44px tinggi (194,7/192,7/162,6 x 44), tombol Lampirkan 44x44, Muat ulang 44x44, quick reply >= 44px,
    Kirim 80,6x48, `target=_blank`, `rel=noopener noreferrer`, `aria-label` menyebut nama + ukuran, nama panjang ter-truncate.
  - Flow 390px: unggah melalui mock batas jaringan Drive (`/api/upload/session`, `/api/drive/init-upload`, PUT, `/api/drive/finalize-upload` -> `uUIOWN02`)
    menampilkan kartu pending `foto-brief.png`, tombol Kirim aktif walau draft kosong, `POST /api/orders/INT-251226001/messages` ke server lokal nyata
    membalas 201, bubble baru memuat `<img>` + tautan `?t=` bertanda tangan; setelah reload data tetap ada (6 tautan unduhan, terakhir `Unduh foto-brief.png`).
  - 0 error aplikasi di konsol; satu log 503 adalah permintaan gambar pratinjau ke `/api/upload/...` karena Drive lokal tidak dikonfigurasi (diharapkan).
  - Screenshot diperiksa: `chat-320-dark`, `chat-390-dark`, `chat-390-light`, `chat-390-pending`, `chat-390-sent` (tidak ada overflow, bubble terbaca di kedua tema).
- **Produksi (setelah push `f65b145` + `3808c13`)**: `GET https://in-torma.vercel.app/api/health` ->
  `ok:true`, `db:"postgres"`, `drive:true`, `build.commit:"3808c13d"`, `builtAt:"2026-12-25T02:13:05.064Z"`
  (hanya GET, tanpa menyentuh data produksi).

### Uji mutasi (setelah commit `f65b145`, spesifikasi di luar repo, dipulihkan otomatis)

Dijalankan dengan `scripts/recovery/run-mutation.mjs` (memverifikasi teks target benar-benar berubah, memulihkan byte-identik di `finally`); **6/6 menggigit**:

- M231 pengecekan kepemilikan `owner_wa` di `server/routes/orders.ts` dihapus -> permintaan lampiran berkas nomor lain 201 (diharapkan 403).
- M232 aturan body kosong-sah-bila-ada-lampiran dibatalkan -> pesan lampiran-saja 400 (diharapkan 201).
- M233 URL lampiran tidak lagi bertanda tangan HMAC -> penjaga regex `?t=` gagal.
- M234 `getUploadByCode` jalur Postgres mengembalikan `owner_wa: null` -> tes PGlite gagal (`null` vs `6281200000021`).
- M235 backfill migrasi 0018 menukar `read_by_studio_at`/`read_by_customer_at` -> tes konvergensi gagal.
- M236 `mapPgOrderMessage` membuang lampiran -> tes PGlite lampiran pesanan gagal (`undefined` vs `uPGSQL01`).

`node scripts/recovery/restore-mutations.mjs --check` -> bersih (exit 0). Gerbang penuh diulang setelah pemulihan: `npm run lint` exit 0, `npm test` 1246 lulus 0 gagal, `npm run build` exit 0.

### Belum terbukti

- `getUploadByCode` jalur Postgres diuji dengan PGlite/WASM (engine Postgres asli, migrasi 0001-0018 dijalankan berurutan), belum dijalankan terhadap database Neon produksi. `GET /api/health` produksi mengonfirmasi deploy `3808c13d` hidup dan terhubung ke Postgres, tetapi tidak membuktikan bentuk skema/isi tabel `uploads`/`order_messages` di Neon.
- Unggahan Drive nyata di browser belum diuji pada putaran ini: server lokal `driveEnabled=false`, sehingga alur unggah UI diuji dengan mock di batas jaringan Drive. Jalur server `/api/drive/*` sudah diuji tes integrasi sebelumnya.
- Belum ada pengiriman pesan nyata di produksi (verifikasi produksi hanya GET); bukti 201 hanya dari server lokal.
- Belum diuji di Safari/iOS/Android fisik atau pembaca layar; pengukuran 44px memakai hit box/`getBoundingClientRect` di Chrome headless.
- Satu pesan hanya mendukung satu lampiran (belum multi-lampiran).

---

## Putaran: matriks layout sisa route + overflow Varian A & nota (lanjutan C1, `07813e6`, 2026-12-25)

### Tujuan

Melanjutkan C1 ke seluruh route SPA yang belum masuk matriks: 28 route admin (termasuk `/admin/ulasan`,
`/admin/batch`, `/admin/pesanan`, `/admin/pesan?view=inbox`, `/workspace`, `/admin/login`) dan 14 route
publik/pelanggan (varian A/B/C, `/masuk`, `/portal`, `/download`, `/favorit`, `/lacak/:code`,
`/track/:token`, `/acc/:token`, `/nota/:code`, `/chat`, `/pesan`) pada 320/390/768/1280 px.

### Temuan terukur (sebelum perbaikan)

- **172 kombinasi** diukur via Chromium/CDP dengan sesi admin OWNER lokal (data temp, order
  `INT-251226001` + proof/approval token). **170 bersih, 2 meluber:**
  - `/varian/a` di 320px: 334 > 320. Tablist filter (`flex gap-1.5`) berisi 4 tombol total ~312px
    tidak bisa membungkus; tersisa 288px (320 - 32 padding). Tombol tab juga hanya ~31px tinggi.
  - `/nota/INT-251226001` di 768px: 769 > 768. Bilah aksi `px-4 sm:px-0` membuat tombol
    "Cetak / Simpan PDF" menempel tepat di tepi kanan; `.comfort-target::before` (`inset: -2px`)
    memperluas area tangkap 2px keluar viewport. Di 1280 bilah dibatasi `max-w-[210mm]` dan
    terpusat sehingga tidak meluber; di 320/390 padding 16px menyerap perluasan.

### Perubahan

- `src/pages/customer/HomeVariants.tsx` (Varian A): tablist menjadi `flex flex-wrap gap-1.5`;
  tombol tab `inline-flex min-h-11 items-center` (44px, tetap satu baris di 390px, membungkus di 320px).
- `src/pages/customer/NotaPage.tsx`: kedua wadah `max-w-[210mm]` (bilah aksi dan formulir ulasan)
  memakai `px-4 min-[826px]:px-0`; ambang 826px = 210mm (793,7px @96dpi) + 2x16px gutter, sehingga
  padding hanya hilang saat kertas benar-benar muat dan tepi bilah sejajar kertas.
- `src/lib/layout-overflow-guards.test.ts` (baru, 2 tes): mengunci tablist `flex-wrap` + tombol
  `min-h-11`, dan memastikan tepat 2 wadah nota memakai `px-4 min-[826px]:px-0` tanpa `sm:px-0`.
  Tes total 1246 -> **1248 lulus**.

### Dijalankan

- Matriks CDP penuh setelah perbaikan: **172 kombinasi, 0 gagal** (`TOTAL 172 GAGAL 0`): semua
  `scrollWidth === clientWidth`, 0 error konsol.
- Matriks terarah 7 lebar (320/390/768/820/826/1024/1280) x 2 route terdampak + login:
  **21 kombinasi, 0 gagal**.
- `npm run lint` -> exit 0; `npm test` -> **1248 lulus, 0 gagal**; `npm run build` -> exit 0;
  `npm run next:build` -> exit 0.
- Commit perbaikan `07813e6`; metadata build `a4a88c2`.
- **Produksi** (setelah push `c034cac..a4a88c2`): `GET https://in-torma.vercel.app/api/health?cb=...`
  -> `ok:true`, `db:"postgres"`, `drive:true`, `build.commit:"a4a88c25"`,
  `builtAt:"2026-12-25T02:42:31.393Z"` (hanya GET).

### Uji mutasi (setelah commit `07813e6`)

Dijalankan dengan `scripts/recovery/run-mutation.mjs`, **3/3 menggigit**:

- M237 tablist Varian A kembali tanpa `flex-wrap` -> penjaga gagal pada assertion flex-wrap.
- M238 tombol tab Varian A kehilangan `min-h-11` -> penjaga gagal pada assertion 44px.
- M239 wadah nota kembali `sm:px-0` -> penjaga gagal (jumlah wadah `px-4 min-[826px]:px-0` tinggal 1, bukan 2).

`node scripts/recovery/restore-mutations.mjs --check` -> bersih (exit 0). Gerbang penuh diulang
setelah pemulihan: lint exit 0, test 1248 lulus 0 gagal, build exit 0.

### Belum terbukti

- Pengukuran hanya di Chromium headless; Safari/Firefox dan perangkat fisik belum diuji.
- Sesi admin yang diukur hanya role OWNER dengan data lokal temp; halaman admin dengan role lebih
  sempit, keadaan kosong/error/loading, modal, dan drawer belum dicakup.
- Route yang butuh state khusus hanya diuji satu kondisi: `/acc/:token` dan `/track/:token` memakai
  token lokal hasil seed; `/chat/:conversationId` dengan percakapan nyata belum diukur.
- Layout produksi dengan sesi admin nyata tidak diukur (verifikasi produksi tetap GET-only); bukti
  produksi terbatas pada health check.

---

## Inbox percakapan interaktif + regresi chat SQL 500 (2026-12-30, `842b4f0`..`5c138d5`, build `3b8a7ce`)

### Konteks

- Kegagalan muat inbox admin (`Terjadi kendala memuat data` / `Permintaan gagal (500)`) sudah
  diperbaiki di commit sebelumnya: `f903807` (perbaikan timestamp `safeIso`) dan `6728112`
  (cast `uuid::text` pada query chat Postgres). Keduanya sudah terverifikasi di produksi sebelum
  putaran ini.
- Putaran ini menulis ulang `ChatWorkspace` menjadi inbox interaktif ala WhatsApp/Discord dengan
  tetap memakai token Obsidian Geist Nyx v2. Tidak ada migrasi DB baru untuk UI ini.
- `src/components/payment/MidtransCheckoutPanel.tsx` (commit `0b86cd8`) diselaraskan dengan token
  v2 (ring pengganti `shadow-[0_...]`, `shadow-2xl` -> elevasi v2, `bg-white` -> token kontras v2)
  karena `obsidian-geist-v2.test.ts` di `main` gagal tanpanya. Tidak ada perubahan perilaku bayar.

### Perubahan

- **Helper murni baru** `src/lib/chat-inbox.ts`: filter/sortir percakapan (sematan lebih dulu lalu
  aktivitas terbaru), pencarian nama/nomor WA dengan varian `0`/`+62`/`62`/`8`, hitungan saringan,
  pengelompokan hari + gelembung per pengirim (jeda maks 5 menit), `mergeMessages` idempoten yang
  mengganti placeholder `local-<clientMessageId>` dengan pesan server, format/parse kutipan
  `> Nama: potongan\n\nisi`, pencarian dalam utas + segmen sorotan, sanitasi kutipan, draf & sematan
  per lingkup di localStorage dengan batas ukuran, serta label status sinkronisasi.
- **`src/components/chat/ChatWorkspace.tsx`** (ditulis ulang):
  - Tiga panel: daftar percakapan, utas, dan panel detail yang menjadi saudara statis di `xl` dan
    overlay + backdrop di bawah `xl`; di ponsel mulai dari daftar (seperti WhatsApp) kecuali ada
    `?chat=<id>` atau layar `>= 1024px`.
  - Pencarian daftar (`#chat-search`) + saringan `Semua/Belum dibaca/Aktif/Ditutup` dengan hitungan,
    sematan, pratinjau draf, pencarian nomor varian WA, dan buka percakapan dari nomor baru.
  - Utas: gelembung netral obsidian, kutipan balasan, pencarian dalam utas dengan `<mark>` + hitungan
    `n/m` + Enter/Shift+Enter, pemilih emoji, balasan cepat, lampiran drag-drop/tempel dengan pratinjau
    blob lokal, kirim lampiran-saja, pil "Pesan terbaru"/`N pesan baru`, muat pesan lama saat gulir ke
    atas, dan status sinkron.
  - Outbox gagal: kegagalan jaringan/server menyimpan pesan di outbox dengan tombol `Coba lagi`
    (memakai `clientMessageId` yang sama agar idempoten) dan `Hapus`.
  - Polling 10 detik hanya saat tab terlihat, guard `ticking` agar tidak menumpuk, dedupe pesan baru
    berdasarkan `id`/`client_message_id`, dan pembersihan utas lama saat berpindah percakapan.
  - Pintasan: `Ctrl/Cmd+K` di fase capture mengklaim fokus pencarian daftar (atau pencarian utas di
    ponsel) sebelum palet AdminShell dan menghormati `aria-modal`; `Alt+Panah` berpindah percakapan;
    `Escape` menutup berlapis (emoji -> balasan -> detail -> pencarian utas -> kueri -> aksi).
  - Target sentuh: tombol aksi gelembung `size-8` + `before:-inset-1.5` (44px) berada di luar
    gelembung (di samping pada `sm+`, dalam alur saat diketuk di ponsel); sematan `size-9` +
    `before:-inset-1`; pil `min-h-11`; tombol kembali/cari/detail/kirim `size-11`; chip saringan
    `h-11`; baris daftar `min-h-[72px]`; tombol detail `min-h-11`.
- **`src/pages/admin/AdminChatPage.tsx`**: tinggi inbox disesuaikan agar tidak tertutup navigasi bawah
  ponsel, judul mengecil di layar sempit, dan deskripsi panjang disembunyikan di bawah `md`.
- **Tes baru**:
  - `src/lib/chat-inbox.test.ts` (11 tes) untuk seluruh helper murni.
  - `src/lib/chat-inbox-ui.test.ts` (12 tes) penjaga sumber `ChatWorkspace`: filter/pencarian/draf/
    kutipan/outbox/polling/pencarian utas/pintasan/panel detail/gulir + tes target 44px dan
    daftar-dulu di ponsel.
  - `server/chat-store-pglite.test.ts` (3 tes): menjalankan SQL chat asli terhadap PGlite dengan dua
    bentuk skema (migrasi: `conversation_id text`; runtime: `uuid`) dan mengunci cast `::text` di
    `server/store.ts`.
- `api/index.js` diregenerasi lewat `npm run build` (commit metadata `3b8a7ce`); tidak diedit tangan.
- `android/` dan `skills-lock.json` tidak disentuh dan tetap untracked; `wip/0029-verified-absences`
  tidak disentuh.

### Verifikasi yang dijalankan

- **Gerbang penuh setelah pemulihan mutasi**:
  - `npm run lint` -> exit 0.
  - `npm test` -> **1511 lulus, 0 gagal** (naik dari 1510; termasuk 12 tes UI dan 3 tes PGlite).
  - `npm run build` -> exit 0 (web + API, `api/index.js` 875,40 kB).
  - `npm run next:build` -> exit 0.
- **Browser CDP Chrome headless** terhadap server dev lokal `http://127.0.0.1:3311` dengan store JSON
  terisolasi (`db:"local-json"`, dua percakapan seed, 35+ pesan, token HMAC lokal + role OWNER di
  localStorage): **66/66 pemeriksaan lulus** (`chat-inbox-verify.cjs`, screenshot diperiksa):
  - Desktop 1280: inbox termuat tanpa error state, panel `#111111` radius 6px hairline, tanpa
    `scrollWidth - clientWidth`, target sentuh >= 44px, muat pesan lama sampai 35 pesan, cari nama &
    nomor `0812`, Escape mengosongkan pencarian, saringan `Belum dibaca`/`Ditutup` + reset, pindah
    percakapan, draf per percakapan tidak bocor saat pindah/kembali, bilah aksi hover 44px tidak
    meluber, balasan berkutipan tersimpan `> Pelanggan Kedua: ...` di server lokal, hapus draf setelah
    kirim, pencarian utas fokus + sorotan `<mark>` + hitungan `1/4 -> 2/4`, Escape menutup, emoji
    masuk ke composer, panel detail statis `xl` dengan tautan `wa.me` `rel="noopener noreferrer"`,
    kegagalan jaringan paksa masuk outbox, `Coba lagi` memakai `clientMessageId` sama dan tersimpan
    tepat sekali, `Ctrl+K` memfokuskan `#chat-search`, `Alt+Panah` berpindah percakapan, pil
    `1 pesan baru` muncul lewat polling 10 detik untuk pesan pelanggan yang dikirim saat tab terlihat,
    klik pil menggulir ke bawah dan menghapus hitungan, tanpa exception/4xx/5xx (di luar kegagalan
    jaringan yang sengaja dipaksa).
  - Ponsel 390: mulai dari daftar, buka utas + tombol kembali, ketuk gelembung menampilkan aksi dalam
    alur di dalam batas panel, balas pesan, emoji muat viewport, panel detail overlay + backdrop,
    `Ctrl+K` membuka pencarian utas, kembali ke daftar; semua tanpa overflow dan target >= 44px.
  - Ponsel 320: daftar/utas/emoji/panel detail/aksi gelembung muat tanpa overflow, tanpa error.
  - Portal pelanggan `/pesan` 390: daftar & utas "Tim in.torma" termuat, target >= 44px, panel detail
    tidak membocorkan nomor/aksi admin, tanpa error konsol.
  - Catatan harness: token admin lokal dibuat dengan HMAC `ADMIN_SECRET` tanpa baris
    `admin_sessions`; karena itu harness mengisi `intorma-admin-roles` agar `AdminShell` tidak
    memanggil `/api/admin/me` (yang memang 403 untuk token tanpa sesi tercatat). Alur login admin
    penuh tidak diuji di browser pada putaran ini.
- **Uji mutasi** (setelah commit `842b4f0`, `7440301`, `5c138d5`; spesifikasi di luar repo):
  `scripts/recovery/run-mutation.mjs` memverifikasi target benar-benar berubah dan memulihkan
  byte-identik di `finally`. **18/18 mutasi menggigit**:
  - `M419` urutan sematan dibalik -> tes sortir gagal.
  - `M420` pencarian nomor WA dimatikan -> tes varian nomor gagal.
  - `M421` placeholder `client_message_id` tidak diganti -> `mergeMessages` gagal.
  - `M422` kutipan kehilangan baris kosong -> format kutipan gagal.
  - `M423` parser kutipan tidak mengenali `> ` -> parsing gagal.
  - `M424` draf kosong tidak dihapus -> tes draf gagal.
  - `M425` ambang grup 5 -> 50 menit: **awalnya TIDAK menggigit** karena data uji lama mengubah
    pengirim bersamaan dengan jeda; tes diperkuat (m7 pengirim sama 9 menit kemudian) di commit
    `5c138d5`, mutasi diulang dan menggigit.
  - `M426` pencarian pesan peka huruf -> tes `FILE` gagal.
  - `M427` sorotan peka huruf -> tes 3 sorotan gagal.
  - `M428` `Coba lagi` membuat `clientMessageId` baru -> penjaga outbox gagal.
  - `M429` polling tanpa cek `visibilityState` -> penjaga polling gagal.
  - `M430` tombol kirim kembali biru -> penjaga kontrol netral gagal.
  - `M431` listener keyboard tanpa fase capture -> penjaga pintasan gagal.
  - `M432` ponsel dipaksa mulai dari utas -> penjaga daftar-dulu gagal.
  - `M433` area tombol aksi gelembung 36px -> penjaga 44px gagal.
  - `M434` area tombol semat menyusut -> penjaga 44px gagal.
  - `M435` pil pesan terbaru `min-h-10` -> penjaga 44px gagal.
  - `M436` cast `::text` di `getChatUnreadCount` dilepas -> tes PGlite/penjaga cast gagal.
  - `node scripts/recovery/restore-mutations.mjs --check` -> bersih; gerbang penuh diulang setelah
    pemulihan (lihat hasil di atas).
- **Produksi (GET-only)**: `GET https://in-torma.vercel.app/api/health?cb=...` ->
  `ok:true, db:"postgres", gateways:{midtrans:true, midtransEnv:"production", wa:true, waProvider:"gowa", drive:true}`,
  `build.commit:"3b8a7ce3"`, `build.builtAt:"2026-12-30T05:59:33.392Z"`; `GET /admin/pesan` -> HTTP 200
  dengan elemen `#root`. Tidak ada permintaan non-GET ke produksi.

### Belum terbukti

- **Realtime Ably**: belum ada `ABLY_API_KEY`; realtime WebSocket belum aktif. Baseline jujur tetap
  polling 10 detik, dan yang diuji hanya satu siklus polling saat tab terlihat di lokal.
- **Lampiran Drive end-to-end**: server lokal `drive:false`, sehingga unggah berkas nyata melalui
  `/api/drive/*` tidak dijalankan di browser; yang terverifikasi hanya keberadaan kontrol, guard
  sumber, dan alur kirim teks/outbox. Unggah nyata di produksi tidak diuji (verifikasi produksi
  GET-only).
- **Sesi login admin di browser**: verifikasi browser memakai token HMAC + role lokal, bukan login
  `/admin/login` yang mencatat `admin_sessions`; panggilan `/api/admin/me` dan logout berbasis sesi
  belum diuji ulang di browser.
- **Next `/admin/pesan`**: halaman Next tidak diubah paritasnya pada putaran ini (produksi menyajikan
  SPA Vite); `next:build` hijau tetapi tampilan Next belum diverifikasi setara.
- **Perangkat nyata**: semua pengukuran layout/target sentuh di Chrome headless (Blink). Safari/iOS,
  Firefox, Android fisik, dan pembaca layar belum diuji; drag-drop/tempel berkas nyata dan clipboard
  fisik belum diuji (salin memo memakai jalur Clipboard API yang di-mock/tidak diuji di perangkat).
- **WhatsApp nyata**: pengiriman balasan studio ke gateway WA (`wa:true` di health) tidak dikirim
  pada putaran ini; bukti pesan tersimpan hanya dari server lokal.
- **Data produksi**: tidak ada verifikasi isi percakapan produksi; bukti produksi terbatas pada health
  check dan HTML SPA (GET).
