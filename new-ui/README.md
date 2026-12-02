# new-ui — Snapshot build UI baru in.torma

Folder ini berisi **snapshot build statis** dari UI baru in.torma yang dideploy di:

- Sumber: <https://in-torma.ai.studio/>
- Diambil: 2 Desember 2026

Tujuan: menyelamatkan UI baru yang belum di-commit & push ke repository, agar tidak hilang dan bisa dijadikan acuan desain.

## Stack

- **Vite + React** (single-page app, client-side routing)
- Font: DM Sans, Plus Jakarta Sans, JetBrains Mono
- Tema: zinc (+ light/dark toggle via `localStorage` `intorma-theme`, `intorma-comfort`)
- Backend: memanggil API di `https://in-torma.vercel.app` (aplikasi Next.js di repo ini)

## Isi

```
new-ui/
  index.html
  assets/index-_w-bH7v5.js    # bundle aplikasi (minified)
  assets/index-BeDs5IWL.css   # stylesheet
  manifest.webmanifest
  sw.js
  registerSW.js
  icon.svg
  apple-touch-icon.png
```

## Preview lokal

Folder ini adalah web root statis. Jalankan:

```bash
npx serve new-ui
```

Lalu buka URL yang ditampilkan (biasanya `http://localhost:3000`).

## Catatan penting

- Ini **build produksi**, bukan source. Server tidak menyediakan source map, sehingga rekonstruksi source penuh dari bundle **tidak bisa dijamin 100%**.
- Rute yang tersedia: `/`, `/katalog`, `/kalkulator`, `/order`, `/lacak`, `/lacak/:kode`, `/nota/:kode`, `/masuk`, `/portal`, `/download`, `/faq`, `/admin/login`, `/admin`, `/admin/analitik`, `/admin/layanan`, `/admin/pelanggan`, `/admin/pembayaran`, `/admin/promo`, `/admin/ulasan`, `/admin/pengaturan`.
- Untuk menjadikan UI ini resmi, ada dua opsi:
  1. Port desain/tata letak ke aplikasi Next.js di repo ini (butuh pekerjaan bertahap), atau
  2. Jadikan Vite SPA ini aplikasi utama (perlu menyatukan backend/API dan deployment).

Snapshot ini aman untuk referensi & preview. Perubahan fungsional tetap harus dilakukan di source yang benar.
