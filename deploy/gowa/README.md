# Deploy GoWA untuk in.torma (`089617607952`)

Folder ini siap langsung di-deploy ke **Railway** (dari repo GitHub `BEEYOGS/intorma`) atau **VPS Docker**.

## Deploy di Railway (2 menit)
1. Login ke [Railway](https://railway.app) → **New Project** → **Deploy from GitHub Repo** → pilih `BEEYOGS/intorma`.
2. Di **Settings**:
   - Set **Root Directory** ke `deploy/gowa` (atau arahkan `Dockerfile` ke `deploy/gowa/Dockerfile`).
   - Tambahkan **Volume** ke `/app/storages` (wajib agar sesi WA tidak hilang saat restart).
   - Di **Networking**, klik **Generate Domain**.
3. Di **Variables**, isi dari `.env.example`:
   - `APP_PORT=3000`
   - `APP_BASIC_AUTH=admin:<password-kuat>`
   - `WHATSAPP_WEBHOOK=https://in-torma.vercel.app/api/wa/webhook`
   - `WHATSAPP_WEBHOOK_SECRET=<sama-dengan-vercel>`
4. Salin domain HTTPS Railway ke **Vercel (`in-torma`)**:
   - `WA_PROVIDER=gowa`
   - `GOWA_BASE_URL=https://<domain-railway>`
   - `GOWA_USERNAME=admin`
   - `GOWA_PASSWORD=<password-kuat>`
   - `GOWA_DEVICE_ID=6289617607952`
5. Redeploy Vercel → buka `https://in-torma.vercel.app/admin/sistem` → klik **Ambil QR Login** → scan dari WhatsApp HP `089617607952`.

## Deploy di VPS Docker
```bash
cd deploy/gowa
cp .env.example .env
# edit .env terlebih dahulu
docker compose up -d
```
