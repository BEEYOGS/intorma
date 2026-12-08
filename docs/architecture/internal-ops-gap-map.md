# in.torma — Peta Kesesuaian dengan Spesifikasi Sistem Internal

> Rujukan: `spesifikasi_sistem_internal_in_torma.md` (Blueprint ERP Internal v1.0).
> Dokumen ini menjawab satu pertanyaan: dari spesifikasi itu, apa yang sudah ada,
> apa yang baru ditambahkan, dan apa yang belum dikerjakan — tanpa mengklaim
> lebih dari kenyataan kode.

## 1. Keputusan Arsitektur

Spesifikasi mengusulkan aplikasi terpisah (`internal.intorma.id`) dengan Bun + Hono +
Drizzle + Radix/TanStack. Repo ini sudah punya konsol admin Express + React 19 + Tailwind
yang menangani pesanan, pembayaran, inventaris, pengadaan, pelanggan, dan layanan.

**Keputusan:** modul internal ditambahkan ke aplikasi yang ada, bukan aplikasi kedua.
Alasannya: data pesanan/pelanggan/stok sudah di sini, dan dua aplikasi terpisah berarti dua
sumber kebenaran, dua autentikasi, serta dua kali biaya perawatan di server Celeron 8 GB.
Poin stack di spesifikasi diperlakukan sebagai arah jangka panjang, bukan syarat mutlak.

## 2. Status per Bagian Spesifikasi

| § | Kebutuhan | Status | Di mana |
| --- | --- | --- | --- |
| 1 | Stack Geist (Radix, cmdk, TanStack Table, Bun/Hono) | **Sebagian** — tipografi Geist + command palette sendiri; tetap React+Express, tanpa Radix/TanStack | `src/index.css`, `CommandPalette.tsx` |
| 2 | 8 peran RBAC (owner, kasir, desainer, operator, QC, stok, lapangan) | **Belum** — satu peran admin; kolom `admin_accounts.role` ada tapi tidak ditegakkan | `docs/security/current-state.md` A3 |
| 2 | Ganti kata sandi admin dari aplikasi | **Selesai** — verifikasi password lama, hash scrypt baru, audit `ADMIN_PASSWORD_CHANGED`; password dari env `ADMIN_PASSWORD` sengaja ditolak dengan penjelasan | `POST /api/admin/password`, Pengaturan → Kata Sandi Admin |
| 3 | Alur desain → verifikasi → produksi → QC → serah terima | **Selesai** — workflow `brief → desain → verifikasi → siap`, gerbang QC, dan status pesanan saling mengunci | `src/lib/workflow.ts`, `src/lib/qc.ts` |
| 4.1 | Nomor SPK per item + Smart Alert pre-flight | **Selesai** — nomor SPK per pesanan, panel SPK, alert kesiapan desain/deadline | `src/lib/workflow.ts`, `WorkflowPanel.tsx` |
| 4.1 | Pemeriksaan dimensi/DPI/CMYK otomatis | **Sebagian** — pre-flight DPI/bleed/safe area manual di Lab Desain; CMYK bergantung file desainer | `/admin/tools` |
| 4.2 | Auto-folder jaringan (Samba) + `INFO_SPK.txt` | **Sebagian** — integrasi Google Drive untuk lampiran; belum folder lokal | `server/routes/drive.ts` |
| 5.1 | Kalkulator cetak (satuan, mata ayam, imposition, jarak baca) | **Baru: selesai** | `/admin/tools`, `src/lib/print-tools.ts` |
| 5.2 | Pre-flight image/PDF, mockup, QR, watermark, bleed, palet, renamer | **Sebagian** — pre-flight DPI/bleed/safe area, penamaan file produksi, label SPK, cek kontras WCAG; mockup 3D sudah ada | `/admin/tools`, `Mockup3D` |
| 5.3 | Pustaka template & bank logo | **Belum** | — |
| 6.1 | Papan produksi per mesin + batching + timer | **Sebagian** — Kanban pesanan ada; batching dan timer belum | `AdminOrdersPage` (papan Kanban) |
| 6.2 | Gerbang QC + tiket rework + catat waste | **Selesai** — QC `lolos/rework`, alasan wajib, hitungan waste, blokir penyelesaian & aksi massal | `src/lib/qc.ts` |
| 7.1 | Histori multi-filter (tanggal `DDMMYY`, item, PIC) | **Selesai** — tanggal cepat/preset, layanan, PIC desainer, pencarian brief/SPK | `src/lib/date-filter.ts`, `AdminOrdersPage` |
| 7.1 | Quick re-order | **Selesai** | `src/lib/reorder.ts` |
| 7.2 | Badge & tier pelanggan | **Sebagian** — otomatis (baru, langganan, VIP, perlu perhatian); RESELLER & EVENT belum bisa ditandai manual | `src/lib/customer-badges.ts`, tab Pelanggan |
| 8.1 | Stok bahan + reorder point + auto-deduct SPK | **Sebagian** — stok, mutasi, saran restock manual; auto-deduct per SPK belum | `src/lib/inventory.ts`, `src/lib/procurement.ts` |
| 8.2 | Direktori vendor + 1-click WA + link marketplace + histori harga | **Selesai** — kartu vendor, bahan, WA, link toko, skor ketepatan waktu, restock | `/admin/vendor`, `/admin/pengadaan` |
| 9 | Dashboard tim lapangan (GPS, foto before/after, e-signature) | **Sebagian** — penjadwalan, kru, alamat, foto before/after, nama penerima; belum GPS & tanda tangan gambar | `/admin/lapangan` |
| 10 | Kalender event nasional + alert stok H-30 | **Selesai** — 28 event 2026, H-day, brief kampanye, agenda di Ruang Pemilik; alert stok masih manual | `/admin/kalender`, `src/lib/national-events.ts` |
| 11 | Skema tabel baru (customers, spk_items, field_tasks, …) | **Tidak diadopsi** — model yang ada (orders + snapshot + JSONB) dipertahankan | `db/schema.sql` |
| 12 | UI Geist (⌘K, sidebar Workpsace/Produksi/Operasional) | **Selesai** — Geist Sans/Mono, Ctrl/⌘K, sidebar Pemilik/Produksi/Operasional/Pertumbuhan/Pengelolaan | `src/index.css`, `AdminShell.tsx` |
| 13 | Roadmap Fase 1–5 | **Fase 3 sebagian** (tools desainer); fase lain belum | — |

## 3. Yang Sudah Masuk

**Workflow & QC** — `orders.workflow` (JSONB) menyimpan SPK, desainer, tahap desain,
folder, verifikasi, dan tugas lapangan. `orders.qc` menyimpan hasil QC dan waste.
Keduanya dinormalisasi untuk data lama, sehingga pesanan lama tidak perlu migrasi manual.

**Ruang operasional baru**

| Rute | Isi |
| --- | --- |
| `/admin/pemilik` | sapaan personal, omzet 30 hari, antrean, fokus risiko, agenda event, audit |
| `/admin/studio` | papan SPK per tahap, beban desainer, alert sebelum produksi, aksi maju tahap |
| `/admin/lapangan` | jadwal, kru, alamat, status perjalanan, foto before/after, nama penerima |
| `/admin/kalender` | 28 event nasional/komersial 2026, H-day, mulai persiapan, salin brief |
| `/admin/vendor` | kartu pemasok, bahan, WA, link toko, ketepatan waktu, restock |

**Studio Desain** (`/admin/tools`) — konversi satuan, mata ayam, imposition, jarak baca/DPI,
pre-flight DPI/bleed/safe area, penamaan file produksi, label SPK, dan kontras WCAG.
Logika murni ada di `src/lib/print-tools.ts` dan `src/lib/design-tools.ts`.

**Tipografi** — Geist Sans untuk UI dan Geist Mono untuk angka/kode, menggantikan DM Sans +
Plus Jakarta Sans + JetBrains Mono. Token warna dan komponen tetap sama agar tidak ada
perombakan visual besar.

**Integrasi** — WhatsApp bisa memakai OpenWA self-hosted atau Meta Cloud tanpa Fonnte.
Postgres bisa Neon, Supabase, atau server rumah; panduan ada di
`docs/setup/self-host-dan-whatsapp.md`.

## 4. Urutan Pengerjaan Berikutnya

1. **RBAC** (§2) — pecah satu akun admin menjadi peran owner/desainer/QC/stok/lapangan;
   ini prasyarat sebelum mengundang tim lain.
2. **Auto-folder & auto-deduct** (§4.2, §8.1) — buat folder SPK dari template dan potong stok
   berdasarkan bahan yang benar-benar dipakai, bukan tebakan.
3. **Tanda tangan & GPS lapangan** (§9) — kanvas tanda tangan dan koordinat check-in.
4. **Badge manual** (§7.2) — penanda RESELLER/EVENT yang disimpan, bukan ditebak.
5. **Harga beli per vendor** (§8.2) — histori harga per bahan untuk membandingkan pemasok.

## 5. Aturan Tetap

- Jangan membuat aplikasi atau tabel baru bila modul yang ada bisa diperluas.
- Setiap modul baru wajib: loading, kosong, galat, sukses, dan uji.
- Data bisnis (harga, stok, pelanggan) tidak boleh dikarang untuk demo.
- Server tetap sumber kebenaran untuk harga, izin, dan stok.
