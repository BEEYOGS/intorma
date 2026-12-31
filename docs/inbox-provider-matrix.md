# Matriks Provider Inbox & Rekomendasi API

Mengacu pada spesifikasi Inbox Studio dan `rekomendasi-api-in-torma.md`.

## Matriks Kapabilitas Pesan

| Fitur | Lapisan | GoWA v10 | Meta Cloud API | Fonnte / OpenWA |
| --- | --- | --- | --- | --- |
| Pencarian, filter, semat, arsip, label | `app_native` | Aktif | Aktif | Aktif |
| Draf per utas, pintasan keyboard, ekspor `.txt` | `app_native` | Aktif | Aktif | Aktif |
| Pratinjau tautan aman (klien, nol SSRF) | `app_native` | Aktif | Aktif | Aktif |
| Pesan teks & balasan kutipan | `hybrid` | Butuh sesi WA | Butuh kredensial | Butuh sesi WA |
| Guard status centang monotonik (Blood WASM) | `hybrid` | Aktif | Aktif | Aktif |
| Gambar, dokumen, video & pesan suara | `provider_native` | Butuh sesi WA | Butuh kredensial | Terbatas |
| Reaksi, edit, tarik, bintang & pin pesan | `hybrid` | Butuh sesi WA | Metadata lokal | Metadata lokal |
| Polling, lokasi, kontak & stiker suara | `provider_native` | Butuh sesi WA | Terbatas | Terbatas |
| Status / Snap WhatsApp (`status@broadcast`) | `provider_native` | Butuh sesi WA | Tidak didukung | Tidak didukung |
| Indikator mengetik & kehadiran | `provider_native` | Butuh sesi WA | Terbatas | Terbatas |
| Panggilan suara/video & kunci E2EE pribadi | `platform_limited` | Tidak tersedia | Tidak tersedia | Tidak tersedia |
| Impor riwayat tak terbatas lintas perangkat | `platform_limited` | Tidak tersedia | Tidak tersedia | Tidak tersedia |

## Matriks API & Env (`Integration Center` `/admin/integrations`)

| Provider | Kategori | Prioritas | Env Wajib (nama saja) | Status Awal Bila Env Kosong |
| --- | --- | --- | --- | --- |
| PostgreSQL / Neon | `core` | Aktif | `DATABASE_URL` | Mode lokal JSON (`degraded`) |
| Midtrans Snap & Core API | `payment` | Aktif | `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY` | `unconfigured` |
| WhatsApp Gateway aktif | `messaging` | Aktif | Sesuai `WA_PROVIDER` | `unconfigured` |
| Google Drive Storage | `storage` | Aktif | `GOOGLE_DRIVE_FOLDER_ID` (+ OAuth/SA) | `unconfigured` |
| Web Push (VAPID) | `messaging` | Aktif | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | `unconfigured` |
| Biteship Ongkir & Tracking | `shipping` | `P0` | `BITESHIP_API_KEY` | `unconfigured` |
| WhatsApp Business Cloud API | `messaging` | `P0` | `META_WA_TOKEN`, `META_WA_PHONE_ID`, `META_WA_APP_SECRET` | `unconfigured` |
| Cloudflare R2 | `storage` | `P1` | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | `unconfigured` |
| Resend Email | `email` | `P1` | `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | `unconfigured` |
| Google Cloud Vision OCR | `ocr` | `P2` | `GOOGLE_VISION_API_KEY` | `unconfigured` |
| Sentry Monitoring | `observability` | `P2` | `SENTRY_DSN` | `unconfigured` |
