# Lanjutan Kerja INTORMA (handoff)

Dokumen ini untuk melanjutkan pekerjaan di rumah. Semua yang tertulis di sini
sudah di-commit dan di-push ke `main`, kecuali bagian "Belum dikerjakan".

- Repo: `C:\Users\Deskprint\Desktop\stiker nama\intorma`
- Remote: `https://github.com/BEEYOGS/intorma.git`
- Produksi: `https://in-torma.vercel.app` (auto-deploy dari push ke `main`)
- Commit terakhir saat handoff: `af51936`
- Gerbang terakhir: `npm run lint` 0 · `npm test` 847 lulus · `npm run build` 0

## Cara melanjutkan

```powershell
cd "C:\Users\Deskprint\Desktop\stiker nama\intorma"
git pull --ff-only origin main
node scripts/recovery/restore-mutations.mjs --check   # exit 1 = ada sisa mutasi
npm install
npm run lint; npm test; npm run build
```

Baca dulu `AGENTS.md` (protokol otonom) dan `docs/INTORMA_IMPLEMENTATION_PROGRESS.md`
(catatan nyata tiap putaran). Roadmap pemilik ada di
`docs/INTORMA-PRINT-MANAGEMENT-SYSTEM-ROADMAP.md`.

## Sudah selesai di putaran ini (8 commit terakhir)

| Commit | Isi |
| --- | --- |
| `af51936` | Serah terima parsial (`pickup`) + panel di drawer pesanan |
| `45058f3` | Pilih divisi sebelum input password di login admin |
| `60ff6da` | Bottom nav dipatok lewat portal agar tidak hilang saat digulir |
| `2751472` | Badge per divisi di halaman login konsol |
| `975930e` | Badge peran mobile tidak menimpa tombol tutup sidebar |
| `de72558` | Filter status pembayaran di daftar pesanan |
| `4a2d8b1` | Catatan progres Customer Vault |
| `ed07b58` | Customer Vault: pencarian cepat, pesan lagu, peringatan duplikat WA |

### Detail singkat

- **Customer Vault** (`src/pages/admin/AdminCustomersPage.tsx`): debounce 250 ms,
  batas 20 hasil + "Tampilkan semua", peringatan nomor WA duplikat, tombol
  "Pesan Lagi" dari riwayat.
- **Login admin** (`src/pages/admin/AdminLoginPage.tsx`): 5 tombol divisi,
  password baru muncul setelah divisi dipilih, workspace awal mengikuti divisi.
- **Bottom nav** (`MobileBottomNav.tsx`, `AdminShell.tsx`): dirender lewat
  `createPortal` ke `document.body` supaya tidak ikut tergulir.
- **Serah terima** (`src/lib/pickup.ts`, `PickupPanel.tsx`,
  `PATCH /api/admin/orders/:code/pickup`): total/diserahkan/sisa, riwayat,
  audit `ORDER_PICKUP`, kolom aditif `orders.pickup jsonb`.

## Belum dikerjakan (prioritas berikutnya)

1. **State machine SPK terpusat** — saat ini `canTransition` ada di
   `src/lib/status.ts` dan dipakai di `server/routes/admin.ts`, tetapi belum ada
   satu mesin transisi tunggal yang menegakkan semua tahap (draft → Admin →
   invoice → pembayaran → Desainer final check → Produksi → QC → pengambilan)
   sekaligus mencatat event/timeline tiap transisi.
2. **Papan produksi** — kanban dasar sudah ada di `AdminOrdersPage.tsx`
   (`viewMode === 'board'`); tinggal dirapikan menjadi papan Produksi khusus
   dengan antrean SPK siap produksi.
3. **Mutasi stok teraudit** — `inventory_movements` sudah ada
   (`adjustInventoryToCount`); belum semua perubahan stok (reservasi SPK, QC
   waste) tercatat sebagai mutasi.
4. **Audit performa before/after** — belum ada pengukuran terdokumentasi
   (ukuran bundle awal, sebelum/sesudah lazy loading per divisi).
5. **Akun divisi** — belum ada endpoint OWNER-only untuk membuat akun baru.
   Saat ini hanya satu akun admin + penugasan role di `/admin/pengaturan`.
   Password sungguhan tidak boleh masuk repo; pemilik mengisinya saat login.

## Sisa checklist QA yang penting

Dari roadmap bagian 12 (yang masih relevan):

- [ ] SPK belum lengkap tidak dapat dikirim.
- [ ] Admin dapat meminta revisi dengan alasan.
- [ ] Pembayaran ganda tidak tercatat dua kali (idempotensi settlement sudah
      diuji di `server/store.payment.test.ts`).
- [ ] Order belum memenuhi aturan pembayaran tidak dapat masuk produksi.
- [ ] Setelah pembayaran dikonfirmasi, order kembali ke final check Desainer.
- [ ] QC gagal menghasilkan tugas rework yang bisa ditelusuri.
- [ ] Pengambilan parsial dan final tercatat dengan benar (baru parsial).
- [ ] Nomor telepon tidak bocor ke log teknis.

## Yang belum terbukti (jujur)

- Perubahan UI belum saya buka di browser/perangkat nyata; bukti masih gerbang
  tipe, tes, build, dan konfirmasi deploy lewat `/api/health`.
- Sinkronisasi Supabase → Neon belum dijalankan dari lingkungan ini.
- Pengiriman Web Push ke perangkat nyata belum diverifikasi.

## Aturan yang tetap berlaku

- Jangan `git push --force`, `git reset --hard` pada commit yang sudah di-push,
  atau menghapus tabel.
- Skema DB hanya aditif lewat `db/migrations/` (dengan pasangan `.down.sql`).
- Setiap perubahan perilaku wajib punya tes yang gagal bila perbaikan dibatalkan
  (uji mutasi), dan mutasi wajib dipulihkan di blok perintah yang sama.
- Jangan minta konfirmasi untuk pekerjaan yang aman; hentikan diri hanya untuk
  secret/kredensial, migrasi destruktif, atau gerbang yang gagal dua kali pada
  hal yang sama.
- Balas dalam bahasa Indonesia, commit message `tipe(scope): ringkasan`.
