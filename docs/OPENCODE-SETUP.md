# OpenCode Setup — in.torma

## Status saat ini
- Aplikasi sudah memiliki `/admin/dev` dan `/api/admin/opencode`.
- Gateway memerlukan daemon OpenCode yang reachable dari server Vercel.
- Tanpa `OPENCODE_BASE_URL` + secret, endpoint mengembalikan `503 NOT_CONFIGURED` (perilaku yang benar).

## Langkah konfigurasi
1. Jalankan OpenCode server persisten (Docker/systemd) dengan storage durable.
2. Isi env Vercel (server-only):
   - `OPENCODE_BASE_URL`
   - salah satu: `OPENCODE_GATEWAY_PASSWORD`, `OPENCODE_PAIRING_TOKEN`, `OPENCODE_SERVER_PASSWORD`
   - opsional: `OPENCODE_TIMEOUT_MS`, `OPENCODE_WORKSPACE`
3. Verifikasi: buka `/admin/dev` → status harus `CONNECTED`, lalu kirim prompt uji.

## Keamanan
- Jangan gunakan `NEXT_PUBLIC_` untuk secret OpenCode.
- Jangan ekspos daemon tanpa autentikasi/reverse proxy.