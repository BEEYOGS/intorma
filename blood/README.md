# `blood/` — Intorma Core Parity Engine (Blood `v0.0.26`)

Port murni dengan **paritas 100%** terhadap aturan bisnis inti **BEEYOGS/intorma** (`commit fdfae09` + upgrade analitik, WA webhook, dan Midtrans), memaksimalkan fitur unggulan asli **Blood `v0.0.26`**.

## Fitur Asli Blood yang Dimaksimalkan
- **Typed Effects & Swappable Layers** (`src/effects.blood`) — `service StudioClock`, `service AuditSink`, layer `EarlyClock` / `LateClock` / `NoopAudit` + `provide { ... }` untuk pengujian deterministik tanpa state global.
- **Formal Contracts** (`src/contracts.blood`) — `requires` / `ensures` pada `checked_area_total()` dan `checked_clamp_pct()`.
- **Zero-Allocation Hot-Path Proofs** (`src/contracts.blood`) — `@budget(max_heap_allocs: 0)` membuktikan imposisi, RFM, THR, dan SPK risk tidak mengalokasikan heap.
- **Property-Based & Coverage-Guided Fuzz Testing** (`src/property_tests.blood`) — 11 properti `std.Tape` (otomatis shrinking) yang diuji 250 kandidat/properti (`2.750` kasus total, `55` corpus, `1.042` edges: imposisi, promo, RFM, THR, inventaris, SPK risk, idempotensi `normalize_wa`, `normalize_wa_jid`, churn, cashflow runway, dan allowlist URL Snap `is_safe_midtrans_redirect_url`).
- **C-ABI & WebAssembly Exports** (`src/c_abi.blood`, `package.blood`) — 8 simbol `@export` (`intorma_spanduk_area_total`, `intorma_impose_sheets`, `intorma_rfm_total`, `intorma_thr_allowance`, `intorma_churn_score`, `intorma_runway_tenths`, `intorma_midtrans_402_fallback`, `intorma_matches_invoice_amt`) untuk build native `.dll` + `.h` (`70.144` B) dan `.wasm` (`5.309` B, teruji langsung di Node.js tanpa glue/import).
- **Statistical Benchmark Harness** (`src/benchmarks.blood`) — 6 benchmark dinamis (`black_box()` anti constant-folding) dengan `std.perf.Bencher`.

## Modul (`src/` — 28 file sumber)
- Domain & Harga: `domain.blood`, `catalog.blood`, `pricing.blood`, `capacity.blood`, `audit.blood`.
- Analitik & Prediksi: `analytics.blood` (port `analytics.ts`, `churn-predictor.ts`, `cashflow-runway.ts`, `capacity-forecast.ts`).
- Gateway WA & Midtrans: `wa_webhook.blood` (parser GoWA v10/Meta/Fonnte/OpenWA, filter grup/newsletter/ack, `wa-<id>`, ekstraksi `INT-...`), `midtrans.blood` (deteksi `402`, keputusan fallback Snap, allowlist HTTPS redirect, validasi settlement & invoice).
- Operasional & Validasi: `cancellation.blood`, `proofs.blood`, `messages.blood`, `format.blood`, `rfm.blood`, `rules.blood`, `timeline.blood`, `customer_ltv.blood`, `spk_risk.blood`, `inventory.blood`, `qc.blood`, `workflow.blood`, `payroll.blood`.
- Fitur Native Blood: `effects.blood`, `contracts.blood`, `c_abi.blood`, `property_tests.blood`, `benchmarks.blood`.
- Entrypoint & Tes: `main.blood` (`demo`, `impose`, `capacity`, `audit`, `rules`, `intel`, `ops`, `hr`, `native`, `analytics`, `gateway`), `parity_tests.blood`.

## Hasil Benchmark Native `-O3` (Windows x86-64, Clang 23.1.7 + xwin)
| Benchmark | Median (ns/iter) | p95 (ns/iter) | Peak RSS |
|---|---:|---:|---:|
| `intorma_core.bench_thr_allowance` | `1.91` | `2.03` | `3.7 MiB` |
| `intorma_core.bench_cashflow_runway` | `2.54` | `2.76` | `3.7 MiB` |
| `intorma_core.bench_rfm_score` | `3.36` | `3.45` | `3.7 MiB` |
| `intorma_core.bench_churn_risk` | `3.56` | `3.92` | `3.7 MiB` |
| `intorma_core.bench_spk_risk` | `6.32` | `6.42` | `3.7 MiB` |
| `intorma_core.bench_impose_sheet` | `6.39` | `6.84` | `3.7 MiB` |

## Verifikasi & Build
```powershell
cd blood
blood check
blood lint                                                                         # 0 findings
blood test --engine native --release                                               # 43 / 43 lulus
blood test --engine vm --fuzz 250 -k property:                                     # 2.750 kasus fuzz lulus
blood bench --samples 15 --warmup-ms 100 --min-ms 250                              # 6 benchmark (-O3)
blood build --release -o intorma_core.exe                                          # 289.280 B
blood build --release --emit cdylib --emit-header intorma_core.h -o intorma_core.dll # 70.144 B
blood build --release --target wasm32-unknown-unknown --emit cdylib -o intorma_core.wasm # 5.309 B
```
