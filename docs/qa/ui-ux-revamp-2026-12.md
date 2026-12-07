# Laporan QA — Revamp UI/UX Vue Bits

> Tanggal: 7–8 Desember 2026
> Lingkup: seluruh permukaan UI (Vue publik + React pelanggan/admin) setelah
> migrasi bahasa visual, perbaikan shell, dan pemasangan 19 komponen Vue Bits
> pada permukaan publik Vue. Bukan laporan pentest.

## 1. Ringkasan hasil

| Pemeriksaan | Hasil |
| --- | --- |
| Typecheck (`npm run lint`) | Lulus, tanpa error |
| Unit/integration test (`npm test -- --run`) | 205 lulus, 0 gagal |
| Build web (`npm run build:web`) | Lulus; 164 entri precache |
| Smoke 32 rute | Semua 200/ter-render, tanpa halaman 404 tak sengaja |
| Navigasi React ↔ Vue | Lulus (dokumen penuh, satu shell aktif) |
| Console error pada smoke | 0 |
| Desktop 1280×800 | Diperiksa pada beranda, katalog, ulasan, FAQ, kalkulator, owner, login, nota |
| Mobile 390×760 | Diperiksa pada beranda, katalog, ulasan, FAQ, kalkulator, admin, login |
| Mode terang/gelap | Diperiksa pada katalog, FAQ, login |

## 2. Lingkungan

- Node/npm proyek, Vite dev server `npx tsx server.ts` di `http://localhost:3000`.
- Store lokal `.data/intorma-store.json` (bukan database produksi).
- Sesi admin QA hanya ada di `sessionStorage` browser uji; tidak ada kredensial
  yang ditulis ke repo atau dokumen.
- Viewport desktop 1280×800. Mobile diuji dengan iframe 390px (bukan emulator
  perangkat fisik), termasuk safe-area simulasi.

## 3. Perintah yang dijalankan

```
npm run lint
npm test -- --run
npm run build:web
```

Build terakhir menghasilkan `main-*.js` 378.86 kB (gzip 131.35 kB), turun dari
474.10 kB (gzip 151.97 kB) setelah rute Vue yang tidak terpakai dihapus dari
router React. Chunk halaman Vue tetap terpisah dan dimuat sesuai rute; komponen
Vue Bits yang berat berada di chunk `HomePage`, `CatalogPage`, `FaqPage`, dan
`ReviewsPage`.

## 4. Hasil otomatis

- 205 tes lulus. Cakupan mencakup harga, workflow desain/QC, kapasitas, metadata
  rute, normalisasi status, dan pembuatan SPK.
- Typecheck lulus setelah pembersihan `App.tsx` dan perubahan komponen.
- Build PWA menghasilkan 164 entri precache; tidak ada aset yang gagal.

## 5. Smoke test rute

Semua rute berikut dibuka langsung (hard navigation) dan diperiksa judul, isi utama,
serta console error:

- Publik: `/`, `/katalog`, `/kalkulator`, `/order`, `/lacak`, `/ulasan`, `/faq`,
  `/favorit`, `/portal`, `/download`, `/masuk`, `/aplikasi`, `/app`.
- Admin: `/admin`, `/admin/pemilik`, `/admin/studio`, `/admin/lapangan`, `/admin/tools`,
  `/admin/fisika`, `/admin/sistem`, `/admin/kalender`, `/admin/analitik`,
  `/admin/layanan`, `/admin/pelanggan`, `/admin/pembayaran`, `/admin/inventaris`,
  `/admin/vendor`, `/admin/pengadaan`, `/admin/promo`, `/admin/ulasan`,
  `/admin/pengaturan`, `/admin/login`.
- Dinamis: `/nota/INT-011226001` berhasil memuat nota nyata tanpa login pelanggan
  (sesuai perilaku route nota saat ini).

Tidak ada rute yang jatuh ke 404. Judul halaman Vue berubah sesuai rute
(contoh: `Katalog Layanan — in.torma`, `Ulasan Klien — in.torma`).

## 6. Navigasi lintas framework

| Aksi | Hasil |
| --- | --- |
| Klik Katalog dari `/kalkulator` (React → Vue) | URL `/katalog`, judul Katalog, konten Vue tampil |
| Klik Kalkulator dari `/katalog` (Vue → React) | URL `/kalkulator`, judul Kalkulator, konten React tampil |
| Klik Beranda dari menu bawah Vue | Dokumen dimuat ulang, shell Vue aktif |

Tidak ada dua root atau dua framework yang aktif bersamaan.

## 7. Desktop

- Beranda: hero, statistik CountUp (17 layanan, 5.0 dari 3 ulasan, 1 hari tercepat),
  pratinjau layanan, dan grid kemampuan tampil tanpa overflow.
- Katalog: frame 1180px, pencarian, chip kategori, filter harga/urut, kartu layanan.
- Ulasan: rata-rata 5.0, sebaran bintang, tiga kartu ulasan, CTA tulis ulasan.
- FAQ: dua kolom, pencarian, akordeon, kartu WhatsApp.
- Kalkulator: header baru, navigasi aktif, panel estimasi dan mockup.
- Owner: sparkline omzet 30 hari, KPI, fokus, agenda, aktivitas.
- Login: dua kolom, form terlihat penuh di 800px, status sesi dan catatan keamanan.
- Nota: struktur cetak utuh, QR, rincian biaya, dan tombol cetak.

## 8. Mobile

- Bottom navigation Vue tampil di 390px dengan lima label terbaca dan rel aksen
  pada item aktif; tinggi 56px + safe area.
- Padding bawah badan mencegah konten terakhir tertutup navigasi.
- Katalog dan FAQ menggunakan padding 20px; kartu tidak melewati viewport.
- Hero beranda: statistik kini 17 / 5.0 / 1 dengan label yang tidak terpotong.
- Menu mobile React: tautan, favorit, portal, kontrol tema, dan teks besar tersedia.
- Login admin: cerita dipadatkan, capability disembunyikan, form dan tombol masuk
  terlihat tanpa scroll panjang.
- Admin shell: nav menjadi menu, tanggal disembunyikan, konten tetap bisa digulir.

## 9. Mode terang dan gelap

- Katalog gelap: kartu, border, dan input terbaca; aksen tetap biru.
- Katalog terang: frame dan bayangan kartu tetap terlihat.
- FAQ terang: panel bantuan dan akordeon kontras.
- Login terang: grid, panel kiri, dan kartu form terpisah jelas; tombol utama hitam.
- Login gelap: panel kiri gradien biru tipis, form dan tombol putih.

Tidak ada warna teks yang hilang kontras pada halaman yang diperiksa.

## 10. Console dan jaringan

- Smoke 32 rute: tidak ada entri `error` baru.
- Muat ulang kalkulator: peringatan GSAP `target not found` tidak lagi muncul
  setelah efek dijaga saat mode 3D/ukuran belum valid.
- Peringatan `THREE.WebGLShadowMap: PCFSoftShadowMap has been removed` berasal dari
  three.js dan tidak memblokir render; dicatat sebagai utang teknis, bukan regresi UI.
- Tidak ada request API baru yang dibuat untuk kebutuhan kosmetik.

## 11. Autentikasi dan keamanan

- `/api/admin/auth-status` mengembalikan 200 dan status `needsSetup: false` di store lokal.
- Login memakai endpoint yang sama (`/api/admin/auth-status`, `/api/admin/login`,
  `/api/admin/bootstrap`); token tetap di `sessionStorage`.
- Tidak ada password, token, atau hash yang ditulis ke dokumen ini.
- Rute admin tetap memerlukan sesi; smoke test memakai sesi QA lokal yang sudah ada.
- Mode setup (belum ada akun) belum diuji dengan menghapus store; jalur ini
  diverifikasi lewat review kode dan tidak mengubah data lokal.

## 12. Integritas data

- Tidak ada data contoh baru di kode UI.
- Angka omzet, pesanan, stok, ulasan, dan layanan berasal dari API/store.
- Tidak ada perubahan pada endpoint, skema database, atau aturan harga.
- Komponen CountUp dan sparkline menangani nilai 0/kosong tanpa crash.

## 13. Aksesibilitas

- Skip link di header publik dan shell admin.
- Landmark `<main>` admin memiliki `id` dan `tabIndex={-1}`.
- Tombol ikon memiliki label ARIA; menu mobile memakai `aria-expanded`.
- Fokus terlihat pada tombol, input, dan tautan.
- `prefers-reduced-motion` mematikan CountUp/animasi non-esensial.
- Target sentuh kontrol utama minimal 40px; bottom nav 56px.

## 14. Keterbatasan dan risiko

1. Rute pelanggan React (order, lacak, portal, favorit, unduhan) belum ditulis ulang;
   perubahan visualnya berasal dari header/footer/token bersama.
2. Nota tidak diubah karena halaman cetak sudah stabil dan mandiri.
3. Mode setup admin belum diuji end-to-end; hanya login pada akun yang sudah ada.
4. Pengujian mobile memakai iframe, bukan perangkat fisik; notch/safe-area nyata
   tetap perlu dicek di iPhone/Android.
5. Tabel admin lebar masih mengandalkan scroll horizontal di layar kecil.
6. Peringatan deprecation three.js belum ditangani karena berada di luar lingkup UI.
7. Versi React lama Home/Catalog/Reviews/FAQ masih ada di disk tetapi tidak dirutekan;
   penghapusan file dapat dilakukan pada pembersihan berikutnya.

## 15. Pemenuhan kriteria brief

| Kriteria | Status | Bukti |
| --- | --- | --- |
| UI publik memakai bahasa visual vue-bits | Lulus | Beranda, katalog, ulasan, FAQ |
| Admin dan owner ikut diperbarui | Lulus | Shell, login, owner, seluruh rute admin |
| Fitur dan data asli dipertahankan | Lulus | 205 tes, smoke 32 rute, tidak ada data dummy baru |
| Tidak ada tombol/tautan mati | Lulus | Semua kontrol baru memakai state/tautan nyata |
| Mobile dan mode terang/gelap | Lulus | Pemeriksaan 390px dan 1280px |
| Aksesibilitas dasar | Lulus | Skip link, landmark, ARIA, reduced motion |
| Typecheck, test, build | Lulus | Lihat §1 dan §3 |

Tidak ada klaim bahwa seluruh halaman React telah dimigrasikan ke Vue. Migrasi
framework penuh tetap pekerjaan terpisah; dokumen batasnya ada di
`docs/architecture/frontend-vue-react.md`.

## 16. Verifikasi gelombang 2 (8 Desember 2026)

19 komponen Vue Bits dipasang pada permukaan publik Vue. Pemetaan lengkap ada di
`docs/design/vue-bits-ui-ux-migration.md` §5.5.

| Pemeriksaan | Hasil |
| --- | --- |
| Semua 19 komponen punya konsumen nyata | Lulus; tidak ada komponen demo |
| Beranda: SpecularButton, TiltedCard, StatusMark, CodeSlots, BorderGlow, MagicBento, PixelCard, AnimatedList, Stepper, SlideCommit | Tampil; kartu dan tautan membawa data layanan nyata |
| Katalog: GooeyNav, GlideSelect, FuseButton | Filter kategori/harga/urut berfungsi; reset menampilkan undo |
| Ulasan: ReflectiveCard | Menampilkan `5.0 / 5`, 3 ulasan, tanggal terbaru dari API |
| FAQ: BorderGlow, SwipeRow | Salin tautan berhasil; status `aria-live` diperbarui |
| Header: CardNav | Panel tiga grup terbuka penuh (9 tautan) dan menutup kembali |
| Footer: BranchedMenu, BellToggle | Peta situs dan status push dibaca dari API nyata |
| Lacak cepat | Sembilan digit `011226001` membuka `/lacak/INT-011226001` |
| Mobile 390×760 | Dock lima tujuan tampil di bawah, tinggi 68px; header menyembunyikan CardNav |
| `:intro` dan konten tak terlihat | MagicBento/PixelCard selalu terlihat; CardNav menyelesaikan panel saat tab tersembunyi |
| `npm run lint`, `npm test`, `npm run build:web` | Lulus; 205 tes; build 378.86 kB (gzip 131.35 kB) |

Catatan pengujian: browser QA berjalan sebagai tab tersembunyi, sehingga animasi
WAAPI/JS dapat tertunda. Temuan yang hanya muncul karena tab tersembunyi tidak
dianggap regresi bila konten akhir tetap tampil saat tab aktif; dua kasus yang
benar-benar meninggalkan konten tak terlihat (MagicBento dan CardNav) sudah
diperbaiki dengan fallback di komponen.
