# AGENTS.md — protokol pengembangan otonom INTORMA

Berkas ini adalah **instruksi tetap** untuk agen (manusia atau AI) yang melanjutkan pekerjaan di
repo ini. Tujuannya satu: **memajukan aplikasi tanpa menghentikan pekerjaan untuk meminta
konfirmasi**, sambil tetap tidak berbohong dan tidak merusak produksi.

Baca ini lebih dulu, lalu `docs/INTORMA_IMPLEMENTATION_PROGRESS.md` (catatan nyata), baru
`docs/INTORMA_IMPLEMENTATION_PLAN.md` dan `docs/INTORMA_TECH_AUDIT.md`.

---

## 1. Tumpukan & perintah yang benar

React 19 + TypeScript + Vite 8 + Tailwind 4 (SPA) · Express 5 · PostgreSQL/Neon via
`@neondatabase/serverless`, dengan cadangan JSON di `.data/intorma-store.json` untuk lokal.
Deploy: Vercel, auto-deploy dari push ke `main`. Cron harian `/api/cron/reminders`.

```bash
npm install
npm run lint     # tsc --noEmit — WAJIB exit 0
npm test         # WAJIB 0 gagal
npm run build    # dist/ + api/index.js — WAJIB exit 0
npm run dev      # http://localhost:3300 (butuh ADMIN_SECRET untuk uji admin)
```

Gerbang kebenaran = **lint + test + build**. Bukan "sepertinya jalan".

Untuk uji manual yang butuh admin, set `ADMIN_SECRET` lokal lalu buat token HMAC sendiri; jangan
pernah memakai secret produksi.

---

## 2. Definisi "selesai"

Sebuah pekerjaan boleh di-commit hanya bila **semua** ini benar:

1. `npm run lint` exit 0.
2. `npm test` 0 gagal (jumlah tes tidak boleh turun).
3. `npm run build` exit 0.
4. Perubahan perilaku punya tes baru yang **gagal bila perbaikannya dibatalkan** (uji mutasi).
   Tes yang lulus dengan atau tanpa perubahan tidak membuktikan apa pun.
5. Fitur lama masih jalan: URL tidak berubah, alur pesanan/pembayaran tidak rusak.
6. Klaim di commit message dan dokumen sesuai dengan yang benar-benar dijalankan.

Kalau salah satu tidak terpenuhi: **jangan commit, jangan klaim selesai.** Tulis apa adanya di
`docs/INTORMA_IMPLEMENTATION_PROGRESS.md` sebagai "belum terverifikasi".

---

## 3. Batas otonomi: boleh lanjut sendiri vs harus berhenti

**Lanjut tanpa bertanya** (ini yang diminta pemilik produk):

- Membaca seluruh repo, menjalankan tes, memperbaiki bug, menulis tes.
- Implementasi fitur dari backlog §5.
- Commit + push ke `main` + deploy, **hanya bila gerbang §2 hijau**.
- Memperbarui dokumen progres/plan.
- Regenerasi `api/index.js` lewat `npm run build` (jangan pernah mengeditnya tangan).
- Refactor internal yang tidak mengubah URL, kontrak API, atau data.

**Berhenti dan tulis laporan, jangan dipaksa:**

- Butuh secret/kredensial yang hanya pemilik punya (VAPID, `ABLY_API_KEY`, `ADMIN_SECRET` produksi).
  Jangan mengarang nilai, jangan menaruhnya di repo.
- Migrasi DB yang destruktif (`drop`, `alter ... type`, hapus kolom, hapus data). Skema hanya boleh
  **aditif**.
- Mengubah URL publik, menghapus fitur, atau mengubah alur pesanan/pembayaran yang sedang dipakai.
- Gerbang gagal dua kali berturut-turut pada hal yang sama → berhenti, jangan menambal asal-asalan.
- Menyentuh data produksi selain `GET`.

**Dilarang sama sekali:** `git push --force`, `git reset --hard` pada commit yang sudah di-push,
menghapus tabel, menulis klaim "sudah diuji" untuk hal yang tidak dijalankan, menambal tes agar
hijau, atau menonaktifkan penjaga keamanan agar build lewat.

---

## 4. Cara memilih pekerjaan berikutnya

Urutkan: **(a)** yang memperbaiki kebenaran/keamanan, **(b)** yang menyelesaikan fitur setengah jadi,
**(c)** yang meningkatkan UX terukur, **(d)** yang kosmetik. Ambil **satu** item, selesaikan sampai
gerbang hijau, commit, baru ambil berikutnya. Jangan mengerjakan lima hal setengah jadi.

Sebelum mulai: `git pull --ff-only origin main` — repo ini pernah tertinggal 8 commit dan
auto-merge menghasilkan route duplikat yang tidak terdeteksi `git`. Setelah pull, **selalu** baca
`git diff` hasil merge dan jalankan gerbang; konflik yang "selesai" belum tentu benar.

---

## 5. Backlog berprioritas (per `c90834a`)

### P1 — kebenaran data

- ~~**Satukan model read-state**~~ — **selesai.** `/api/chat/unread` kini memakai
  `storeRepo.getUnreadTotals()` = pesan chat + pesan pesanan, sumber yang sama dengan
  `/api/inbox`. Dikunci oleh `server/routes/unread-agreement.test.ts`. Sebelumnya badge
  lonceng pelanggan menampilkan 0 walau ada balasan studio.
- ~~**`db/schema.sql` menyesatkan**~~ — **selesai (`aa648f4`).** Berkas tidak dirujuk kode;
  ditandai `DEPRECATED` di kepala berkas dengan pointer ke `ensureNeonSchema()` +
  `db/migrations/`. Hapus berkasnya menunggu persetujuan pemilik.
- ~~**DDL `rate_limit_hits`/`admin_sessions` di dalam `if (!hasOrders)`**~~ — **selesai
  (`b4615ab`).** Database produksi yang sudah punya `orders` tidak pernah dibuatkan kedua tabel
  lewat `ensureNeonSchema()`. DDL dipindah keluar blok if; dikunci
  `server/schema-legacy-db.test.ts` (mutasi M71 menggigit, 2 tes gagal). Bukti produksi:
  `/api/health` commit `b4615ab8`.
- ~~**`uploads` menyimpang dari migrasi**~~ — **selesai (`35032d7`).** Migrasi `0001` membuat
  `uploads (order_code, file_id)` sementara kode memakai `(code, mime, size, storage,
  drive_file_id)`. Akibatnya database yang dibangun HANYA dari migrasi akan patah di
  `/api/drive/finalize-upload`. Migrasi `0005` menyelaraskannya secara aditif.
  **Pelajaran umum:** `ensureNeonSchema()` menutupi penyimpangan migrasi di produksi. Setiap kali
  menambah tabel/kolom, jalankan `server/migrations-sql.test.ts` agar bentuk dari migrasi diuji.

### P2 — UX terukur

- ~~**Target sentuh < 44px**~~ — **selesai** (`4f63590`). `InboxButtons` sudah benar sejak dulu;
  yang benar-benar < 44px adalah tautan footer (16px), `.chip` (34px), dan toggle push (24px).
  Diperluas lewat `::before`, bukan visual. Diukur 320/390/768/1280px: 0 dari ~34 elemen gagal.
  Jebakan pengukuran ada di dokumen progres §P2 — `elementFromPoint` mengembalikan `null` di luar
  viewport, jadi **gulir dulu** elemennya ke tampilan sebelum mengukur.
- Uji layout di 320/390/768/1280 setelah setiap perubahan UI; `scrollWidth === clientWidth`.
- ~~**Kartu BCA tidak berukuran fisik tetap**~~ — **selesai (`3c109ce`).** Kartu memakai ukuran
  8,7 x 5,5 cm (328,81 x 207,86 px @96dpi) lewat `.bca-card-slot`/`.bca-card-frame`, dan hanya
  turun proporsional saat kontainer lebih sempit dari 328,82 px (320 px) dengan tombol tetap
  44 px lewat kompensasi `--bca-scale`. Kontras tema terang (`--text-muted` `#666670`,
  `--accent-on-soft`), role/heading/daftar, dan `robots.txt` diperbaiki; dikunci
  `src/lib/ui-ux-hardening.test.ts` (10 tes, mutasi M72–M86 menggigit).

### P3 — fitur

- **Phase 7 — lampiran chat.** Prasyarat keamanan upload **sudah beres** (`21bebe8`, `35032d7`,
  `1ca6fe7`): sesi upload butuh identitas, berkas butuh tanda tangan/kepemilikan, berkas unggahan
  pelanggan bisa dipakai sekali pada pesanan baru, dan ada kuota 10 berkas / 300 MB per nomor per
  jam. Lampiran chat masih butuh desain: lampiran melekat pada PESAN, bukan pesanan, jadi aturan
  kepemilikan harus mengikuti percakapan (`conversation_members`), bukan kolom tautan pesanan.
- ~~**Quiet hours** untuk notifikasi~~ — selesai (`src/lib/quiet-hours.ts`). Antrean kirim ulang
  sudah ada (`server/gateways/quiet-queue.ts`, `quiet_push_queue`), **tetapi belum terbukti
  berjalan di produksi**: `/api/cron/reminders` menolak penjadwal Vercel dengan 401 kecuali
  `CRON_SECRET` diisi. Perlu keputusan pemilik — lihat dokumen progres §"TEMUAN: drain".

### 5b. Bertahan saat model mati di tengah jalan (WAJIB)

Kuota model bisa habis **kapan saja, termasuk di tengah langkah**. Ini sudah terjadi dua kali dan
keduanya meninggalkan kerusakan yang tidak kelihatan:

1. Model dipindah saat thread berjalan → giliran mati `403 theos_insufficient`, pekerjaan berhenti
   tanpa pernah dipulihkan.
2. Putaran mati tepat setelah **sabotase uji mutasi** → penjaga kepemilikan lampiran chat terhapus
   dari working tree dan sempat tidak terdeteksi. `npm test` **lulus** dengan penjaga terhapus,
   karena tes yang membuktikannya juga memakai penanda yang sama.

Aturan yang mengikat setiap putaran:

- **Commit dulu, mutasi kemudian.** Jangan pernah memulai uji mutasi selama masih ada pekerjaan
  hijau yang belum ter-commit. Commit `wip(test): ...` boleh dan lebih baik daripada kehilangan
  kerja.
- **Setiap mutasi dipasangkan dengan pemulihannya di blok perintah yang sama**: `Copy-Item`
  sebelum, `Move-Item` sesudah. Jangan menaruh mutasi di satu panggilan dan pemulihan di panggilan
  berikutnya.
- **Setiap penanda mutasi harus berawalan komentar `MUTASI-N`** agar dapat ditemukan tanpa git.
- **Mulai setiap putaran dengan memeriksa sisa mutasi:**

  ```bash
  node scripts/recovery/restore-mutations.mjs --check   # exit 1 = ada sisa
  node scripts/recovery/restore-mutations.mjs           # pulihkan yang dikenali
  ```

  Skrip ini hanya memulihkan sabotase yang kita tulis sendiri (dikenali dari penandanya), tidak
  memakai `git reset`, dan tidak menyentuh perubahan lain.
- **Mutasi tidak boleh ikut menghapus penanda mutasi lain.** Jaga agar setiap blok yang disabotase
  tetap bisa dikenali.
- **Setelah pulih, jalankan gerbang penuh** — jangan percaya hasil tes yang dijalankan saat repo
  masih dalam keadaan sabotase.

Batas yang nyata, jangan dijanjikan lebih: agen **tidak bisa** menjadwalkan ulang dirinya sendiri
dari dalam thread (tool penjadwal menolak panggilan rekursif). Kelangsunganan berasal dari jadwal
yang dibuat pemilik, ditambah disiplin commit di atas.

---

## Jebakan keamanan yang sudah dibuktikan (jangan diulang)

- **Header HTTP dari klien tidak bisa dipercaya**, termasuk `x-vercel-cron`, `x-vercel-id`, dan
  `user-agent`. Diuji di produksi: `X-Vercel-Id` palsu **bertahan** sampai ke aplikasi. Jangan
  pernah memakai header sebagai bukti "permintaan ini dari Vercel". Autentikasi harus berbasis
  rahasia (`CRON_SECRET`), bukan pola header.
- **Kode upload Drive bukan rahasia.** Dibuat dari sebagian sesi + timestamp. Jangan pernah memakai
  `/api/upload/:code` sebagai satu-satunya kunci akses; wajib ada tanda tangan, admin, atau
  kepemilikan pesanan.
- **Uji mutasi wajib diverifikasi benar-benar diterapkan.** Saya sempat melaporkan "mutasi tidak
  menggigit" padahal mutasinya gagal diterapkan (sintaks `node -e` bersarang, `require` di ESM,
  CRLF). Pakai berkas skrip `.cjs`, dan pastikan teks target benar-benar berubah sebelum
  menyimpulkan apa pun dari hasil tes.


### Terblokir (jangan dikerjakan tanpa pemilik)

- **Ably / realtime** — butuh `ABLY_API_KEY`. Polling 10 detik adalah baseline yang jujur.
- **Kunci VAPID** — **sudah beres, tidak perlu env.** `/api/push/config` di produksi
  mengembalikan `configured:true`; kunci dibuat sendiri dan disimpan di `app_settings`
  (`server/lib/vapid.ts`). Env `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY` hanya jalur luapan.
- **Web Push delivery** — konfigurasi & jalur kirim terbukti; **pengiriman ke perangkat nyata
  belum pernah diverifikasi**. Jangan klaim "push sudah jalan di HP pelanggan" sebelum ada bukti
  dari perangkat sungguhan.
- **Mencabut `x-customer-wa`** — perlu SPA mengirim sesi bertanda tangan lebih dulu.
- ~~**Mengeluarkan `api/index.js` dari git**~~ — **DILARANG. Sudah dicoba dan mematikan API
  produksi** (`/api/health` membalas HTML SPA, bukan JSON). Vercel tidak mendaftarkan fungsi
  serverless dari berkas hasil build; berkas itu wajib ada di repo. Lihat koreksi di dokumen
  progres.

---

## 6. Resep verifikasi (yang benar-benar dipakai)

Jangan hanya percaya status HTTP. SPA bisa membalas 200 untuk halaman yang crash.

```bash
# 1. Gerbang
npm run lint && npm test && npm run build

# 2. API nyata (lokal)
curl -s -o /dev/null -w "%{http_code}\n" -H "x-customer-wa: 6281200000011" \
  http://localhost:3300/api/chat/conversations
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3300/api/inbox   # harus 403 tanpa identitas

# 3. Produksi setelah push
curl -s https://in-torma.vercel.app/api/health     # commit harus SHA yang baru
```

- **Cache browser menipu.** Setelah deploy, tab yang sudah terbuka bisa memuat `index.html` lama dan
  menampilkan 404 padahal server sudah benar. Bandingkan hash aset di HTML produksi
  (`curl ... | grep -o 'assets/index-[^"]*'`) dengan yang dimuat browser, lalu reload dengan
  `?cb=<timestamp>`.
- **Bukti UI = render, bukan 200.** Buka halaman, pastikan teks/komponen muncul dan console bersih.
- **Verifikasi produksi hanya dengan `GET`.** Jangan membuat pesanan/pembayaran nyata untuk uji.

---

## 7. Konvensi repo

- Commit message bahasa Indonesia, format `tipe(scope): ringkasan` (`feat`, `fix`, `refactor`,
  `docs`, `build`, `test`). Jelaskan **apa yang diverifikasi**, bukan hanya apa yang diubah.
- Jangan commit artefak: `dist/`, `dist-server/`, `browser/`, `.tools/`, `.data/` (sudah di
  `.gitignore`).
- Skema DB: hanya migrasi aditif di `db/migrations/`, dengan pasangan `.down.sql`. Jangan mengedit
  `ensureNeonSchema()` tanpa migrasi.
- Tema: **gelap adalah default**. `--accent` menjadi `#fafafa` di mode gelap, jadi teks di atas
  aksen wajib memakai `text-[var(--on-accent)]`.
- Target sentuh minimal 44px; kontrol kecil diperluas dengan `::before` agar tata letak tidak
  berubah.
- Identitas tidak pernah diambil dari body request: admin dari bearer token, pelanggan dari sesi
  bertanda tangan. Kepemilikan dicek di server pada setiap operasi.

---

## 8. Laporan

Setelah setiap putaran kerja, perbarui `docs/INTORMA_IMPLEMENTATION_PROGRESS.md`: apa yang berubah,
perintah apa yang dijalankan beserta hasilnya, dan **apa yang masih belum terbukti**. Bagian
"belum terbukti" wajib ada dan wajib jujur — itu bagian paling berguna dari dokumen ini.
