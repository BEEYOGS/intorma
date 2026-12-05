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
| 1 | Stack Geist (Radix, cmdk, TanStack Table, Bun/Hono) | **Belum** — tetap React+Express | — |
| 2 | 8 peran RBAC (owner, kasir, desainer, operator, QC, stok, lapangan) | **Belum** — satu peran admin; kolom `admin_accounts.role` ada tapi tidak ditegakkan | `docs/security/current-state.md` A3 |
| 2 | Ganti kata sandi admin dari aplikasi | **Selesai** — verifikasi password lama, hash scrypt baru, audit `ADMIN_PASSWORD_CHANGED`; password dari env `ADMIN_PASSWORD` sengaja ditolak dengan penjelasan | `POST /api/admin/password`, Pengaturan → Kata Sandi Admin |
| 3 | Alur desain → verifikasi → produksi → QC → serah terima | **Sebagian** — checklist produksi per pesanan + status pesanan; belum ada gerbang verifikasi/QC terpisah | `src/lib/production.ts` |
| 4.1 | Nomor SPK per item + Smart Alert pre-flight | **Belum** — identitas kerja masih kode pesanan `INT-*` | — |
| 4.1 | Pemeriksaan dimensi/DPI/CMYK otomatis | **Belum** | — |
| 4.2 | Auto-folder jaringan (Samba) + `INFO_SPK.txt` | **Sebagian** — integrasi Google Drive untuk lampiran; belum folder lokal | `server/routes/drive.ts` |
| 5.1 | Kalkulator cetak (satuan, mata ayam, imposition, jarak baca) | **Baru: selesai** | `/admin/tools`, `src/lib/print-tools.ts` |
| 5.2 | Pre-flight image/PDF, mockup, QR, watermark, bleed, palet, renamer | **Belum** — belum ada tool desain di browser | — |
| 5.3 | Pustaka template & bank logo | **Belum** | — |
| 6.1 | Papan produksi per mesin + batching + timer | **Sebagian** — Kanban pesanan ada; batching dan timer belum | `AdminOrdersPage` (papan Kanban) |
| 6.2 | Gerbang QC + tiket rework + catat waste | **Belum** — "Quality check" hanya satu baris checklist | `src/lib/production.ts` |
| 7.1 | Histori multi-filter (tanggal `DDMMYY`, item, PIC) | **Sebagian** — tanggal cepat `051226` + preset (hari ini…tahun lalu) sudah ada; filter item/PIC belum | `src/lib/date-filter.ts`, `AdminOrdersPage` |
| 7.1 | Quick re-order | **Selesai** | `src/lib/reorder.ts` |
| 7.2 | Badge & tier pelanggan | **Sebagian** — otomatis (baru, langganan, VIP, perlu perhatian); RESELLER & EVENT belum bisa ditandai manual | `src/lib/customer-badges.ts`, tab Pelanggan |
| 8.1 | Stok bahan + reorder point + auto-deduct SPK | **Sebagian** — stok, mutasi, saran restock manual; auto-deduct per SPK belum | `src/lib/inventory.ts`, `src/lib/procurement.ts` |
| 8.2 | Direktori vendor + 1-click WA + link marketplace + histori harga | **Sebagian** — pemasok punya WA/lead time; link marketplace belum, histori harga beli terbaca dari PO | tab Pemasok di `/admin/pengadaan` |
| 9 | Dashboard tim lapangan (GPS, foto before/after, e-signature) | **Belum** | — |
| 10 | Kalender event nasional + alert stok H-30 | **Belum** — yang ada kalender tenggat kerja | `src/lib/calendar.ts` |
| 11 | Skema tabel baru (customers, spk_items, field_tasks, …) | **Tidak diadopsi** — model yang ada (orders + snapshot + JSONB) dipertahankan | `db/schema.sql` |
| 12 | UI Geist (⌘K, sidebar Workpsace/Produksi/Operasional) | **Sebagian** — palet & utility Geist ada, font masih DM Sans, ⌘K belum | `src/index.css`, `AdminShell.tsx` |
| 13 | Roadmap Fase 1–5 | **Fase 3 sebagian** (tools desainer); fase lain belum | — |

## 3. Yang Baru di Batch Ini

`/admin/tools` — **Studio Desain**, empat alat yang seluruhnya berjalan di browser:

1. **Konversi satuan & luas** — mm/cm/m/inci, piksel pada 72/150/300 DPI, luas m².
2. **Kalkulator mata ayam** — titik sepanjang keliling (jarak 10–100 cm, minimal sisi 20 cm),
   diagram SVG, peringatan bila titik > 120.
3. **Imposition / N-up** — jumlah muat pada bahan dengan gap & margin, memilih orientasi
   terbaik (normal vs diputar 90°), persentase waste, dan alternatif kedua.
4. **Jarak baca & DPI** — DPI minimum dan tinggi huruf minimum menurut jarak pembaca.

Tiap alat punya tombol **Salin ringkasan** untuk ditempel ke catatan SPK/WhatsApp.
Logika murni ada di `src/lib/print-tools.ts` dengan 13 uji di `src/lib/print-tools.test.ts`.

**Badge pelanggan** (§7.2) — dihitung dari histori yang sudah dimuat konsol admin,
tanpa tabel baru: `Perlu perhatian` (pembatalan berulang), `VIP / Corporate`
(belanja lunas ≥ Rp5 juta), `Langganan` (≥5 pesanan), `Pelanggan baru` (≤1 pesanan).
Ambang batas adalah konstanta kebijakan di `src/lib/customer-badges.ts`; badge tampil
di tab Pelanggan dengan tooltip alasan. RESELLER dan EVENT_ORGANIZER sengaja tidak
ditebak dari nominal — keduanya butuh penanda manual yang belum disimpan di mana pun.

## 4. Urutan Pengerjaan yang Disarankan

1. **Gerbang verifikasi desain + QC** (§4.1, §6.2) — nilai operasional tertinggi: mencegah
   salah cetak dan membedakan lolos/gagal QC. Butuh tabel/field baru, jadi lakukan sebagai
   satu batch tersendiri dengan migrasi yang kompatibel.
2. **Badge pelanggan** (§7.2) — bisa dihitung dari histori pesanan tanpa migrasi; manual
   (RESELLER/EVENT) butuh penyimpanan kecil.
3. **Filter tanggal presisi `DDMMYY`** (§7.1) — murni UI + helper tanggal, risiko rendah.
4. **Tim lapangan** (§9) — modul terbesar; butuh unggah foto terkompresi dan tanda tangan.
5. **RBAC** (§2) — prasyarat sebelum menambah peran; jangan setengah jadi.

## 5. Aturan Tetap

- Jangan membuat aplikasi atau tabel baru bila modul yang ada bisa diperluas.
- Setiap modul baru wajib: loading, kosong, galat, sukses, dan uji.
- Data bisnis (harga, stok, pelanggan) tidak boleh dikarang untuk demo.
- Server tetap sumber kebenaran untuk harga, izin, dan stok.
