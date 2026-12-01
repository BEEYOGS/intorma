# OpenCode Workspace untuk in.torma

`/admin/dev` adalah konsol owner yang sudah terintegrasi dengan gateway OpenCode. Workspace sesi tambahan tersedia di `/admin/dev-agent`; semua komunikasi OpenCode melewati route server Next.js, dan browser tidak menerima Basic Auth atau token layanan. Percakapan, diff, file, dan log tetap berada di server OpenCode. Neon hanya menyimpan metadata ringkas di `dev_opencode_sessions`.

## Server OpenCode

Gunakan clone repository khusus dan akun OS non-root. File `opencode.json` di root repository otomatis memuat agent `in-torma-maintainer` beserta system instruction dan aturan izinnya. Jangan expose port OpenCode langsung ke internet. Jika Next.js berjalan di host yang sama, ikat OpenCode ke loopback:

```sh
sudo mkdir -p /srv/opencode
git clone https://github.com/BEEYOGS/intorma.git /srv/opencode/intorma
cd /srv/opencode/intorma
OPENCODE_PASSWORD='<secret-panjang>' opencode serve --hostname 127.0.0.1 --port 4096
```

Simpan `OPENCODE_PASSWORD` di secret manager service OpenCode. Jika Next.js berjalan di Vercel, `127.0.0.1` tidak menunjuk ke host OpenCode: gunakan endpoint HTTPS yang dapat dijangkau server Vercel dan batasi aksesnya dengan TLS, autentikasi, serta aturan jaringan yang tersedia. Jangan publikasikan port OpenCode mentah.

Git credential harus diberikan melalui credential manager/secret store server. Jangan taruh token di remote URL, `opencode.json`, repository, atau browser. `OPENCODE_WORKSPACE` dapat menunjuk ke clone kerja; bila kosong, OpenCode memakai workspace default server.

## Variabel server

Pertahankan environment aplikasi yang sudah ada. Tambahkan nilai berikut hanya pada environment server (Vercel/server host), tanpa awalan `NEXT_PUBLIC_`:

| Variable | Untuk |
| --- | --- |
| `OPENCODE_BASE_URL` | URL yang dapat dijangkau server Next.js; loopback hanya jika OpenCode dan Next.js satu host, selain itu gunakan endpoint HTTPS terlindungi |
| `OPENCODE_GATEWAY_PASSWORD` | Secret Basic Auth yang sama dengan `OPENCODE_PASSWORD` pada server OpenCode |
| `OPENCODE_PAIRING_TOKEN` | Fallback untuk pairing token OpenCode |
| `OPENCODE_SERVER_PASSWORD` | Fallback kompatibilitas gateway |
| `OPENCODE_TIMEOUT_MS` | Timeout request OpenCode (default 10.000 ms) |
| `OPENCODE_WORKSPACE` | Path clone server-side, opsional |
| `VERCEL_TOKEN` | Health check deployment terbaru |
| `VERCEL_PROJECT_ID` | ID project Vercel |
| `VERCEL_TEAM_ID` | ID team Vercel, opsional |

`FONNTE_TOKEN`, `GOOGLE_DRIVE_FOLDER_ID`, dan kredensial Google yang dipakai aplikasi tetap server-only. Health check Drive menggunakan auth OAuth/Shared Drive aplikasi; jangan menambah service account baru untuk Gmail/My Drive. GitHub health check memakai repository publik `BEEYOGS/intorma`; jangan masukkan token GitHub ke browser.

## Izin dan proteksi

Halaman serta endpoint workspace mensyaratkan izin `dev.console` (owner). `opencode.json` menonaktifkan automations dan session sharing, meminta izin untuk akses di luar workspace, serta meminta izin shell kecuali pemeriksaan Git dan typecheck/build/test yang umum. Push, migrasi, dan SQL destruktif juga meminta keputusan OpenCode. File secret dan kunci privat tidak dapat dibaca atau diedit lewat tool file. UI hanya menyediakan persetujuan sekali pakai atau tolak—tidak ada persetujuan permanen—dan meminta konfirmasi tambahan untuk tindakan yang menyentuh produksi.

Instruksi sistem masuk ke konfigurasi agent, bukan sebagai pesan chat atau data Neon. Session ID harus cocok dengan metadata sebelum proxy meneruskannya. Jangan menyimpan transcript, diff mentah, snapshot, atau log terminal ke database.

## Migrasi metadata

Gunakan migration runner berversi yang sudah ada:

```sh
npm run db:migrate:plan
npm run db:migrate:dry-run
npm run db:backup
# Periksa status dan SQL pending, pastikan tidak ada migrasi lama yang ikut tanpa sengaja.
npm run db:migrate:apply -- --to 2026-12-01-dev-opencode-sessions --confirm-backup
npm run db:migrate:verify
```

Migrasi menambahkan satu tabel metadata dan index `updated_at`. `--confirm-backup` wajib; lakukan backup dan Neon branch snapshot terlebih dahulu. Rollback hanya diizinkan oleh runner untuk migrasi sukses terakhir dan akan menghapus tabel metadata itu.

## Endpoint workspace

- `GET/POST /api/dev-agent/sessions`
- `GET/PATCH /api/dev-agent/sessions/[sessionId]`
- `POST /api/dev-agent/sessions/[sessionId]/prompt` (SSE progres)
- `GET /api/dev-agent/sessions/[sessionId]/permissions`
- `POST /api/dev-agent/sessions/[sessionId]/permissions/[requestId]` (izinkan sekali/tolak)
- `POST /api/dev-agent/actions/quick-check`
