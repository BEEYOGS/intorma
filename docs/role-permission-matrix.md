# Role / Permission Matrix (Phase 0)

Tanggal audit: 2026-03-13. Berdasarkan kode aktual (bukan asumsi).

## Kondisi aktual (bukti)

- **Role yang ada di kode:** tidak ada enum role PMS. `admin_accounts.role` default `'admin'` (string bebas), token admin membawa `actor` string. Tidak ada tabel `roles`, `user_roles`, `permissions`, `role_permissions`.
- **Guard aktual:** `verifyAdminHeader()` / `requireAdmin` hanya memvalidasi token admin; tidak memeriksa kemampuan/role. Route admin memanggil `verifyAdminHeader(req)` per handler.
- **Akses tools kreatif aktual:** halaman Studio Desain/Alat Stiker/Alat Gambar/QR/Lab Fisika/Konversi Data hanya berada di area `/admin/*` tetapi **tidak dibatasi per role** (siapa pun yang punya token admin bisa akses).
- **Pelanggan:** akses berbasis kepemilikan WA (`x-customer-wa`) + admin override pada beberapa endpoint.

## Matriks aktual (efektif)

| Fitur | Admin token (satu-satunya role admin saat ini) | Pelanggan (WA) | Publik |
|---|:---:|:---:|:---:|
| Login admin | ✓ | - | - |
| Semua halaman `/admin/*` | ✓ | - | - |
| Semua endpoint `/api/admin/*` | ✓ (token valid) | - | - |
| Studio Desain / Stiker / Gambar / QR / Fisika / Konversi Data | ✓ | - | - |
| Kelola order/layanan/promo/pelanggan/inventori/pengadaan/pengaturan | ✓ | - | - |
| Lihat order sendiri (lacak/nota/chat) | ✓ (override) | ✓ (WA cocok) | terbatas |
| Buat order / upload / quote / review | - | ✓ | ✓ |

**Temuan penting:** model saat ini adalah "single admin power" — belum memenuhi prinsip least-privilege roadmap.

## Matriks target (roadmap PMS, fase implementasi)

Role key stabil: `OWNER`, `ADMIN`, `DESIGNER`, `PRODUCTION`, `INVENTORY_QC`.

| Fitur | OWNER | ADMIN | DESIGNER | PRODUCTION | INVENTORY_QC |
|---|:---:|:---:|:---:|:---:|:---:|
| Dashboard divisi sendiri | ✓ | ✓ | ✓ | ✓ | ✓ |
| Semua dashboard/laporan | ✓ | terbatas | terbatas | terbatas | terbatas |
| Semua tools desain (Studio/Stiker/Gambar/QR/Fisika/Konversi) | ✓ | - | ✓ | - | - |
| Buat draft desain/SPK | ✓ | - | ✓ | - | - |
| Kirim SPK ke Admin | ✓ | - | ✓ | - | - |
| Review order dan buat nota | ✓ | ✓ | - | - | - |
| Konfirmasi pembayaran | ✓ | ✓ | - | - | - |
| Final check file/spesifikasi siap produksi | ✓ | - | ✓ | - | - |
| Lihat antrean produksi | ✓ | monitor | status | ✓ | status terbatas |
| Update progres cetak | ✓ | - | - | ✓ | - |
| Kelola stok/bahan | ✓ | lihat terbatas | lihat kebutuhan | lihat ketersediaan | ✓ |
| QC/rework/lulus QC | ✓ | lihat | lihat | lihat terkait | ✓ |
| Barang siap ambil / pengambilan | ✓ | lihat | lihat status | lihat status | ✓ |
| Kirim pemberitahuan WhatsApp | ✓ | ✓ (opsional) | - | - | ✓ |
| Kelola user/role | ✓ | - | - | - | - |
| Pengaturan sistem/audit log | ✓ | - | - | - | - |

## Rencana enforcement (Phase 1+)

1. Tambah model membership/role di DB (migration) + seed owner awal yang aman.
2. Tambah `requireAuth` + `requirePermission/requireRole` server-side (default deny).
3. Lindungi endpoint sensitif per kemampuan (terutama tools desain, pembayaran, stok, user/role).
4. Workspace selector UI hanya menampilkan role yang dimiliki akun; pilihan UI bukan bukti akses.
5. Sembunyikan menu berdasarkan izin, tapi tetap tolak di server.
6. Tes akses: role salah ke endpoint terlarang harus 401/403; akses URL langsung ditolak.

## Catatan keamanan

- Jangan pernah memberi akses tools kreatif ke Admin/Produksi/Stok&QC.
- Role harus berasal dari DB/sesi server, bukan body/query/localStorage.
- Perubahan role/pembayaran/status/stok harus masuk audit log.
