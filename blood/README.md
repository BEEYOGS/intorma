# `blood/` — Intorma Core Parity Engine (Blood `v0.0.26`)

Port murni dengan **paritas 100%** terhadap aturan bisnis inti **BEEYOGS/intorma** (`commit fdfae09`), tanpa menyentuh `src/`, `app/`, atau `server/`.

## Modul (`src/` — 19 file sumber)
- `domain.blood` — tipe inti `@derive(std.Json)` & `format_rupiah()`.
- `catalog.blood` — definisi grup opsi asli dari live `/api/bootstrap` (`logo`, `spanduk-flexi`, `stiker-label`, `kaos-dtf`).
- `pricing.blood` — port penuh `src/lib/pricing.ts` (`single`, `multi`, `count` + `free_qty`, `breakdown`, `delta_basis`, `min_area_m2`, `min_qty`, `max_qty`, `min_price`, `round_to`, promo cap, imposisi 2D).
- `capacity.blood` — port penuh `src/lib/capacity.ts`.
- `audit.blood` — port `auditServicePricing()` & `summarizePricingAudit()`.
- `cancellation.blood` — port `src/lib/cancellation.ts`.
- `proofs.blood` — port `src/lib/proofs.ts`.
- `messages.blood` — port `src/lib/messages.ts`.
- `format.blood` — port `src/lib/format.ts`.
- `rfm.blood` — port `src/lib/rfm-engine.ts`.
- `rules.blood` — port `src/lib/rule-engine.ts`.
- `timeline.blood` — port `src/lib/tracking-timeline.ts` (8 tahap kanonik publik).
- `customer_ltv.blood` — port `src/lib/customer-ltv.ts` & `src/lib/customer-badges.ts`.
- `spk_risk.blood` — port skor risiko & beban desainer dari `src/lib/spk-intelligence.ts`.
- `inventory.blood` — port `src/lib/inventory.ts` (saldo stok, low-stock, referensi pesanan, validasi item).
- `qc.blood` — port `src/lib/qc.ts` (gerbang QC akhir, pass rate, label waste).
- `workflow.blood` — port `src/lib/workflow.ts` (gerbang selesai desain/lapangan, nomor SPK).
- `payroll.blood` — port integer-rupiah `src/lib/payroll-engine.ts` (UMK Singkawang 2027 draft, lembur divisor 173, THR prorata, take-home pay, lock periode).
- `main.blood` — CLI entrypoint (`demo`, `impose`, `capacity`, `audit`, `rules`, `intel`, `ops`, `hr`).
- `parity_tests.blood` — **26 tes paritas menyeluruh**.

## Verifikasi
```powershell
$blood = "$HOME\.blood\bin\blood.exe"
cd blood
& $blood check
& $blood lint
& $blood test --engine vm
```
