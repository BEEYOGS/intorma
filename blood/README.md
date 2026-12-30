# `blood/` — Intorma Core Parity Engine (Blood `v0.0.26`)

Port murni dengan **paritas 100%** terhadap aturan bisnis inti **BEEYOGS/intorma** (`commit fdfae09`), memaksimalkan fitur unggulan asli **Blood `v0.0.26`**, tanpa menyentuh `src/`, `app/`, atau `server/`.

## Fitur Asli Blood yang Dimaksimalkan
- **Typed Effects & Swappable Layers** (`src/effects.blood`) — `service StudioClock`, `service AuditSink`, layer `EarlyClock` / `LateClock` / `NoopAudit` + `provide { ... }` untuk pengujian deterministik tanpa state global.
- **Formal Contracts** (`src/contracts.blood`) — `requires` / `ensures` pada `checked_area_total()` dan `checked_clamp_pct()`.
- **Zero-Allocation Hot-Path Proofs** (`src/contracts.blood`) — `@budget(max_heap_allocs: 0)` membuktikan imposisi, RFM, THR, dan SPK risk tidak mengalokasikan heap.
- **Property-Based & Coverage-Guided Fuzz Testing** (`src/property_tests.blood`) — 7 properti `std.Tape` (otomatis shrinking) yang diuji 250 kandidat/properti (`1.750` kasus total: imposisi, promo, RFM, THR, inventaris, SPK risk, dan idempotensi `normalize_wa`).
- **Statistical Benchmark Harness** (`src/benchmarks.blood`) — 4 benchmark `bench_*` (`std.perf.Bencher`) siap pakai untuk `blood bench` saat Clang/MSVC atau WSL Ubuntu tersedia.

## Modul (`src/` — 24 file sumber)
- Domain & Harga: `domain.blood`, `catalog.blood`, `pricing.blood`, `capacity.blood`, `audit.blood`.
- Operasional & Validasi: `cancellation.blood`, `proofs.blood`, `messages.blood`, `format.blood`, `rfm.blood`, `rules.blood`, `timeline.blood`, `customer_ltv.blood`, `spk_risk.blood`, `inventory.blood`, `qc.blood`, `workflow.blood`, `payroll.blood`.
- Fitur Native Blood: `effects.blood`, `contracts.blood`, `property_tests.blood`, `benchmarks.blood`.
- Entrypoint & Tes: `main.blood` (`demo`, `impose`, `capacity`, `audit`, `rules`, `intel`, `ops`, `hr`, `native`), `parity_tests.blood`.

## Verifikasi
```powershell
$blood = "$HOME\.blood\bin\blood.exe"
cd blood
& $blood check
& $blood lint
& $blood test --engine vm                         # 35 / 35 lulus
& $blood test --engine vm --fuzz 250 -k property: # 1.750 kasus fuzz lulus
& $blood bench                                    # butuh Clang 16+ & Windows SDK / WSL Ubuntu
```
