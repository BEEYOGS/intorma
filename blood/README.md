# `blood/` — Intorma Core Parity Engine (Blood `v0.0.30`)

Port murni dengan **paritas 100%** terhadap aturan bisnis inti **BEEYOGS/intorma** (`commit fdfae09` + upgrade analitik, WA webhook, Midtrans, finansial, tier komersial, preflight/loyalitas, dan produksi), memaksimalkan fitur unggulan asli **Blood `v0.0.30`** (`#29ac5249`, store vintage `#0a10e4f8`).

## Fitur Asli Blood yang Dimaksimalkan
- **Typed Effects & Swappable Layers** (`src/effects.blood`) — `service StudioClock`, `service AuditSink`, layer `EarlyClock` / `LateClock` / `NoopAudit` + `provide { ... }` untuk pengujian deterministik tanpa state global.
- **Formal Contracts** (`src/contracts.blood`) — `requires` / `ensures` pada `checked_area_total()` dan `checked_clamp_pct()`.
- **Zero-Allocation Hot-Path Proofs** (`src/contracts.blood`) — `@budget(max_heap_allocs: 0)` membuktikan imposisi, RFM, THR, dan SPK risk tidak mengalokasikan heap.
- **Property-Based & Coverage-Guided Fuzz Testing** (`src/property_tests.blood`) — 22 properti `std.Tape` (otomatis shrinking) yang diuji 250 kandidat/properti (`5.500` kasus total: imposisi, promo, RFM, THR, inventaris, SPK risk, idempotensi `normalize_wa`, `normalize_wa_jid`, churn, cashflow runway, allowlist URL Snap `is_safe_midtrans_redirect_url`, keputusan centang `wa_receipt_code`, faktur pajak PPN/PPh 23, DP split, pembulatan harga cantik, express/kilat tier, diskon grosir, preflight DPI, loyalitas member, yield stiker A3+, margin minimal 35%, dan cashback musiman).
- **C-ABI & WebAssembly Exports** (`src/c_abi.blood`, `package.blood`) — **40/40 simbol `@export` sudah terhubung penuh** di `server/lib/blood-wasm.ts` (`intorma_spanduk_area_total`, `intorma_impose_sheets`, `intorma_rfm_total`, `intorma_thr_allowance`, `intorma_churn_score`, `intorma_runway_tenths`, `intorma_midtrans_402_fallback`, `intorma_matches_invoice_amt`, `intorma_wa_name_update_code`, `intorma_wa_receipt_code`, `intorma_wa_receipt_transition_allowed`, `intorma_inbox_can_send_remote`, `intorma_chargeable_weight_g`, `intorma_est_prod_days`, `intorma_webhook_backoff_sec`, `intorma_bundle_discount_amt`, `intorma_bundle_final_total`, `intorma_bundle_theme_code`, `intorma_bca_account_valid`, `intorma_qris_checkout_mode`, `intorma_qris_urgency_level`, `intorma_tax_dpp`, `intorma_tax_ppn`, `intorma_tax_pph23`, `intorma_tax_net_payable`, `intorma_dp_split_amount`, `intorma_round_pretty_price`, `intorma_express_surcharge`, `intorma_express_final_price`, `intorma_bulk_discount_pct`, `intorma_bulk_net_total`, `intorma_preflight_dpi`, `intorma_preflight_grade`, `intorma_loyalty_tier_code`, `intorma_loyalty_points`, `intorma_sticker_per_sheet`, `intorma_sticker_sheets_needed`, `intorma_margin_min_price`, `intorma_margin_status_code`, `intorma_seasonal_cashback`) untuk build native dan `.wasm` (`9.748` B — menyusut `-17,6%` dari `11.828` B setelah upgrade ke `v0.0.30`).
- **Statistical Benchmark Harness** (`src/benchmarks.blood`) — 11 benchmark dinamis (`black_box()` anti constant-folding) dengan `std.perf.Bencher`, termasuk `bench_wa_receipt`, `bench_preflight_dpi`, `bench_express_quote`, `bench_tax_invoice`, dan `bench_sticker_sheet`.

## Modul (`src/` — 34 file sumber)
- Domain & Harga: `domain.blood`, `catalog.blood`, `pricing.blood`, `capacity.blood`, `audit.blood`, `shipping.blood`, `finance_utils.blood`, `commercial_tiers.blood`, `print_loyalty.blood`, `production_math.blood`.
- Analitik & Prediksi: `analytics.blood` (port `analytics.ts`, `churn-predictor.ts`, `cashflow-runway.ts`, `capacity-forecast.ts`).
- Gateway WA & Midtrans: `wa_webhook.blood` (parser GoWA v10/Meta/Fonnte/OpenWA, filter grup/newsletter/ack, `wa-<id>`, ekstraksi `INT-...`), `midtrans.blood` (deteksi `402`, keputusan fallback Snap, allowlist HTTPS redirect, validasi settlement & invoice).
- Operasional & Validasi: `cancellation.blood`, `proofs.blood`, `messages.blood`, `format.blood`, `rfm.blood`, `rules.blood`, `timeline.blood`, `customer_ltv.blood`, `spk_risk.blood`, `inventory.blood`, `qc.blood`, `workflow.blood`, `payroll.blood`.
- Fitur Native Blood: `effects.blood`, `contracts.blood`, `c_abi.blood`, `property_tests.blood`, `benchmarks.blood`, `ui_features.blood`.
- Entrypoint & Tes: `main.blood` (`demo`, `impose`, `capacity`, `audit`, `rules`, `intel`, `ops`, `hr`, `native`, `analytics`, `gateway`), `parity_tests.blood`.

## Hasil Benchmark Native `-O3` (Blood `v0.0.30`, Windows x86-64, Clang 23.1.7 + xwin)
| Benchmark | Median (ns/iter) | p95 (ns/iter) | Peak RSS |
|---|---:|---:|---:|
| `intorma_core.bench_wa_receipt` | `1.76` | `1.98` | `3.7 MiB` |
| `intorma_core.bench_thr_allowance` | `1.92` | `2.20` | `3.7 MiB` |
| `intorma_core.bench_preflight_dpi` | `2.33` | `2.44` | `3.7 MiB` |
| `intorma_core.bench_cashflow_runway` | `2.61` | `2.72` | `3.7 MiB` |
| `intorma_core.bench_express_quote` | `2.66` | `2.83` | `3.7 MiB` |
| `intorma_core.bench_tax_invoice` | `2.66` | `2.88` | `3.7 MiB` |
| `intorma_core.bench_rfm_score` | `3.38` | `3.57` | `3.7 MiB` |
| `intorma_core.bench_churn_risk` | `3.62` | `3.73` | `3.7 MiB` |
| `intorma_core.bench_sticker_sheet` | `6.41` | `14.16` | `3.7 MiB` |
| `intorma_core.bench_spk_risk` | `6.42` | `6.98` | `3.7 MiB` |
| `intorma_core.bench_impose_sheet` | `6.48` | `7.21` | `3.7 MiB` |

## Verifikasi & Build
```powershell
cd blood
blood check
blood lint                                                                         # 0 findings
blood test --engine native --release                                               # 70 / 70 lulus
blood test --engine vm --fuzz 250 -k property:                                     # 5.500 kasus fuzz (22 properti) lulus
blood bench --samples 15 --warmup-ms 100 --min-ms 250                              # 11 benchmark (-O3)
blood build --release -o intorma_core.exe
blood build --release --emit cdylib --emit-header intorma_core.h -o intorma_core.dll
blood build --release --target wasm32-unknown-unknown --emit cdylib -o ..\public\wasm\intorma_core.wasm # 9.748 B
```
