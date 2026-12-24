# Runbook Cutover Produksi — Vite ke Next.js App Router (`in.torma`)

Status kesiapan repositori (terverifikasi pada branch `feat/nextjs-migration` / `main`):
- **35 halaman** + **47 API Route Handlers** + `robots.txt` + `sitemap.xml`
- **`npm run next:build`** bersih tanpa error/warning
- **`npm test`** **`1082/1082` lulus**

## 1. Persiapan Database (Neon Postgres)
1. Buat **snapshot backup manual** di Neon Console.
2. Jalankan migrasi SQL aditif secara berurutan:
   - `db/migrations/0014-field-team-rbac.sql`
   - `db/migrations/0015-proof-approval-gate.sql`
   - `db/migrations/0016-dp-payment.sql`
   - `db/migrations/0017-notification-queue.sql`

## 2. Environment Variables (Vercel Project Settings)
Pastikan variabel berikut terpasang (tanpa prefix `NEXT_PUBLIC_` untuk secret):
- `DATABASE_URL`
- `SESSION_SECRET` (acak & kuat)
- `CRON_SECRET` (untuk `/api/cron/notifications`)
- `ADMIN_PASSWORD` (segera rotate/hapus setelah akun DB aktif)
- `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, `MIDTRANS_IS_PRODUCTION`
- `FONNTE_TOKEN` (atau kredensial gateway WhatsApp aktif)
- `GOOGLE_*` (jika resumable upload Google Drive aktif)
- `NEXT_PUBLIC_SITE_URL` (`https://in-torma.vercel.app`)

## 3. Uji di Preview Deployment
1. Buat branch cutover dari `main`:
   ```bash
   git checkout -b feat/nextjs-cutover
   cp vercel.nextjs.json vercel.json
   git commit -am "chore(vercel): cutover ke Next.js App Router"
   git push -u origin feat/nextjs-cutover
   ```
2. Verifikasi endpoint & halaman utama pada URL Preview Vercel:
   - `/`, `/katalog`, `/kalkulator`, `/order`, `/lacak`, `/portal`, `/pesan`, `/ulasan`, `/faq`, `/download`
   - `/sitemap.xml` (`application/xml`) & `/robots.txt` (`text/plain`)
   - `/api/health` (`ok: true`, `db: "postgres"`)
   - `/admin/login` → `/admin`, `/admin/owner`, `/admin/pesan`, `/admin/studio`, `/admin/pembayaran`, `/admin/sistem`

## 4. Merge & Rollback Plan
- **Go-Live:** merge `feat/nextjs-cutover` ke `main`.
- **Rollback cepat (≤ 1 menit):** revert commit swap `vercel.json` di `main` atau klik **Promote Previous Deployment** di dashboard Vercel.
