# INTORMA — Implementation Progress Log

Dokumen ini mencatat apa yang **benar-benar** dikerjakan, bukti verifikasinya, dan
apa yang sengaja belum dikerjakan. Angka di sini berasal dari perintah yang
dijalankan pada 2026-12-11 di checkout ini (Node v24.18.0, npm 11.16.0).

## Ringkasan status

| Fase | Status | Bukti |
| --- | --- | --- |
| 0. Audit repository | ✅ Selesai | `docs/INTORMA_TECH_AUDIT.md` |
| 1. Konsolidasi design system | ✅ Selesai (terbatas) | `NotificationRow.tsx` dipakai 2 tempat |
| 2. Hardening API chat | ✅ Selesai | `tests/chat-api.test.ts` (10), `tests/chat-pagination.test.ts` (6) |
| 3. UI chat | ✅ Selesai | `ChatThread.tsx` (paginasi, typing, a11y), utas admin & pelanggan |
| 4. Realtime (Ably) | ⛔ Diblokir | Butuh `ABLY_API_KEY` (R-01/R-15) |
| 5. Pusat notifikasi | ✅ Selesai | `/akun/notifikasi`, migrasi aditif, data-layer 92 cek |
| 6. Hardening Web Push | ✅ Selesai | R-11/R-12/R-13 ditutup: order & payment tercatat per admin, tanpa siaran lama, jam tenang persisten |
| 7. Migrasi ORM/UI framework | ⏸ Ditunda | Keputusan D-2, D-8 |
| 8. Verifikasi akhir | ✅ Selesai | Bagian "Gate akhir" di bawah |

## Angka verifikasi (terakhir dijalankan)

```
npx tsc --noEmit --incremental false     → exit 0
npm run test:unit                         → tests 255, pass 255, fail 0
npm run test:data-layer                   → == 99 lulus, 0 gagal ==
npm run build                             → ✓ Compiled successfully
npm run test:a11y                         → 8 halaman, 0 pelanggaran
node scripts/smoke.mjs (tanpa DB)         → 10 PASS / 0 FAIL / 5 SKIP, exit 2
```

Baseline pada commit `4d01f20` menghasilkan **15 hasil identik** untuk smoke.
Sebelumnya 5 cek dilaporkan FAIL karena rate limiter gagal-tertutup
mengembalikan 503 tanpa database — perilaku aplikasi yang benar, tetapi
pelaporan yang menyesatkan. Sekarang `/api/health` dibaca lebih dulu dan cek
bergantung-DB dilaporkan **SKIP dengan alasan**, dengan exit `2` (tidak lengkap)
yang berbeda dari exit `1` (regresi nyata).

## Fase 2 — API chat

**Perubahan**

- `src/lib/chat.ts`: `MESSAGE_PAGE_SIZE`, `parseMessageCursor`, `chronological`,
  `hasOlderPage` — batas halaman dan parsing kursor murni, bisa diuji tanpa DB.
- `src/lib/chat-store.ts`: `loadMessagePage` (mengambil `limit + 1` untuk tahu
  apakah masih ada halaman), `partnerPresence`.
- `src/lib/chat-shared.ts`: batas rate limit per aksi (`send`/`read`/`typing`/`poll`)
  dan `chatRateKey`.
- `src/app/api/chat/route.ts`: GET bebas tulis kecuali `mark=1`; `read` dipisah
  menjadi dua mode; kursor `before`/`after`; 404 untuk non-anggota.

**Bug yang ditemukan & diperbaiki selama pengujian**

- `read` + `conversationId` ikut mengosongkan seluruh kotak masuk notifikasi.
  Ditemukan saat menulis test; sekarang dibuktikan oleh test yang **gagal bila
  regresi dikembalikan** (uji mutasi manual: menyuntikkan kembali
  `markNotificationsRead` membuat `tests/chat-api.test.ts` gagal).

**Bukti**

```
tests/chat-api.test.ts  (10)      tests/chat-pagination.test.ts  (6)
```

## Fase 3 — UI chat

- `ChatThread.tsx`: tombol "Muat pesan sebelumnya" dengan pemeliharaan posisi
  gulir, indikator lawan bicara mengetik, status kirim/gagal + "Coba lagi",
  header hari, `role="log"` + `aria-live` untuk pembaca layar, dan
  `prefers-reduced-motion` dihormati untuk animasi gulir.
- Utas admin & pelanggan mengambil halaman pertama di server, halaman lama di klien.
- Polling adaptif 4 detik saat aktif → 15 detik saat diam, berhenti saat tab
  tersembunyi, dan menyegarkan langsung saat tab kembali terlihat.

## Fase 5 — Pusat notifikasi

- Halaman baru `/akun/notifikasi`: kotak masuk + preferensi, `noindex`.
- Migrasi `2026-12-04-notification-preferences.sql` (aditif) + `.down.sql`.
- `show_message_preview` (default **false**), `announcement_push`, `security_push`,
  `app_notifications.archived_at`, index partial untuk kotak masuk.
- Baca per item, arsip per item, semua optimistis dengan rollback bila server gagal.
- Lonceng admin: polling `setInterval` 30 detik yang terus berjalan saat tab
  tersembunyi diganti `setTimeout` berantai yang sadar visibilitas.

## Fase 6 — Web Push

- `public/sw.js`: allowlist tujuan klik diekstrak ke `notificationTarget()`;
  fallback berubah dari `/admin` ke `/`; versi cache `intorma-v67`.
- `pushPreview()`: teks generik kecuali pengguna mengaktifkan pratinjau.
- `tests/service-worker.test.ts` menjalankan helper aslinya (4 test).
- **R-11/R-12 (ditutup):** pesanan baru dan pembayaran terverifikasi kini
  memanggil `dispatchAdminNotification` → `notifyAdmins` (catat per admin aktif
  di `app_notifications`, kunci dedupe per pesanan/event) lalu
  `pushToRecipient` per admin. `sendAdminPush` **dihapus**, sehingga siaran ke
  semua perangkat tanpa melihat preferensi tidak bisa muncul lagi. Logika uang
  di `payment-settle.ts` tidak disentuh — hanya baris notifikasinya.
- Fungsi dispatch tidak pernah melempar: kegagalan DB hanya dicatat, supaya
  pembuatan pesanan/pembayaran tidak pernah gagal karena notifikasi.
- **Isolasi per admin:** setiap percobaan push dibungkus `try/catch` sendiri.
  Sebelumnya satu query langganan yang gagal menghentikan loop, sehingga admin
  yang urutannya belakangan tidak menerima push sama sekali. Test
  "kegagalan push satu admin tidak membungkam admin lain" sudah dibuktikan
  lewat mutasi: menghapus `try/catch` membuat test itu gagal.
- **R-13 (ditutup):** jam tenang persisten lewat migrasi aditif
  `2026-12-05-quiet-hours.sql`; form pelanggan mengirim offset zona waktu
  perangkat. Nilai divalidasi di `normalizeQuietHours` *dan* oleh `check`
  constraint, jadi masukan rusak tidak bisa mengaktifkan pemblokiran salah.

### Bukti Fase 6

```
tests/admin-notifications.test.ts  (10)  ← memuat modul asli dengan dua batas I/O di-stub
tests/notification-center.test.ts  (13)  ← termasuk normalisasi jam tenang
data-layer "notifikasi operasional admin" (9) + "jam tenang" (9)
```

Uji pratinjau membuktikan dua hal terpisah: admin yang **tidak** mengizinkan
pratinjau tidak pernah menerima nominal (`Rp 250.000`) di isi notifikasi,
sedangkan admin yang mengizinkannya menerimanya — dan hanya dia.

## Yang belum dikerjakan (dan alasannya)

| Item | Alasan |
| --- | --- |
| Ably / realtime persisten | Tanpa kredensial; polling tetap sesuai spesifikasi §6. |
| ESLint | Belum ada konfigurasi di repo; gate memakai `tsc`. |
| Retensi notifikasi | Butuh kebijakan produk. |

## Catatan operasional

- Migrasi **belum diterapkan** ke database mana pun pada sesi ini. Perintah
  `db-migrate.mjs` dijalankan hanya dalam mode baca (`plan`, `rollback-plan`).
- Deploy pertama yang memakai kolom baru memerlukan migrasi terlebih dahulu;
  kode lama tetap aman terhadap skema baru (kolom memberi nilai default).
- **Jendela deploy (kode baru + skema lama)** sudah disimulasikan di
  `test:data-layer` bagian "skema pra-migrasi": `listNotifications`,
  `unreadNotificationCount`, `archiveNotification`, `notificationPreferences`,
  dan `notifyAdmins` semuanya tetap berjalan tanpa kolom baru. Tanpa cadangan
  ini, jalur polling lintas-pesanan dan kotak masuk akan error 500 sampai
  migrasi dijalankan. Uji ini dibuktikan lewat mutasi (merusak query cadangan
  membuat cek "kotak masuk tetap terbaca tanpa migrasi" gagal).
- Setiap perubahan UI berikutnya wajib menaikkan `CACHE` di `public/sw.js`
  (sekarang `intorma-v67`).
- Smoke test kini jujur soal cakupan: tanpa database ia berhenti dengan exit `2`
  dan 5 `SKIP` beralasan, bukan 5 `FAIL` palsu. Pipeline rilis harus memakai
  environment ber-DB agar mencapai `exit 0`.
