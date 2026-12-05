# Self-host: Postgres rumah & WhatsApp tanpa Fonnte

Panduan singkat untuk menjalankan in.torma dengan database di server rumah dan gateway WhatsApp sendiri.

## 1. Database Postgres di server rumah

Aplikasi memakai driver `pg` biasa, jadi Neon, Supabase, Postgres Docker, atau Postgres di komputer rumah sama-sama didukung.

### Siapkan database

```sql
CREATE USER intorma WITH PASSWORD 'ganti-password-kuat';
CREATE DATABASE intorma OWNER intorma;
```

Pastikan Postgres mendengarkan alamat yang bisa dijangkau aplikasi:

```conf
listen_addresses = '*'
```

Tambahkan akses dari IP aplikasi di `pg_hba.conf`, lalu restart Postgres. Jangan buka port 5432 langsung ke internet tanpa firewall.

### Hubungkan aplikasi

```env
DATABASE_URL="postgres://intorma:ganti-password-kuat@192.168.1.10:5432/intorma?sslmode=disable"
```

- Untuk server yang mendukung TLS, gunakan `sslmode=require` atau connection string dari penyedia.
- Kosongkan `DATABASE_URL` untuk memakai fallback JSON `.data/intorma-store.json` (hanya untuk eksperimen lokal).
- Schema dibuat otomatis saat aplikasi pertama kali terhubung.

### Kalau aplikasi tetap di Vercel

Vercel **tidak bisa** menjangkau `192.168.x.x` atau `localhost` rumah. Pilih salah satu:

1. Deploy aplikasi di server rumah yang sama dengan Postgres (paling sederhana).
2. Ekspos Postgres lewat Cloudflare Tunnel TCP atau Tailscale, lalu pakai hostname tunnel di `DATABASE_URL`.
3. Gunakan Postgres cloud untuk produksi dan server rumah hanya untuk cadangan.

Jangan pernah menaruh kredensial database di frontend; variabel ini hanya dibaca server.

### Jalankan produksi di rumah

```bash
npm ci
npm run build
NODE_ENV=production node dist-server/server.js
```

`dist-server/server.js` adalah bundle Vite mandiri untuk self-host dan melayani API + aset `dist/` di satu port. `npm start` hanya untuk pengembangan (`tsx server.ts`). Aplikasi berjalan di port `PORT` (sesuaikan env produksi). Gunakan process manager seperti systemd, pm2, atau Docker agar otomatis restart; contoh unit systemd memakai `ExecStart=/usr/bin/node dist-server/server.js`.

### Jika Postgres berjalan di Docker

Kalau aplikasi jalan di host tetapi `DATABASE_URL` memakai nama service Compose (misalnya `stack-postgres-1`), Node di host tidak bisa me-resolve nama itu. Gejalanya `getaddrinfo ENOTFOUND stack-postgres-1` dan `/api/health` membalas 503. Pakai port yang dipublikasikan ke host:

```env
DATABASE_URL="postgres://intorma:password@127.0.0.1:5432/intorma?sslmode=disable"
```

Kalau aplikasi ikut berjalan di dalam jaringan Docker yang sama, nama service tetap boleh dipakai. Setelah build, pastikan tunnel/nginx mengarah ke port aplikasi yang baru (misalnya `3002`), bukan container lama di `8090`; cek `curl http://127.0.0.1:3002/api/health` dari server sebelum mengubah routing publik.

### Hak akses migrasi

Role aplikasi harus bisa membuat tabel di schema `public` **dan** memiliki tabel/sequence lama, karena migrasi memakai `ALTER TABLE` dan `ALTER SEQUENCE`. Kalau role hanya punya akses baca/tulis, tabel baru gagal dibuat atau migrasi berhenti di tengah dan endpoint baru membalas 500.

```sql
GRANT CREATE ON SCHEMA public TO intorma;
-- Untuk database lama yang tabelnya dimiliki role lain:
ALTER TABLE orders OWNER TO intorma;
ALTER TABLE service_options OWNER TO intorma;
-- Ulangi untuk tabel/sequence lain, atau buat database dengan OWNER intorma sejak awal.
```

## 2. WhatsApp tanpa Fonnte

Ada dua jalur yang sudah didukung kode:

| Provider | Cocok untuk | Variabel wajib |
| --- | --- | --- |
| `openwa` | Nomor WhatsApp biasa, server sendiri, scan QR | `OPENWA_BASE_URL`, `OPENWA_API_KEY`, `OPENWA_SESSION` |
| `cloud` | WhatsApp Business API resmi Meta | `META_WA_TOKEN`, `META_WA_PHONE_ID` |
| `fonnte` | Opsional, tidak wajib lagi | `FONNTE_TOKEN` |

### OpenWA self-hosted

1. Jalankan instance OpenWA di server rumah/VPS dan sambungkan nomor studio lewat QR di dashboard-nya.
2. Catat base URL, API key, dan nama session.
3. Isi environment:

```env
WA_PROVIDER="openwa"
OPENWA_BASE_URL="http://192.168.1.10:8000"
OPENWA_API_KEY="api-key-dari-openwa"
OPENWA_SESSION="intorma"
# Opsional untuk verifikasi webhook masuk
OPENWA_WEBHOOK_SECRET=""
```

4. `FONNTE_TOKEN` boleh tetap terpasang; selama OpenWA punya base URL + API key, OpenWA yang dipakai. Tambahkan `WA_PROVIDER=fonnte` hanya bila ingin memaksa Fonnte.
5. Buka **Admin → Pengaturan**. Kartu WhatsApp harus menampilkan provider `OPENWA`, status session, dan latensi. Jika gagal, pesan error dari OpenWA tampil di kartu tersebut.

Endpoint yang dipakai:

- Kirim teks: `POST /api/sessions/:session/messages/send-text`
- Cek session: `GET /api/sessions?name=:session`
- Header autentikasi: `x-api-key`

Kalau versi OpenWA Anda memakai nama endpoint berbeda, sesuaikan `server/gateways/whatsapp.ts`. Semua pemanggilan WhatsApp terpusat di file itu.

### Meta Cloud API

```env
WA_PROVIDER="cloud"
META_WA_TOKEN="..."
META_WA_PHONE_ID="..."
META_WA_VERIFY_TOKEN="..."
META_WA_APP_SECRET="..."
```

Meta mewajibkan template untuk pesan di luar jendela 24 jam. Variabel `META_TPL_*` sudah disediakan di `.env.example`.

## 3. Kalau gateway belum siap

Semua pesan tetap dicatat di `wa_outbox`. Admin bisa membuka tautan `wa.me` dari detail pesanan/pelanggan untuk mengirim manual. Jadi operasional tidak macet hanya karena token gateway belum diisi.

## 4. Checklist pindah dari Fonnte

- [ ] Set `WA_PROVIDER=openwa`.
- [ ] Isi `OPENWA_BASE_URL`, `OPENWA_API_KEY`, `OPENWA_SESSION`.
- [ ] Hapus `FONNTE_TOKEN` dari environment produksi.
- [ ] Pastikan server OpenWA bisa diakses dari proses aplikasi (bukan dari browser pelanggan).
- [ ] Buka Admin → Pengaturan dan cek status hijau.
- [ ] Kirim satu pesan uji ke nomor sendiri.
- [ ] Pastikan `wa_outbox` bertambah dan tidak ada error berulang.
