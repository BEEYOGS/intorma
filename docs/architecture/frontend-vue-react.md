# Batas Frontend Vue 3 dan React 19

> Status: berlaku per 7 Desember 2026.
> Dokumen ini menjelaskan siapa yang memiliki setiap rute, bagaimana satu dokumen
> memilih shell, dan aturan yang harus dijaga saat menambah halaman.

## 1. Satu entry, satu shell

`index.html` hanya memuat `src/entry.ts`. Entry membaca `window.location.pathname`,
menormalkan garis miring di akhir, lalu memilih salah satu:

```
RUTE_VUE.has(path) ? import('./home/boot') : import('./main.tsx')
```

- `src/home/boot.ts` membuat aplikasi Vue 3, memasang router Vue, dan me-mount ke `#root`.
- `src/main.tsx` me-mount aplikasi React ke `#root` dan memasang interceptor klik
  capture-phase untuk tautan menuju rute Vue.
- Hanya satu framework yang boleh aktif per dokumen. Tidak ada micro-frontend,
  tidak ada dua root, dan tidak ada komponen Vue yang dibungkus menjadi komponen React
  (atau sebaliknya).

## 2. Kepemilikan rute

| Rute | Shell | Catatan |
| --- | --- | --- |
| `/` | Vue | Beranda resmi, animasi masuk, layanan, portofolio, dan CTA. |
| `/katalog` | Vue | Filter, pencarian, favorit, dan detail layanan. |
| `/ulasan` | Vue | Rata-rata rating, sebaran bintang, daftar ulasan terverifikasi. |
| `/faq` | Vue | Pencarian, akordeon, dan kanal bantuan WhatsApp. |
| `/kalkulator` | React | Mesin harga, ukuran, opsi, dan mockup. |
| `/order` | React | Form pesanan, unggah file, dan ringkasan. |
| `/lacak`, `/lacak/:kode` | React | Pelacakan publik dan status produksi. |
| `/favorit` | React | Daftar layanan yang disimpan pelanggan. |
| `/masuk`, `/portal` | React | Autentikasi pelanggan dan portal pesanan. |
| `/download`, `/aplikasi`, `/app` | React | Unduhan aplikasi/PWA. |
| `/nota/:kode` | React | Nota yang dapat dicetak. |
| `/admin/login` | React | Login dan bootstrap admin. |
| `/admin`, `/admin/pesanan` | React | Pesanan, produksi, dan aksi massal. |
| `/admin/pemilik` | React | Ringkasan pemilik. |
| `/admin/studio` | React | Desain, SPK, dan verifikasi. |
| `/admin/lapangan` | React | Tim lapangan dan pengiriman. |
| `/admin/tools` | React | Studio desain tambahan. |
| `/admin/fisika` | React | Lab fisika cetak. |
| `/admin/sistem` | React | Sistem, audit, dan status integrasi. |
| `/admin/kalender` | React | Kalender kampanye. |
| `/admin/analitik` | React | Laporan dan analitik. |
| `/admin/layanan`, `/admin/pelanggan`, `/admin/pembayaran` | React | Master data dan transaksi. |
| `/admin/inventaris`, `/admin/vendor`, `/admin/pengadaan` | React | Rantai pasok. |
| `/admin/promo`, `/admin/ulasan`, `/admin/pengaturan` | React | Pertumbuhan dan konfigurasi. |

`src/App.tsx` tidak lagi mendaftarkan `/`, `/katalog`, `/ulasan`, atau `/faq`.
Versi React lama dari empat halaman itu masih ada di disk sebagai referensi history,
tetapi tidak diimpor dan tidak dapat dijangkau dari router React.

## 3. Navigasi antar-shell

Vue punya `src/home/lib/router.ts`; React punya `src/lib/router.tsx`. Keduanya
memperbarui `history` tanpa memuat ulang dokumen untuk rute milik shell-nya.

Saat pengguna menekan tautan dari React ke rute Vue, `src/main.tsx` mencegah
navigasi SPA dan memakai `window.location.assign`. Dokumen baru memuat `entry.ts`,
lalu Vue mengambil alih. Ini disengaja: state React tidak boleh bocor ke pohon Vue.

Untuk tautan dari Vue ke React, `src/home/lib/router.ts` melakukan hal yang sama
(navigasi dokumen penuh). Jangan mengganti ini dengan `pushState` lintas framework.

## 4. Data dan API

- Kedua shell memakai API JSON yang sama di `/api/*`.
- Vue memakai `src/home/lib/bootstrap.ts`; React memakai `AppProvider` dan `api`
  di `src/lib/api.ts`. Tidak ada data contoh yang ditambahkan untuk kebutuhan visual.
- Preferensi tema dan teks besar disimpan di `localStorage` dengan kunci
  `intorma-theme` dan `intorma-comfort`, dibaca sebelum React/Vue dimuat oleh skrip
  kecil di `index.html`. Vue menyinkronkannya lewat `src/home/lib/preferences.ts`.
- Metadata `<head>` untuk rute Vue diatur oleh `src/lib/route-head.ts`; rute React
  memakai `src/lib/seo.ts`.

## 5. Komponen vue-bits yang dipakai

Semua komponen disalin ke repo (vendored) agar build tidak bergantung pada CDN:

| Komponen | Lokasi | Pemakaian nyata |
| --- | --- | --- |
| `ClickSpark` | `src/home/components/vuebits/ClickSpark.vue` | Efek klik global di `src/home/App.vue`. |
| `SpotlightCard` | `src/home/components/vuebits/SpotlightCard.vue` | Kartu layanan beranda, kartu ulasan, kartu bantuan FAQ. |
| `CountUp` | `src/home/components/vuebits/CountUp.vue` | Statistik beranda dan rata-rata rating ulasan. |
| `DecryptedText` | `src/home/components/vuebits/DecryptedText.vue` | Aksen teks beranda; selalu punya tampilan awal yang terbaca. |
| `Magnet` | `src/home/components/vuebits/Magnet.vue` | Tombol/CTA beranda. |
| `DotGrid` | `src/home/components/vuebits/DotGrid.vue` | Latar hero beranda. |
| `GradientText` | `src/home/components/vuebits/GradientText.vue` | Aksen judul beranda. |
| `Noise` | `src/home/components/vuebits/Noise.vue` | Tekstur halus latar beranda. |

Warna diteruskan lewat props atau token CSS; jangan menanam warna brand di dalam
komponen vendored. `CountUp` dan `SpotlightCard` harus tetap aman saat data kosong.

## 6. Aturan menambah halaman

1. Tentukan pemilik rute. Jika halaman adalah konten/presentasi dan tidak butuh
   hook React, pertimbangkan Vue; jika membutuhkan form/state React yang sudah ada,
   tetap di React.
2. Tambahkan rute ke router shell yang tepat dan ke `VUE_ROUTES` hanya jika rute
   benar-benar dimiliki Vue.
3. Jangan mengimpor `*.vue` dari React atau `*.tsx` dari Vue.
4. Gunakan token warna dan tipografi yang sama. Jangan membuat palet baru.
5. Uji di 1280px dan 390px, mode terang dan gelap, serta dengan `prefers-reduced-motion`.
6. Perbarui tabel di dokumen ini dan `docs/architecture/current-state.md`.

## 7. Verifikasi

```
npm run lint          # tsc --noEmit
npm test -- --run     # 205 tes
npm run build:web     # build Vite (Vue + React)
```

Uji manual rute utama, termasuk navigasi React → Vue dan Vue → React, ada di
`docs/qa/ui-ux-revamp-2026-12.md`.
