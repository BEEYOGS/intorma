# in.torma — Kondisi Keamanan Saat Ini

> Dokumen Fase 0. Menjelaskan kontrol keamanan yang **sudah ada**, celah yang
> diketahui, dan urutan penutupannya. Tidak ada kredensial atau nilai rahasia
> yang ditulis di dokumen ini.

## 1. Ringkasan

| Area | Status |
| --- | --- |
| Autentikasi admin | Token HMAC stateless, 7 hari, disimpan di sessionStorage tab |
| Otorisasi admin | Setiap route memanggil `verifyAdminHeader(req)` sendiri; belum ada peran |
| Identitas pelanggan | Nomor WhatsApp di header `x-customer-wa`; belum ada OTP |
| Pembatas laju | Login, tulis, pencarian pesanan, pencarian pelanggan, webhook |
| Header keamanan | Helmet + header Vercel; CSP belum disetel aplikasi |
| Validasi input | Validasi manual per route; body maksimum 5 MB |
| Audit | `audit_log` untuk aksi admin & sistem, termasuk login gagal |
| Rahasia | Hanya dari environment; tidak ada di repo |

## 2. Autentikasi Admin

- Token dibuat `signAdminToken(actor)` (`server/lib/middleware.ts`):
  `base64url(actor).expiresAt.nonce.HMAC-SHA256(payload, secret)`.
- Masa berlaku **7 hari**, diverifikasi dengan `timingSafeEqual`.
- Kunci: `ADMIN_SECRET` (fallback `SESSION_SECRET`). Bila keduanya kosong, dipakai
  **secret acak per proses** (`EPHEMERAL_ADMIN_SECRET`).
- Password: `ADMIN_PASSWORD` (env) atau akun di `admin_accounts` dengan hash **scrypt**
  (garam per akun, 64 byte, `timingSafeEqual`).
- Token klien disimpan di `sessionStorage` (`setAdminToken`), bukan `localStorage`:
  refresh tidak memaksa login, tetapi token tidak dibagikan ke tab lain dan hilang saat tab ditutup.
  Risiko XSS tetap sama seperti token bearer lain; jangan menaruh markup tak tepercaya di konsol.
- Login & setup awal memakai `authLimiter` (20 percobaan / 15 menit / IP).
- Login gagal menulis audit `ADMIN_LOGIN_FAILED` tanpa menyimpan kata sandi.
- **Produksi tanpa `ADMIN_SECRET`**: `POST /api/admin/login` dan `/api/admin/bootstrap`
  menjawab **503** dengan pesan konfigurasi; `GET /api/admin/auth-status` mengirim
  `secretRequired: true` sehingga halaman login menonaktifkan formulir dan menjelaskan
  penyebabnya. Di lokal, secret sementara tetap dipakai agar pengembangan tidak terhambat.

### Celah yang diketahui

| # | Celah | Dampak | Rencana |
| --- | --- | --- | --- |
| A1 | `ADMIN_SECRET` kosong → secret acak per proses | Token admin tidak valid antar instance/restart | **Ditutup sebagian:** produksi menolak login dengan 503 + pesan konfigurasi (lihat §2) |
| A2 | Token tidak bisa dicabut sebelum kedaluwarsa | Logout hanya menghapus token di klien; token yang bocor berlaku 7 hari | P1: `admin_accounts.token_version` + pemeriksaan di middleware |
| A3 | Kolom `role` tidak ditegakkan | Operator bisa melakukan aksi setara owner (mis. pengaturan, hapus) | P1: matriks izin per peran |
| A4 | `UPLOAD_TOKEN_SECRET` jatuh ke `ADMIN_SECRET` bila kosong | Satu kebocoran membuka dua jenis token | P1: wajibkan secret terpisah |
| A5 | Tidak ada 2FA untuk akun admin | Pencurian kata sandi langsung berujung akses penuh | P2 |

## 3. Identitas & Otorisasi Pelanggan

- `GET /api/orders/:code` membuka pesanan bila header `x-customer-wa` cocok dengan
  nomor pemesan (`isOrderOwnedBy`), atau pemanggil membawa token admin.
- Tanpa nomor → **401** `{ needsWa: true }`; nomor salah atau kode tidak ada → **404**
  dengan pesan identik, sehingga kode pesanan tidak bisa dienumerasi.
- Pencarian pesanan dari nomor (`POST /api/customers/lookup`) dibatasi
  `customerLookupLimiter` (12 kegagalan / 10 menit); pembacaan pesanan
  `orderLookupLimiter` (20 kegagalan / 10 menit, `skipSuccessfulRequests`).
- Respons memuat data pribadi diberi `Cache-Control: no-store`.

### Celah yang diketahui

| # | Celah | Dampak | Rencana |
| --- | --- | --- | --- |
| C1 | `/api/customer/auth` memberi akses portal hanya dengan nomor WhatsApp | Siapa pun yang tahu nomor pelanggan bisa melihat riwayat pesanannya | P1: OTP WhatsApp + sesi berumur pendek |
| C2 | `orders.access_token` sudah ada tetapi tidak dipakai | Tidak ada tautan lacak bertoken (hanya nomor WA) | P1: tautan bertoken untuk nota/lacak |
| C3 | Nomor WA pelanggan tersimpan sebagai identitas tunggal | Perubahan nomor = kehilangan akses; nomor daur ulang = akses warisan | P2 |

## 4. Pembatas Laju

| Limiter | Jendela | Batas | Dipakai di |
| --- | --- | --- | --- |
| `authLimiter` | 15 menit | 20 | login admin, bootstrap admin, auth pelanggan |
| `writeLimiter` | 10 menit | 60 | buat pesanan, bukti bayar, quote, aksi tulis pelanggan |
| `orderLookupLimiter` | 10 menit | 20 gagal | lacak pesanan, pesan, proof, status pembayaran |
| `customerLookupLimiter` | 10 menit | 12 gagal | lookup pelanggan |
| `webhookLimiter` | 1 menit | 240 | webhook Midtrans & WhatsApp |

`app.set('trust proxy', 1)` dipakai agar IP asli terbaca di Vercel; pastikan topologi
proxy tidak berubah tanpa menyesuaikan nilai ini.

## 5. Header & Transport

- `helmet()` aktif dengan `contentSecurityPolicy: false` dan
  `crossOriginResourcePolicy: 'same-site'` (`server/app.ts`).
- `vercel.json` menambahkan `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy`, `Permissions-Policy`, dan HSTS 2 tahun.
- Tidak ada middleware CORS: API hanya untuk origin yang sama.
- Celah: **CSP belum disetel** (inline script Vite) — P2, perlu nonce/hash.

## 6. Validasi & Penanganan Data

- Body JSON dibatasi 5 MB; `rawBody` disimpan untuk verifikasi tanda tangan webhook.
- Validasi manual per route (`server/lib/validate.ts`, helper `responses.ts`).
- `orders.snapshot` menyimpan rincian harga; `internal_note` (DB) tidak pernah masuk
  tipe `Order`, sehingga tidak ikut terkirim ke klien manapun.
- `admin_note` **sengaja** terlihat pelanggan sebagai catatan studio.
- Log memakai `logger` terstruktur + request id; objek `Error` diserialisasi tanpa
  menyertakan body request.

## 7. Pembayaran

- Webhook Midtrans memverifikasi `verifyMidtransSignature` sebelum memproses.
- `payments` punya indeks unik `payments_one_pending_midtrans` untuk mencegah dua
  pembayaran pending pada pesanan yang sama.
- Status akhir ditentukan server (`settleMidtransOrder`), bukan dari klien.
- Dedupe replay event webhook Midtrans: tabel `webhook_events` (migrasi 0013) mencatat event berdasarkan tiga field bertanda tangan (`order_id`, `status_code`, `gross_amount`); replay berurutan yang sah dibalas 200 tanpa memanggil gateway lagi, dan event tidak dicatat saat hasil belum definitif (503, fraud challenge, mismatch invoice). Jalur Postgres baru diverifikasi bentuknya lewat PGlite, belum diuji di produksi; dua notifikasi identik yang tiba bersamaan masih bisa lolos bersamaan sebelum salah satunya tercatat (settlement tetap idempoten).

## 8. Rahasia & Konfigurasi

- Semua rahasia dibaca dari environment di `server/env.ts`; `.env.example` hanya
  memuat nama variabel.
- `.data/` (store JSON dev, kunci VAPID dev) tidak boleh di-commit; pastikan tetap
  di `.gitignore`.
- Jangan pernah mencatat token, kata sandi, atau isi pesan pelanggan ke log/audit.

## 9. Audit

`audit_log` mencatat aktor, aksi, target, detail, dan waktu. Aksi admin yang sudah
tercatat antara lain perubahan status pesanan, verifikasi pembayaran, CRUD layanan/promo,
penghapusan pesanan, perubahan pengaturan, dan login gagal. Endpoint audit admin
membaca riwayat ini untuk konsol admin.

## 10. Urutan Penutupan (rujukan tiket)

1. **P0-03** — audit login gagal dan penolakan login produksi tanpa `ADMIN_SECRET`
   (**selesai**); dokumentasikan rotasi kunci (**belum**).
2. **P0-02** — kepemilikan pesanan + anti-enumerasi + limiter (selesai di route inti).
3. **P0-01** — harga server: `POST /api/quote`, audit konfigurasi, simulator admin (selesai).
4. **P1** — OTP pelanggan, pencabutan token (`token_version`), peran admin, dedupe webhook,
   tautan lacak bertoken, CSP.
5. **P2** — 2FA admin, rotasi rahasia terjadwal, uji penetrasi.

## 11. Checklist untuk Setiap Fitur Baru

```
[ ] Endpoint baru: validasi input, batas panjang, dan limiter yang sesuai
[ ] Otorisasi eksplisit (admin/pelanggan) — jangan mengandalkan UI
[ ] Tidak mengirim kolom internal ke klien
[ ] Data pribadi: Cache-Control: no-store
[ ] Aksi sensitif: tulis audit tanpa rahasia
[ ] Rahasia baru: env + .env.example (nama saja)
[ ] Pesan error tidak membocorkan keberadaan data
```
