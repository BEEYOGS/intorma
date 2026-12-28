# Role / Permission Matrix (Phase 0 → Blueprint v4)

**Diperbarui:** 28 Desember 2026 (Audit Blueprint v4).  
Catatan historis Phase 0 (2026-03-13) tetap diringkas di bawah; bagian **Kondisi Aktual** dan **Blueprint v4** mencerminkan kode `src/lib/rbac.ts`, `server/lib/middleware.ts`, `app/_lib/next-auth.ts`, dan `db/migrations/0009` + `0014`.

## 1. Kondisi Aktual (Per Kode `1d8380e` + Putaran Blueprint v4)

- **Role aktif (`ROLE_KEYS`):** `OWNER`, `ADMIN`, `DESIGNER`, `PRODUCTION`, `INVENTORY_QC`, `FIELD_TEAM`.
- **Enforcement:** Server-side fail-closed melalui `resolveAdminRoles()`, `checkAdminPermission()`, `checkAdminAnyPermission()` (Express) dan `authorizeNextAdmin()` (Next.js). DB error → `[]` (tidak pernah eskalasi ke `OWNER`).
- **Self-lockout protection:** `storeRepo.setAdminAccountRoles()` menolak penghapusan `OWNER` terakhir yang aktif.
- **Role tambahan Blueprint v4 (roadmap):** `HR`, `FINANCE`, `PURCHASING`, `ACCOUNTING`, `MAINTENANCE` belum ditambahkan ke `ROLE_KEYS` agar tidak merusak `workspace-session.test.ts` dan constraint DB `0014` sebelum UI workspace masing-masing siap; permission granular untuk config/payroll/HR sudah disiapkan lebih awal agar backend langsung fail-closed.

## 2. Matriks Permission Aktual + Granular v4

| Permission | OWNER | ADMIN | DESIGNER | PRODUCTION | INVENTORY_QC | FIELD_TEAM |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| `dashboard:own` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `dashboard:all` | ✓ | - | - | - | - | - |
| `tools:creative` | ✓ | - | ✓ | - | - | - |
| `spk:draft` / `spk:submit` / `design:final_check` | ✓ | - | ✓ | - | - | - |
| `order:review` | ✓ | ✓ | - | - | - | - |
| `payment:confirm` | ✓ | ✓ | - | - | - | - |
| `production:view_queue` | ✓ | ✓ | ✓ | ✓ | ✓ | - |
| `production:update` | ✓ | - | - | ✓ | - | - |
| `inventory:manage` / `qc:manage` / `pickup:manage` | ✓ | - | - | - | ✓ | - |
| `field:view` / `field:update` | ✓ | ✓ | - | - | - | ✓ |
| `whatsapp:send` | ✓ | ✓ | - | - | ✓ | - |
| `reviews:manage` | ✓ | ✓ | - | - | - | - |
| `users:manage` | ✓ | - | - | - | - | - |
| `settings:manage` | ✓ | - | - | - | - | - |
| `config:view` / `config:draft` / `config:publish` / `config:approve_critical` / `config:rollback` | ✓ | - | - | - | - | - |
| `payroll:view_own` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `payroll:view_all` / `payroll:manage` / `payroll:approve` / `hr:manage` / `wage_rules:manage` | ✓ | - | - | - | - | - |

> **Prinsip v4:** Admin, Produksi, Desainer, Gudang/QC, dan Tim Lapangan **ditolak (403)** oleh backend saat mengakses `/api/admin/config/*`, `payroll.*`, dan `wage-rules`, meskipun request dibuat manual tanpa UI.

## 3. Matriks Target Saat Divisi Diperluas (Fase 8–10)

| Divisi Target | Permission Utama Tambahan | Tidak Diizinkan |
|---|---|---|
| `HR` | `hr:manage`, `payroll:view_all`, `payroll:manage`, `wage_rules:manage` (draft) | `payment:confirm`, `payroll:approve` tunggal, `settings:manage` |
| `FINANCE` | `payment:confirm`, `billing:collect`, `payroll:view_all` (verifikasi), laporan kas | `users:manage`, `config:approve_critical`, hapus transaksi |
| `PURCHASING` | PR/PO/supplier/goods receipt | `payment:confirm`, `payroll:*`, `users:manage` |
| `ACCOUNTING` | rekonsiliasi, costing, tutup periode, export | `users:manage`, ubah data order/QC |
| `MAINTENANCE` | aset mesin, preventive maintenance, tiket kerusakan, spare parts | pembayaran, payroll, data pelanggan |

## 4. Aturan Pemisahan Tugas

1. Pembuat perubahan konfigurasi `critical` / payroll idealnya bukan satu-satunya penyetuju (four-eyes bila tersedia).
2. `OWNER` terakhir yang aktif tidak dapat dihapus atau kehilangan role `OWNER`.
3. Perubahan role, permission, konfigurasi, pembayaran, proof, dan QC selalu tercatat di audit log.
