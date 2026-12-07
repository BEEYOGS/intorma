# Migrasi UI/UX in.torma ke Vue Bits

> Status: selesai untuk gelombang 1 (7 Desember 2026).
> Dokumen ini mencatat audit sebelum perubahan, sistem visual yang dipakai, halaman
> yang berubah, keputusan migrasi, dan hal yang sengaja belum diubah. Laporan
> pengujian ada di `docs/qa/ui-ux-revamp-2026-12.md`.

## 1. Tujuan dan ruang lingkup

Permintaan: memperbarui UI/UX seluruh aplikasi — dari halaman umum, pelanggan, hingga
admin dan ruang pemilik — dengan bahasa visual vue-bits.dev, tanpa merusak fitur, data,
autentikasi, maupun alur kerja yang sudah berjalan.

Ruang lingkup nyata:

- Rute Vue: beranda, katalog, ulasan, FAQ.
- Rute React pelanggan: kalkulator, pesanan, pelacakan, portal, favorit, unduhan, nota.
- Rute admin: login, pesanan, pemilik, studio, lapangan, tools, fisika, sistem, kalender,
  analitik, layanan, pelanggan, pembayaran, inventaris, vendor, pengadaan, promo,
  ulasan, pengaturan.
- Chrome bersama: header publik, footer, bottom navigation, shell admin, toast, tombol,
  input, badge status, empty state.

Bukan ruang lingkup: mengganti backend, mengubah skema database, mengubah aturan harga,
atau memindahkan seluruh halaman React ke Vue. Batas framework dijelaskan di
`docs/architecture/frontend-vue-react.md`.

## 2. Audit sebelum perubahan

| Area | Temuan | Dampak |
| --- | --- | --- |
| Identitas | Logo teks pernah menggantikan logo resmi; varian terang/gelap belum konsisten | Merek sulit dikenali, kontras buruk di mode terang |
| Beranda Vue | Komponen vue-bits sudah ada, tetapi belum semua dipakai secara bermakna | Animasi terasa tempelan, bukan sistem |
| Katalog Vue | Konten menempel ke tepi layar; tidak ada frame tipografis yang menyatukan halaman | Halaman terasa berbeda dari beranda |
| Ulasan Vue | Statistik dan kartu ulasan datar; tidak ada hirarki antara ringkasan dan isi | Sulit dipindai, rating tidak menonjol |
| FAQ Vue | Satu kolom panjang; pencarian dan bantuan tidak punya tempat khusus | Pertanyaan sulit ditemukan, CTA bantuan tenggelam |
| Mobile Vue | Belum ada navigasi bawah; header saja tidak cukup untuk 5 tujuan utama | Perpindahan halaman terasa jauh di ponsel |
| Login admin | Layar generik, tidak mencerminkan konsol operasional | Kesan pertama admin lemah; status setup/login tidak jelas |
| Shell admin | Tidak ada skip link, tanggal nyata, atau heading grup navigasi | Aksesibilitas dan orientasi rendah |
| Owner | Angka omzet besar, tetapi tidak ada konteks tren | Pemilik tidak bisa membaca ritme 30 hari |
| Header publik | Label menu campur istilah teknis; kontrol tema/teks hanya ada di desktop | Inkonsistensi bahasa dan aksesibilitas |
| Animasi | GSAP berjalan meski elemen target tidak ada (mode 3D) | Peringatan konsol dan kerja sia-sia |
| Bundel | Rute Vue masih diimpor di router React | Halaman duplikat dan bundel lebih besar dari perlu |

## 3. Prinsip yang dipegang

1. **Data nyata.** Tidak ada harga, durasi, jumlah pesanan, atau ulasan contoh yang
   ditambahkan untuk mempercantik layar. Angka berasal dari API/store yang sama.
2. **Tidak ada tombol mati.** Setiap kontrol yang terlihat harus mengubah state nyata
   atau membuka tautan nyata (WhatsApp, Drive, navigasi).
3. **Satu merek.** Logo resmi (`public/int.svg` dan `public/int-dark.svg`), aksen biru
   `#0070f3`, tipografi Geist/Geist Mono, dan permukaan monokrom.
4. **Tenang, bukan ramai.** Animasi hanya untuk memperjelas hirarki; tidak ada efek
   yang menghalangi teks atau mengulang tanpa henti.
5. **Mobile setara.** Target sentuh minimal 40px, navigasi bawah untuk rute Vue,
   padding aman `env(safe-area-inset-bottom)`, dan layout satu kolom yang terbaca.
6. **Aksesibel.** Skip link, landmark, label ARIA, fokus terlihat, kontras AA, dan
   `prefers-reduced-motion` dihormati.
7. **Jujur pada arsitektur.** Tidak mengklaim React sudah dimigrasikan ke Vue.

## 4. Sistem visual

### 4.1 Warna dan permukaan

Token tetap di `src/index.css`:

| Token | Peran |
| --- | --- |
| `--bg`, `--bg-subtle` | Latar halaman dan panel sekunder |
| `--surface`, `--surface-hover` | Kartu, baris tabel, estado hover |
| `--text-primary`, `--text-secondary`, `--text-muted` | Tiga tingkat teks |
| `--border`, `--border-strong` | Garis rambut dan pemisah tegas |
| `--accent` (`#0070f3`), `--accent-hover`, `--accent-soft` | Aksi utama dan penanda aktif |
| `--success`, `--warning`, `--danger` | Status operasional, bukan dekorasi |

Mode gelap memakai `html.dark`; mode teks besar memakai `html[data-comfort="1"]`.
Tidak ada halaman yang boleh menetapkan latar hitam/putih mutlak di luar token.

### 4.2 Tipografi

- Display/heading: Geist, tracking rapat, berat 500–600.
- Label teknis, kode pesanan, metrik: Geist Mono, uppercase, tracking lebar.
- Body: 14–16px, line-height 1.5–1.7; teks sekunder memakai `--text-secondary`.
- Angka finansial selalu `tabular-nums`.

### 4.3 Frame dan jarak

- Halaman Vue memakai `GeistFrame`: garis rambut vertikal, maksimum 1180px,
  padding 32px di desktop dan 20px di mobile.
- Admin memakai grid 240px + konten cair, dengan header halaman yang sama di semua rute.
- Radius: 6–10px untuk kontrol, 12–16px untuk panel; kartu spotlight boleh 24px
  karena merupakan objek visual, bukan panel data.
- Jarak vertikal utama 16/20/24/32/48px; hindari nilai acak.

### 4.4 Gerak

- Durasi 0.3–0.8s, easing keluar; tidak ada animasi masuk yang menunda aksi.
- `ClickSpark` global di shell Vue, `CountUp` untuk angka, `SpotlightCard` untuk kartu
  yang memang interaktif.
- `DecryptedText` selalu menampilkan teks terbaca saat istirahat.
- Semua animasi non-esensial dimatikan oleh `prefers-reduced-motion`.

### 4.5 Mobile

- Bottom navigation Vue: Beranda, Katalog, Pesan, Hitung, Lacak.
- Bottom navigation React: Beranda, Katalog, Pesan, Hitung, Lacak (sudah ada).
- Header menyembunyikan kontrol sekunder di bawah `lg`; kontrol tetap tersedia di
  menu mobile.
- Tabel admin yang lebar tetap bisa digulir horizontal; tidak dipaksa menjadi kartu
  semu yang menghilangkan kolom.

## 5. Perubahan per area

### 5.1 Shell Vue

- `src/home/App.vue`: `ClickSpark` global, `MobileTabBar`, dan padding bawah badan
  agar konten tidak tertutup navigasi.
- `src/home/components/ui/MobileTabBar.vue`: lima tujuan nyata, ikon SVG inline,
  rel aksen di atas item aktif, tinggi 56px + safe area, hanya tampil di bawah 768px.
- `src/home/components/ui/SiteHeader.vue` dan `SiteFooter.vue` tetap memakai logo
  resmi serta preferensi tema/teks yang sama dengan React.

### 5.2 Beranda, katalog, ulasan, FAQ

- Beranda tetap menjadi etalase utama: hero, layanan nyata, portofolio, cara kerja,
  ulasan, dan CTA. Tidak ada data dummy baru.
- Statistik hero memakai `CountUp`; selektor label diperbaiki menjadi child langsung
  agar ukuran angka tidak mewarisi font 12px dari label.
- Katalog dibungkus `GeistFrame`; pencarian, filter kategori/harga, favorit, dan
  kartu layanan dipertahankan.
- Ulasan memakai ringkasan rating + sebaran bintang, lalu kartu `SpotlightCard`.
  Rata-rata memakai `CountUp` dan tetap menampilkan angka akhir yang terbaca.
- FAQ menjadi dua kolom: pencarian dan kartu bantuan di kiri, akordeon bernomor di
  kanan. Semua pertanyaan dan tautan WhatsApp asli dipertahankan.

### 5.3 Header dan footer publik React

- Label "Hitung Cetak" diganti "Kalkulator" agar sama dengan navigasi Vue.
- Kontrol tema dan teks besar tetap di desktop; di mobile dipindahkan ke menu
  dengan label yang jelas.
- Skip link `#konten`, underline aktif, dan ikon yang konsisten.
- Footer memakai pengaturan bank/WhatsApp nyata; label toggle menjelaskan aksi
  berikutnya, bukan state saat ini.

### 5.4 Admin

- `AdminShell`: skip link, landmark `<main>`, tanggal hari ini dalam bahasa Indonesia,
  heading grup navigasi (Pemilik, Produksi, Operasional, Pertumbuhan, Pengelolaan),
  dan `aria-expanded` pada menu mobile.
- `AdminLoginPage`: layar editoral dua kolom. Status sesi dibaca dari
  `/api/admin/auth-status`; mendukung mode setup, login, caps lock, lihat password,
  error yang bisa dicoba ulang, dan syarat password minimal 8 karakter.
- `AdminOwnerPage`: kartu omzet 30 hari mendapat sparkline SVG dari data pesanan
  nyata (`buildDailySeries`), plus KPI, fokus hari ini, agenda, dan aktivitas.
- Halaman admin lain mempertahankan fungsinya; bahasa visual disatukan lewat shell,
  tombol, input, badge, dan empty state yang sama.

## 6. Cakupan rute

| Rute | Perubahan utama |
| --- | --- |
| `/` | Shell Vue, klik spark, kartu spotlight, angka, navigasi mobile |
| `/katalog` | Frame, pencarian/filter dipertahankan, kartu dan favorit |
| `/ulasan` | Ringkasan rating, CountUp, sebaran, kartu spotlight |
| `/faq` | Dua kolom, pencarian, akordeon bernomor, kartu bantuan |
| `/kalkulator` | Header/footer baru, label konsisten |
| `/order` | Header/footer baru, bottom nav tetap |
| `/lacak`, `/lacak/:kode` | Header/footer baru |
| `/favorit` | Header/footer baru |
| `/masuk`, `/portal` | Header/footer baru |
| `/download`, `/aplikasi`, `/app` | Header/footer baru |
| `/nota/:kode` | Tidak diubah; halaman cetak sudah mandiri dan memakai kode pesanan |
| `/admin/login` | Desain ulang penuh (setup + login) |
| `/admin` dan seluruh `/admin/*` | Shell baru, navigasi, tanggal, aksesibilitas |
| `/admin/pemilik` | Sparkline omzet nyata + KPI |

Catatan jujur: halaman React pelanggan selain kalkulator belum ditulis ulang;
perubahan mereka berasal dari chrome bersama dan konsistensi token. Ini disengaja
agar alur pembayaran/pesanan yang sudah teruji tidak berisiko.

## 7. Keputusan dan asumsi

1. **Vue Bits dipakai di rute Vue, bukan dipaksakan ke React.** Menyalin komponen Vue
   ke React akan menggandakan implementasi dan melanggar batas framework.
2. **React dipertahankan untuk halaman transaksional.** Form pesanan, kalkulator, dan
   admin memiliki state, validasi, dan efek yang tidak ekonomis ditulis ulang dalam
   satu gelombang tanpa regresi.
3. **Rute Vue yang lama di React dihapus dari router.** Ini mengurangi duplikasi dan
   memastikan hanya satu implementasi yang pernah tampil.
4. **Tidak ada dependensi baru dari CDN.** Komponen vue-bits disalin ke repo agar
   build tetap deterministik dan bisa di-review.
5. **Tema/teks besar tetap preferensi global.** Pengguna yang memilih teks besar
   akan melihatnya di kedua shell.

## 8. Kriteria penerimaan

- Tidak ada data contoh baru, tautan mati, atau tombol tanpa aksi.
- Semua rute utama dapat dibuka di 1280px dan 390px, terang dan gelap.
- Navigasi React ↔ Vue bekerja tanpa dua framework aktif bersamaan.
- Login admin tetap memakai API dan token yang sama; tidak ada kredensial di repo.
- `npm run lint`, `npm test -- --run`, dan `npm run build:web` lulus.
- Dokumen batas framework dan laporan QA diperbarui.
