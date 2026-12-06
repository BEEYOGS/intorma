# in.torma console

Konsol operasi untuk home server in.torma. Backend Node ESM tanpa dependensi, frontend HTML/CSS/JS tanpa framework dan tanpa build step. Semua data live dikirim lewat SSE; tidak ada polling per halaman.

## Kenapa ringan

- Satu snapshot host dibagikan ke semua klien setiap 8 detik; probe yang mahal punya cache sendiri.
- `docker stats` dan probe keamanan hanya dijalankan saat diminta.
- Riwayat disimpan sebagai NDJSON dengan satu sampel per ±30 detik (maksimal 7.200 baris), bukan deret per detik.
- Tidak ada `node_modules`, tidak ada bundler, tidak ada browser framework. Static file di-gzip sekali saat start.
- Font Geist disajikan lokal; tidak ada request ke CDN.

## Struktur

```
server.mjs          HTTP, auth, SSE, static, upload stream
lib/util.mjs        proses, parse /proc, JSON, hash, waktu
lib/probes.mjs      snapshot host, systemd, Docker, deployer, WA, backup, keamanan
lib/store.mjs       riwayat, insiden, audit, sesi
lib/files.mjs       file manager dengan root terbatas dan trash
public/             UI vanilla + Geist + manifest PWA
test/               unit test Node bawaan
deploy/             contoh unit systemd dan env
```

## Jalankan lokal

Butuh Node.js 20 atau lebih baru.

```bash
cd console
CONSOLE_PASSWORD='sandi-lokal-yang-panjang' PORT=4173 node server.mjs
```

Buka `http://127.0.0.1:4173`. Di Windows/Linux tanpa systemd, halaman tetap terbuka tetapi beberapa probe akan berstatus pemantauan. Data lokal tersimpan di `console/data` (bisa diubah lewat `DATA_DIR`).

## Environment

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `CONSOLE_PASSWORD` | kosong | Wajib. Sandi konsol; disimpan di `/etc/intorma-console.env` dengan mode 600. |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | Alamat listen. |
| `DATA_DIR` | `./data` | Riwayat, insiden, audit, sesi, trash. Gunakan `/var/lib/intorma-console` di produksi. |
| `LEGACY_DATA_DIR` | `/opt/dashboard` | Folder data konsol lama untuk impor otomatis saat pertama start. |
| `FILE_ROOT` | `/opt` | Root file manager. Path di luar root ditolak. |
| `BACKUP_DIR` | `/opt/stack/backups` | Folder cadangan PostgreSQL. |
| `APP_HEALTH_URL` | `http://127.0.0.1:3002/api/health` | Healthcheck aplikasi. |
| `PUBLIC_HEALTH_URL` | `https://app.intorma.dpdns.org/api/health` | Healthcheck publik dan commit yang aktif. |
| `DEPLOYER_URL` / `DEPLOYER_TOKEN` | `http://127.0.0.1:4000` / kosong | Deployer lokal. |
| `WA_URL` / `WA_API_KEY` | `http://127.0.0.1:4010` / kosong | Gateway WhatsApp. |
| `WA_SESSION` | `intorma` | Nama sesi Baileys. |
| `CONSOLE_ORIGIN` | `https://console.intorma.dpdns.org` | Origin tambahan yang diizinkan untuk POST (selain Host saat ini). |
| `CONSOLE_CANONICAL_ORIGIN` | kosong | Alamat kanonis, mis. `https://console.intorma.dev`. Host lain (kecuali health check) dialihkan 301/308 ke sini. |
| `CONSOLE_ALLOWED_ORIGINS` | kosong | Daftar origin dipisah koma yang juga diizinkan untuk POST, mis. `https://console.intorma.dev,https://console.intorma.dpdns.org`. |
| `FILE_MANAGER_MAX_UPLOAD_MB` | `25` | Batas upload. |
| `FILE_MANAGER_TRASH_RETENTION_DAYS` | `14` | Retensi trash. |
| `REFRESH_MS` | `8000` | Interval snapshot bersama (dibatasi 4000–60000 ms). |

## Produksi di home server

Unit yang ada bernama `dashboard.service` dan berjalan sebagai user `server`. Repoint unit tersebut ke konsol baru agar sudoers dan port 3000 tetap sama:

```bash
sudo install -d -o server -g server -m 700 /var/lib/intorma-console
sudo rsync -a --delete console/ /opt/console/
sudo chown -R server:server /opt/console
sudo cp /etc/systemd/system/dashboard.service /root/dashboard.service.bak
sudo sed -i 's#WorkingDirectory=/opt/dashboard#WorkingDirectory=/opt/console#; s#ExecStart=/usr/bin/node server.cjs#ExecStart=/usr/bin/node /opt/console/server.mjs#' /etc/systemd/system/dashboard.service
sudo systemctl daemon-reload
sudo systemctl restart dashboard
```

Pastikan `/etc/intorma-console.env` berisi `CONSOLE_PASSWORD`, `DATA_DIR=/var/lib/intorma-console`, `LEGACY_DATA_DIR=/opt/dashboard`, `FILE_ROOT=/opt`, `DEPLOYER_TOKEN`, dan `WA_API_KEY`. Contoh ada di `deploy/env.example`.

Rollback:

```bash
sudo cp /root/dashboard.service.bak /etc/systemd/system/dashboard.service
sudo systemctl daemon-reload
sudo systemctl restart dashboard
```

`/opt/dashboard` tidak diubah, sehingga rollback tetap memakai data dan kode lama.

const fs = require('node:fs');
const p = 'console/README.md';
let s = fs.readFileSync(p, 'utf8');
const marker = '## Verifikasi';
if (s.includes('## Alias domain dan pembaruan aset')) { console.log('already'); process.exit(0); }
if (!s.includes(marker)) { console.error('marker missing'); process.exit(1); }
const block = fs.readFileSync(process.argv[1], 'utf8');
s = s.replace(marker, block + marker);
fs.writeFileSync(p, s);
console.log('ok', s.length);## Verifikasi

```bash
curl -fsS http://127.0.0.1:3000/healthz
curl -fsS -o /dev/null -w '%{http_code}\n' https://console.intorma.dpdns.org/
npm test
npm run check
```

Login lewat HTTPS, buka semua halaman, lalu cek beban:

```bash
ps -o pid,pcpu,pmem,rss,cmd -C node
systemctl status dashboard --no-pager
```

## Keamanan

- Sandi disimpan hanya di environment file mode 600; cookie sesi `HttpOnly`, `SameSite=Lax`, `Secure` di HTTPS, dan token disimpan sebagai hash SHA-256.
- Login dibatasi 8 percobaan per 5 menit per IP (header Cloudflare dipakai bila ada).
- POST memeriksa Origin/Host; file manager mengurung path di `FILE_ROOT` dan memindahkan hapus ke trash.
- Aksi systemd hanya untuk unit di whitelist sudoers. Docker hanya `ps`, `logs`, dan `stats`.
- CSP membatasi script ke origin sendiri; tidak ada script pihak ketiga.

## API singkat

`/api/auth/*`, `/api/overview`, `/api/stream` (SSE), `/api/meta`, `/api/services`, `/api/services/:unit/action|logs`, `/api/containers`, `/api/containers/stats`, `/api/containers/:id/logs`, `/api/deploy`, `/api/deploy/:id/deploy|logs`, `/api/wa/*`, `/api/backups`, `/api/backups/run|download`, `/api/security`, `/api/history`, `/api/incidents`, `/api/audit`, `/api/files/*`.
