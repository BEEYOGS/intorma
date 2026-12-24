# Setup WhatsApp GoWA untuk in.torma (Nomor `089617607952`)

Karena Vercel Serverless tidak bisa menjalankan koneksi socket WhatsApp Web Multi-Device yang aktif 24/7, server **GoWA (`go-whatsapp-web-multidevice`)** dijalankan di host terpisah (VPS, Railway, Fly.io, atau Docker lokal dengan tunnel HTTPS), lalu dihubungkan ke Vercel lewat environment variable.

## 1. Jalankan Container GoWA

```yaml
services:
  gowa:
    image: aldinokemal2104/go-whatsapp-web-multidevice:latest
    container_name: intorma-gowa
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      - APP_BASIC_AUTH=admin:<GANTI_PASSWORD_KUAT>
      - APP_PORT=3000
      - WHATSAPP_WEBHOOK=https://in-torma.vercel.app/api/wa/webhook
      - WHATSAPP_WEBHOOK_SECRET=<SAMA_DENGAN_WA_WEBHOOK_SECRET>
    volumes:
      - gowa_data:/app/storages

volumes:
  gowa_data:
```

## 2. Set Environment Variable di Vercel

```env
WA_PROVIDER=gowa
GOWA_BASE_URL=https://gowa-anda.contoh.id
GOWA_USERNAME=admin
GOWA_PASSWORD=<PASSWORD_BASIC_AUTH_GOWA>
GOWA_DEVICE_ID=6289617607952
ADMIN_WHATSAPP_NUMBER=6289617607952
NEXT_PUBLIC_WA_NUMBER=6289617607952
```

## 3. Login QR dari Dashboard Admin

1. Buka `/admin/sistem`.
2. Pada panel **WhatsApp GoWA (089617607952)**, klik **Ambil QR Login**.
3. Scan QR melalui **WhatsApp di HP -> Perangkat Tertaut -> Tautkan Perangkat**.
4. Setelah terhubung, status berubah menjadi `READY`.
