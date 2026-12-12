# INTORMA — Security Notes

Status: **Fase 0–8 (sebagian) — 2026-12-11**
Dokumen ini merangkum postur keamanan *setelah* perubahan, keputusan desain yang
sengaja diambil, dan risiko yang **masih terbuka**. Tidak ada kredensial yang
dicantumkan di sini.

---

## 1. Prinsip yang dipertahankan

| Prinsip | Cara diterapkan |
| --- | --- |
| Identitas tidak pernah dari klien | Semua server action/route mengambil id penerima/pelaku dari sesi (`currentAdmin()`, `getCustomer()`, `currentChatActor()`). Tidak ada `recipientId`/`customerId` dari body. |
| Otorisasi di dalam SQL | Keanggotaan percakapan (`isMember`) dan kepemilikan notifikasi (`recipient_kind`, `recipient_id`) diperiksa di klausa `where`, bukan hanya di JavaScript. |
| Gagal tertutup | Rate limiter mengembalikan **503** bila database tidak tersedia; tidak pernah membiarkan permintaan lolos. |
| Tanpa kebocoran keberadaan data | Percakapan milik orang lain dan percakapan yang tidak ada sama-sama menghasilkan `404` dengan pesan identik. |
| Respons privat tidak di-cache | `/api/chat` selalu `Cache-Control: no-store, max-age=0`. |

## 2. Chat & notifikasi

### 2.1 Perbaikan pada fase ini

1. **Polling tidak lagi menulis ke database.** Sebelumnya setiap GET menandai
   percakapan dibaca (tulis tiap 4 detik per tab). Sekarang GET bebas tulis;
   penandaan hanya lewat `mark=1` atau aksi `read` eksplisit.
2. **Pemisahan dua "read" yang sebelumnya tercampur.** `read` dengan
   `conversationId` dahulu menandai seluruh kotak masuk notifikasi sebagai
   dibaca sebagai efek samping. Sekarang:
   - `read` + `conversationId` → hanya pesan percakapan itu;
   - `read` tanpa `conversationId` → aksi eksplisit "tandai semua notifikasi".
3. **Rate limit per aksi dan per pelaku**, bukan satu kuota `chat:<kind>` global:
   `send` 30/menit, `read` 60/menit, `typing` 20/menit, `poll` 120/menit,
   dengan kunci `chat_<aksi>:<jenis>:<id>`.
4. **Validasi masukan**: `action` di-whitelist; `conversationId` hanya bilangan
   bulat positif (< 2^31); cursor pesan hanya `/^\d{1,15}$/`; `limit` dibatasi
   ukuran halaman default bila tidak valid.
5. **`chatTyping` memeriksa keanggotaan** sebelum menulis status mengetik.

### 2.2 Notifikasi

- **Privat adalah default.** `notification_preferences.show_message_preview`
  bernilai `false` secara default, sehingga layar kunci hanya menampilkan teks
  generik ("Ada balasan baru dari tim in.torma…"). Isi pesan tidak pernah dikirim
  ke layanan push atau OS kecuali pengguna mengaktifkannya sendiri.
- **`normalizeNotificationPreferences` hanya menerima boolean.** Payload yang
  tidak lengkap tidak pernah membuka pratinjau. Kunci asing diabaikan.
- **Baca per item idempoten & anti-IDOR.** `markNotificationsRead(ids)` dan
  `archiveNotification(id)` memfilter dengan `recipient_*` di SQL; id milik orang
  lain menghasilkan 0 baris dan tidak berpengaruh.
- **Arsip bukan hapus.** `archived_at` menyembunyikan notifikasi dari daftar
  penerima tanpa menghapus baris — riwayat tetap utuh untuk audit/admin.
- **Kategori `security`** tidak dapat dimatikan lewat preferensi kategori; hanya
  sakelar global dan jam tenang yang berlaku.

### 2.3 Service worker (klik notifikasi)

- Tujuan klik memakai **allowlist positif**: `/admin`, `/akun/`, `/portal`,
  `/lacak/`, `/nota/`, `/bayar/`.
- Origin harus sama; `https://`, `//host`, dan path tak dikenal jatuh ke `/`.
- **Fallback bukan lagi `/admin`.** Sebelumnya tujuan tak dikenal dikirim ke
  panel admin, yang salah untuk pelanggan.
- Perilaku ini diuji dengan **menjalankan** helper aslinya
  (`tests/service-worker.test.ts`), bukan sekadar regex, termasuk kasus
  `/administrator` yang harus ditolak.

## 3. Database

### 3.1 Migrasi

`db/migrations/2026-12-04-notification-preferences.sql` bersifat **aditif**:

- hanya `add column if not exists` dan `create index if not exists`;
- semua kolom baru punya `default` yang aman (`false` untuk pratinjau,
  `true` untuk pengumuman/keamanan);
- tidak mengubah atau menghapus kolom lama, sehingga deploy lama tetap berjalan
  terhadap skema baru;
- rollback tersedia di `...down.sql` dan **ditandai destruktif** (menghapus
  preferensi tersimpan), wajib `--confirm-backup`.

Verifikasi yang sudah dilakukan:

```
node --import tsx scripts/db-migrate.mjs plan              → pending=11, drift=0
node --import tsx scripts/db-migrate.mjs rollback-plan --version 2026-12-04-notification-preferences
```

Keduanya jalan **mode baca saja**; tidak ada perubahan pada database nyata.

### 3.2 Index

`app_notifications_recipient_idx (recipient_kind, recipient_id, id desc) where archived_at is null`
melayani daftar kotak masuk dan hitungan unread. Partial index menjaga ukuran
tetap kecil karena baris terarsip tidak diindeks.

## 4. Data pribadi

| Data | Lokasi | Catatan |
| --- | --- | --- |
| Isi pesan chat | `messages.body` | Ditampilkan hanya ke anggota percakapan. |
| Pratinjau push | payload web push | **Teks generik** kecuali pengguna mengaktifkan pratinjau. |
| Email/nama pelanggan | `customers` | Tidak pernah dikirim ke respons publik. |
| Sesi | cookie `int_admin` / `int_customer` | Ditandatangani HMAC; `token_version` memungkinkan pencabutan. |

Jam tenang (`QuietHours`) kini **dipersistensikan** (migrasi
`2026-12-05-quiet-hours.sql`: `quiet_hours_enabled`, `quiet_start`, `quiet_end`,
`quiet_offset_minutes`). Offset zona waktu diambil dari perangkat pengguna, bukan
dari server, karena server tidak tahu lokasi pengguna. **Tanpa offset yang sah,
jam tenang sengaja tidak aktif** — lebih baik tidak memblokir daripada salah
memblokir. Nilai dari klien divalidasi dua kali (`normalizeQuietHours` sebelum
tulis, dan `check` constraint di database) sehingga jam rusak tidak bisa masuk
lewat jalur mana pun. Jam tenang hanya memblokir push; notifikasi tetap
tersimpan di kotak masuk dan tidak pernah menahan kategori `security`
(percobaan masuk/perubahan keamanan tetap dikirim).

## 5. Risiko yang masih terbuka

| ID | Risiko | Dampak | Mitigasi saat ini | Tindak lanjut |
| --- | --- | --- | --- | --- |
| ~~R-11~~ | ~~Push pesanan/pembayaran tidak tercatat di `app_notifications`~~ | — | **Ditutup.** `notifyAdmins` mencatat per admin aktif di jalur order & payment; kotak masuk admin kini lengkap. Bukti: `tests/admin-notifications.test.ts`, data-layer "notifikasi operasional admin" | — |
| ~~R-12~~ | ~~`sendAdminPush` mengirim ke semua perangkat admin tanpa preferensi~~ | — | **Ditutup.** Fungsi dihapus; diganti `dispatchAdminNotification` → `pushToRecipient` per admin, mengikuti `pushEnabled`, `orderPush`, pratinjau, dan jam tenang. Bukti: 3 test pratinjau/preferensi + 1 test yang memastikan `sendAdminPush` tidak kembali | — |
| ~~R-13~~ | ~~Jam tenang belum disimpan/dipakai~~ | — | **Ditutup.** Migrasi aditif + `normalizeQuietHours` + form pelanggan (offset dari perangkat). Constraint DB menolak jam tidak sah. Bukti: data-layer "jam tenang" (9 cek) | — |
| R-14 | Belum ada retensi/pembersihan notifikasi | Tabel tumbuh | Index partial | Job cron retensi |
| R-15 | Ably realtime belum aktif | Latensi ≤4 detik | Adaptive polling | Tunggu `ABLY_API_KEY` |
| ~~R-16~~ | ~~Smoke test melaporkan 5 FAIL palsu tanpa DB~~ | — | **Ditutup.** Smoke membaca `/api/health`: cek bergantung DB jadi `SKIP` dengan alasan eksplisit; exit `2` = cakupan tidak lengkap (bukan gagal). 10 PASS / 0 FAIL / 5 SKIP tanpa DB | — |
| R-17 | ESLint belum dikonfigurasi | Gate lint tidak tersedia | `tsc` + test + build dipakai sebagai gate | Setup `eslint` pada fase terpisah |

## 6. Cara memutar ulang bukti

```bash
npx tsc --noEmit --incremental false      # 0 error
npm run test:unit                          # 255 test lulus
npm run test:data-layer                    # 99 cek lulus (Postgres/PGlite)
npm run build                              # sukses
npm run start & npm run test:a11y          # 8 halaman, 0 pelanggaran
BASE_URL=http://127.0.0.1:3000 node scripts/smoke.mjs
#   tanpa DB → 10 PASS, 0 FAIL, 5 SKIP, exit 2 ("cakupan tidak lengkap")
#   dengan DB → 15 PASS, exit 0
```

Exit code smoke sengaja dibedakan: `0` lengkap, `1` ada regresi nyata, `2`
tidak lengkap karena database tidak tersedia. Jangan perlakukan `2` sebagai
lulus penuh di pipeline rilis.
