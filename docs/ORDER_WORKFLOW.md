# INTORMA — Alur Kerja Pesanan (Order → SPK → QC → Serah Terima)

**Diperbarui:** 28 Desember 2026  
**Sumber kebenaran kode:** `src/lib/status.ts`, `src/lib/workflow.ts`, `src/lib/spk-engine.ts`, `src/lib/qc.ts`, `src/lib/pickup.ts`, `server/routes/admin.ts`, `app/api/admin/orders/**`.

## 1. Dimensi Status Saat Ini (Terpisah, Bukan 1 Enum Raksasa)

| Dimensi | Nilai Saat Ini | Field DB / Tipe |
|---|---|---|
| Status komersial/order | `menunggu`, `dikerjakan`, `revisi`, `selesai`, `batal` | `orders.status` (`src/lib/status.ts`) |
| Status pembayaran | `none`, `pending_review`, `approved`, `rejected` (+ `paid: boolean`, `dp_amount`, `remaining_amount`) | `orders.payment_status`, `orders.paid` |
| Tahap desain/prepress | `brief`, `desain`, `verifikasi`, `revisi`, `siap`, `tidak_wajib` | `orders.workflow.design_stage` |
| Status proof pelanggan | `menunggu`, `disetujui`, `revisi` | `order_proofs.status` |
| Status QC | `tidak_wajib`, `belum`, `lolos`, `rework` | `orders.qc.status` |
| Status tim lapangan | `belum`, `dijadwalkan`, `berangkat`, `dikerjakan`, `selesai`, `batal` | `orders.workflow.field.status` |
| Proyeksi kanonik SPK | `draft`, `admin_review`, `invoiced`, `paid`, `designer_final_check`, `production`, `qc`, `pickup`, `done`, `cancelled` | `proyeksiTahapSpk()` (`src/lib/spk-engine.ts`) |

## 2. Gerbang Wajib yang Ditegakkan Backend

| Transisi | Fungsi Penjaga | Syarat |
|---|---|---|
| Masuk `dikerjakan` atau `selesai` | `blokirMulaiProduksi()` | Pembayaran harus terkonfirmasi (`paid=true` atau `payment_status='approved'`). **Tidak bisa dilewati `forceStatus`.** |
| Desain → `siap` | `sanitizeWorkflowPatch()` | Wajib izin `design:final_check`, `designer` terisi, `folder_url` terisi; mengunci `verified_at`/`verified_by` dan mencatat `workflow.history` dari server. |
| Desain → `revisi` | `sanitizeWorkflowPatch()` | Alasan `design_note` minimal 3 karakter. |
| Proof → `disetujui` / `revisi` | `POST /api/acc/:token/decision` & `/proofs/:id/decision` | Revisi dibatasi `revision_quota`; approval mengunci `locked_file_url` dan versi proof tertentu. |
| Status → `selesai` | `blokirPenyelesaianSpk()` | Proof terbaru tidak boleh `menunggu`/`revisi`; desain `siap` (dengan `verified_at`) atau `tidak_wajib`; tugas lapangan aktif harus `selesai`; QC harus `lolos`/`tidak_wajib`. |
| Ubah QC pesanan `selesai` | `blokirPerubahanQc()` | Pesanan harus dibuka kembali ke `dikerjakan` dulu sebelum QC bisa diubah ke `rework`/`belum`. |
| Lapangan → `selesai` | `fieldPatch()` | Wajib `after_url` (`http(s)`) dan `signature` (nama penerima min. 2 karakter). |

> **Perbaikan P0 putaran ini:** sebelumnya ketiga endpoint Next.js (`app/api/admin/orders/[code]/route.ts`, `bulk/route.ts`, `workflow/route.ts`) belum sepenuhnya menegakkan tabel di atas. Kini seluruh jalur Express dan Next.js menyamakan gerbang.

## 3. Target Perluasan Blueprint v4

1. Pisahkan `order_items` (satu order banyak produk) dan `work_orders` (satu item dapat menghasilkan satu/banyak SPK berbeda mesin).
2. Tambahkan `stock_reservations` wajib sebelum SPK dilepas ke `ready_to_schedule`.
3. Tambahkan `waived_by_customer` eksplisit untuk pesanan tanpa proof.
4. Hubungkan `workflow_versions` dari Owner Control Center agar SLA, batas revisi default, dan approval opsional dapat diubah tanpa deploy (sambil menjaga mandatory gates tetap terkunci).
