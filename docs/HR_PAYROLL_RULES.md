# INTORMA — HR & Payroll Rules (Addendum v3)

**Sumber kode:** [payroll-engine.ts](file:///C:/Users/Deskprint/.gemini/antigravity/scratch/intorma-upgrade/src/lib/payroll-engine.ts) & tabel `wage_minimum_rules` (`0019`).  
**Peringatan:** Dokumen ini adalah spesifikasi perhitungan internal dan kontrol sistem, bukan pengganti konsultasi hukum ketenagakerjaan. Seluruh nilai UMK Kalimantan Barat 2027 disimpan berstatus **`draft` (`NEEDS_VERIFICATION`)** sampai dicocokkan dengan salinan SK Gubernur resmi.

## 1. Formula & Kontrol Wajib

- **Masa kerja < 12 bulan (`LEGAL_MINIMUM_VALIDATION`):** hanya upah pokok + tunjangan tetap yang dihitung untuk memenuhi UMK/UMP lokasi kerja (bila `requireBasicAtLeastMinimum` aktif saat ada tunjangan tidak tetap, upah pokok wajib >= UMK). Tunjangan tidak tetap tidak pernah dipakai menutup kekurangan UMK.
- **Masa kerja >= 12 bulan (`INTERNAL_PAY_SCALE_VALIDATION`):** pekerja wajib dipetakan ke grade (`G1`–`G6`, multiplier default 1.00×–1.90× UMK yang dapat diubah Owner).
- **PKWT / PKWTT / Pemagangan:**
  - `PKWT` dengan flag probation **ditolak** (`PKWT_PROBATION_FORBIDDEN`).
  - `PKWTT` probation maksimal 3 bulan, wajib tertulis, minimal 75% upah jabatan dan >= UMK, serta jaminan sosial wajib aktif.
  - `APPRENTICESHIP` ditolak tanpa perjanjian tertulis, mentor, uang saku, jaminan JKK/JKM, dan durasi <= 6 bulan.
- **Kenaikan berkala:** `tenure_increase + performance_increase`, dibatasi `maxCycleIncreasePct`, dijaga dalam rentang grade band, dan dicegah hitung ganda via `appliedCycles`.
- **Lembur:** hanya status `APPROVED_AND_VERIFIED` yang dihitung; upah sejam = `(basic + fixed) / divisor` (acuan UU 27/2026: `173`), jam ke-1 × `1.5`, jam berikutnya × `2.0`, dengan peringatan > 4 jam/hari atau > 18 jam/minggu.
- **THR:** komponen terpisah dari bonus; >= 12 bln = 1 bulan upah penuh; 1–<12 bln = prorata `masa_kerja / 12 × 1 bulan upah`; batas H-7 hari raya.
- **Total gaji & biaya perusahaan:** `TAKE_HOME_PAY = GROSS_PAY - EMPLOYEE_DEDUCTIONS`. Porsi iuran pemberi kerja masuk `EMPLOYER_TOTAL_COST`, **tidak** dipotong dari gaji bersih pekerja.
- **Cuti/sakit berhak upah:** `paidLeaveDeducted: false` (tidak pernah dipotong otomatis).
- **Lock periode:** status `LOCKED`, `PAYMENT_PROCESSING`, `PAID` menolak edit langsung; wajib adjustment atau `REOPENED_WITH_APPROVAL`.

## 2. Contoh Data UMK Kalimantan Barat 2027 (Draft / `NEEDS_VERIFICATION`)

| Wilayah | Kode | Nominal | Status |
|---|---|---:|---|
| Kab. Mempawah | `6102` | Rp3.533.412 | `draft` (`NEEDS_VERIFICATION`) |
| Kab. Ketapang | `6104` | Rp3.837.128 | `draft` (`NEEDS_VERIFICATION`) |
| Kota Pontianak | `6171` | Rp3.481.574 | `draft` (`NEEDS_VERIFICATION`) |
| Kab. Kubu Raya | `6112` | Rp3.367.918 | `draft` (`NEEDS_VERIFICATION`) |
| Kab. Sambas | `6101` | Rp3.455.833 | `draft` (`NEEDS_VERIFICATION`) |
| Kota Singkawang | `6172` | Rp3.563.682 | `draft` (`NEEDS_VERIFICATION`) |

## 3. Cakupan Tes (`src/lib/payroll-engine.test.ts`)
Seluruh 15 skenario wajib dari Blueprint Bab 42 diuji dengan aritmetika integer rupiah.
