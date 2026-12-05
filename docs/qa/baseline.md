# in.torma — Baseline QA

> Dokumen Fase 0. Merekam kondisi pengujian awal dan diperbarui mengikuti kondisi
> saat ini, agar setiap kemunduran bisa dibuktikan terhadap angka ini.

## 1. Lingkungan Pengukuran

| Item | Nilai |
| --- | --- |
| OS | Windows (PowerShell 7) |
| Node.js | v26.3.1 |
| npm | 11.16.0 |
| Commit | `main` — batch Desember 2026 |
| Database | Tidak ada `DATABASE_URL` → store JSON lokal |

## 2. Hasil Baseline

| Perintah | Hasil | Waktu |
| --- | --- | --- |
| `npm run lint` (`tsc --noEmit`) | **0 error** | ~40 dtk |
| `npm test` | **205 test lulus, 0 gagal** | ~3,3 dtk |
| `npm run build` | **sukses**; `dist/` + `api/index.js` + `dist-server/server.js` dihasilkan | ~4 dtk |

## 3. Peta Pengujian

32 berkas uji unit di `src/lib/` + 3 berkas uji integrasi HTTP di `server/routes/`.

| Area | Berkas uji | Yang dijaga |
| --- | --- | --- |
| Harga | `pricing.test.ts` | Area, minimum, pembulatan, opsi count/breakdown, promo |
| Audit harga | `pricing-audit.test.ts` | `min_qty`, `max_qty`, `min_price`, `round_to`, grup kosong, catatan minimum |
| Pesanan (HTTP) | `routes/api.integration.test.ts` | `POST /api/quote`, promo server, kepemilikan pesanan, anti-enumerasi |
| Login admin (HTTP) | `routes/admin-secret.test.ts` | Produksi tanpa `ADMIN_SECRET` → 503, bukan 401 misterius |
| Status | `status.test.ts` | Transisi status yang sah |
| Pembayaran | `payment.test.ts`, `payment-reminder.test.ts` | Instruksi bayar, kelayakan pengingat |
| Pelanggan | `customer.test.ts` | Kepemilikan & ringkasan pelanggan |
| Produksi | `production.test.ts`, `workflow.test.ts` | Checklist produksi, SPK, verifikasi desain, tugas lapangan |
| Inventori | `inventory.test.ts` | Mutasi stok |
| Pengadaan | `procurement.test.ts` | Penerimaan PO |
| Pesan & proof | `messages.test.ts`, `proofs.test.ts` | Normalisasi isi pesan, proof, feedback |
| Pembatalan | `cancellation.test.ts` | Alasan & penghalang pembatalan |
| Reorder & kutipan | `reorder.test.ts`, `quote-share.test.ts` | Pemulihan snapshot, teks kutipan |
| Format & tenggat | `format.test.ts`, `deadline-input.test.ts`, `calendar.test.ts` | Normalisasi WA/kode, input tenggat |
| Analitik & ekspor | `analytics` (tak langsung), `export-csv.test.ts` | Metrik & CSV |
| Alat cetak | `print-tools.test.ts` | Konversi satuan, mata ayam, imposition, jarak baca/DPI |
| Alat desain | `design-tools.test.ts` | Pre-flight DPI/bleed, nama file, label, kontras WCAG |
| Fisika cetak | `print-physics.test.ts` | Kaliber kertas, geometri gulungan, pemakaian tinta, waktu kering |
| Kapasitas studio | `capacity.test.ts` | Beban harian, antrean, keterlambatan, ambang tone |
| Command palette | `command.test.ts` | Skor fuzzy, filter hasil, navigasi indeks |
| Badge pelanggan | `customer-badges.test.ts` | Ambang langganan/VIP, pembatalan berulang, prioritas badge |
| Filter tanggal | `date-filter.test.ts` | `DDMMYY`, bentuk berpemisah, tanggal mustahil, preset minggu/bulan |
| Ganti password | `admin-password.test.ts` | Boot app: bootstrap, password lama salah, password pendek, tanpa token, password baru berlaku |
| SEO & rute | `route-meta.test.ts` | Metadata, `noindex` konsol admin |
| PWA & gateway | `pwa.test.ts`, `gateway-config.test.ts`, `mockup.test.ts` | Panduan instalasi, konfigurasi gateway |
| Push | `push` (dipakai UI) | Daftar/berhenti langganan |

## 4. Uji Integrasi: Isolasi Data

`server/routes/api.integration.test.ts` menjalankan aplikasi Express sungguhan di port acak
dan **tidak menyentuh data pengembangan**:

```
INTORMA_DATA_DIR = <direktori sementara>
DATABASE_URL     = ''            # paksa store JSON
LOG_LEVEL        = 'error'       # senyapkan log HTTP
```

Variabel di-set sebelum `await import('../app')`, karena `server/env.ts` memuat
`dotenv/config` sekali saat modul diimpor. Store membaca `INTORMA_DATA_DIR` lewat
`resolveStorePath()` sehingga `.data/intorma-store.json` tidak pernah dibuka. Direktori
sementara dihapus setelah suite selesai.

## 5. Celah Pengujian (diketahui, belum ditutup)

1. **Tidak ada E2E browser** (Playwright/Cypress). Alur UI diverifikasi manual.
2. **Tidak ada uji terhadap Postgres asli** — semua uji memakai store JSON.
3. **Pembatas laju** belum diuji otomatis (butuh banyak request; diuji manual).
4. **Webhook Midtrans** belum punya uji tanda tangan.
5. **Uji aksesibilitas & visual regression** belum ada.
6. Komponen React belum diuji (tidak ada Testing Library).

Menambah uji untuk celah 1–3 masuk backlog P1; jangan mengklaim "teruji" untuk area
yang hanya diverifikasi manual.

## 6. Checklist Asap Manual (jalankan sebelum rilis)

```
[ ] /                -> katalog tampil, harga sesuai katalog
[ ] /kalkulator      -> ubah qty/ukuran/opsi, total berubah, promo berlaku
[ ] Buat pesanan     -> dapat kode INT-*, halaman lacak terbuka
[ ] /lacak/<kode>    -> tanpa nomor WA: 401; nomor salah: 404; nomor benar: detail
[ ] Kirim bukti bayar-> status 'menunggu verifikasi'
[ ] /admin login     -> berhasil; refresh halaman tetap masuk (token sessionStorage)
[ ] /admin/pemilik   -> sapaan, omzet, fokus risiko, agenda event tampil
[ ] /admin/studio    -> papan SPK, beban desainer, aksi maju tahap
[ ] /admin/lapangan  -> filter status, jadwal, dan detail tugas
[ ] /admin/kalender  -> ganti bulan/tipe, salin brief
[ ] /admin/vendor    -> kartu pemasok, WA, link toko, salin restock
[ ] /admin/pesanan   -> ubah status, checklist produksi, balas WA
[ ] /admin/layanan   -> audit harga tampil, simulator menghitung, simpan layanan
[ ] /admin/inventori -> tambah item, mutasi stok
[ ] /admin/fisika    -> kalkulator kertas, gulungan, tinta, waktu kering berubah
[ ] /admin/sistem    -> health, build, kapasitas, dan cache tampil
[ ] Ctrl+K           -> palette terbuka, filter berjalan, Enter membuka halaman
[ ] /admin/pengaturan-> simpan pengaturan pembayaran
[ ] Logout admin     -> token dibuang, route admin 401
```

## 7. Catatan Perkakas

- Satu lockfile: `package-lock.json`. `npm install` berjalan normal; `bun.lock` lama
  sudah dihapus agar tidak ada dua sumber dependensi.
- `api/index.js` dan `dist/` adalah artefak build. Regenerasi dengan `npm run build`,
  jangan menyunting atau menyelesaikan konflik file tersebut secara manual.
- `api/index.js` menyertakan timestamp build, sehingga selalu berubah setelah build.
- Uji dijalankan dengan `tsx --test`; pola glob harus dikutip di PowerShell:
  `npx tsx --test "server/routes/*.test.ts"`.
