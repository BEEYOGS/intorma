# INTORMA Print Management System (PMS)
## Blueprint role-based, SPK, alur produksi, database pelanggan, dan optimasi performa

> Dokumen instruksi untuk AI coding agent. Tujuan: mengembangkan aplikasi INTORMA yang sudah ada menjadi sistem operasional percetakan berbasis divisi. Pertahankan project, stack, UI foundation, dan integrasi yang sudah berjalan. Jangan melakukan rewrite total hanya demi mengikuti blueprint ini.

---

## 0. Misi dan prinsip utama

INTORMA harus menjadi satu sistem kerja percetakan dari pelanggan datang sampai barang diterima. Setiap divisi hanya melihat pekerjaan, data, dan tools yang diperlukan. Semua divisi bekerja pada satu data pesanan yang sama, bukan membuat salinan order sendiri-sendiri.

Prinsip wajib:

1. **Role-based access control (RBAC) di backend dan frontend.** Menyembunyikan menu saja tidak cukup.
2. **Satu sumber data.** Status pesanan, invoice, pembayaran, stok, produksi, QC, dan histori harus saling terhubung.
3. **SPK adalah pusat proses.** Setiap order yang disetujui memiliki nomor SPK unik, spesifikasi kerja, file final, PIC, tenggat, dan riwayat perubahan.
4. **Tidak ada produksi sebelum syarat produksi terpenuhi.** Minimal pembayaran terkonfirmasi dan file/spesifikasi sudah disetujui, kecuali Owner mengaktifkan aturan DP/tempo tertentu.
5. **Ringan dan cepat.** Dashboard divisi hanya memuat modul dan data yang relevan. Tools berat dimuat ketika dibuka, bukan semuanya saat login.
6. **Riwayat tidak boleh hilang.** Perubahan status, pembayaran, file, QC, dan penyerahan dicatat sebagai aktivitas/audit event.
7. **Jangan merusak fitur lama.** Audit dan petakan implementasi saat ini sebelum mengubah database, route, atau komponen.

## 1. Struktur role dan workspace

Gunakan lima role inti berikut. Simpan role sebagai enum/role key stabil di backend, bukan label UI yang bebas diubah.

| Role key | Nama tampilan | Fungsi |
|---|---|---|
| `OWNER` | Owner / Pemilik | Kontrol keseluruhan, konfigurasi, user, laporan, dan semua tools |
| `ADMIN` | Admin | Administrasi order, nota, pembayaran, pelanggan, dan koordinasi proses |
| `DESIGNER` | Desainer | Tools desain, data pelanggan terkait, persiapan file, dan pengajuan SPK |
| `PRODUCTION` | Produksi | Antrean produksi, instruksi kerja, pengerjaan, dan hasil cetak |
| `INVENTORY_QC` | Stok & QC | Persediaan bahan, penerimaan hasil, QC, barang siap ambil, dan pengambilan |

### 1.1 Pemilihan role saat masuk

Rancang halaman awal `/workspace` atau `/admin` yang menampilkan pilihan workspace sesuai akses akun.

Alur yang diinginkan:

1. Pengguna membuka aplikasi dan memilih workspace/divisi yang ingin dimasuki.
2. Pengguna login dengan akun pribadinya.
3. Backend memeriksa sesi dan memastikan akun memang mempunyai role yang dipilih.
4. Jika akun hanya punya satu role, sistem boleh langsung membuka dashboard role tersebut.
5. Jika akun mempunyai lebih dari satu role, tampilkan pilihan workspace setelah login atau sebelum login, tetapi pilihan tersebut **tidak pernah menjadi bukti hak akses**.
6. Jika role tidak cocok, tolak akses dan tampilkan pesan yang jelas.
7. Sediakan perpindahan workspace hanya jika akun memang mempunyai beberapa role.

**PENTING:** memilih kartu “Owner” tidak boleh otomatis menjadikan pengguna Owner. Role harus berasal dari tabel membership/role yang tersimpan di server dan diberikan oleh Owner. Jangan membuat satu password bersama untuk seluruh divisi.

### 1.2 Aturan akses tools

Semua tools kreatif hanya boleh digunakan oleh:

- `OWNER`
- `DESIGNER`

Role lain tidak boleh membuka tools tersebut melalui menu, URL langsung, API, server action, atau manipulasi request.

Contoh tools khusus Owner + Desainer:

- Studio Desain
- Alat Stiker
- Alat Gambar
- Pengolahan/konversi data desain
- QR & Barcode generator
- Lab Fisika Cetak / kalkulator produksi
- Kalkulator ukuran, resolusi, DPI, bleed, dan material
- Proof desain dan pengelolaan file desain
- Tools AI desain jika sudah tersedia dan memang dibutuhkan

Admin boleh melihat preview/proof yang terpasang pada order untuk verifikasi, tetapi tidak otomatis mendapat akses ke seluruh Studio Desain atau tools kreatif.

### 1.3 Matriks izin ringkas

| Fitur | Owner | Admin | Desainer | Produksi | Stok & QC |
|---|:---:|:---:|:---:|:---:|:---:|
| Dashboard divisi sendiri | ✓ | ✓ | ✓ | ✓ | ✓ |
| Semua dashboard dan laporan | ✓ | Terbatas | Terbatas | Terbatas | Terbatas |
| Semua tools desain | ✓ | – | ✓ | – | – |
| Buat draft desain/SPK | ✓ | – | ✓ | – | – |
| Kirim SPK ke Admin | ✓ | – | ✓ | – | – |
| Review order dan buat nota | ✓ | ✓ | – | – | – |
| Konfirmasi pembayaran | ✓ | ✓ | – | – | – |
| Verifikasi file/spesifikasi siap produksi | ✓ | – | ✓ | – | – |
| Melihat antrean produksi | ✓ | ✓ (monitor) | ✓ (status) | ✓ | Status terbatas |
| Update progres cetak | ✓ | – | – | ✓ | – |
| Kelola stok dan bahan | ✓ | Lihat terbatas | Lihat kebutuhan | Lihat ketersediaan | ✓ |
| QC / rework / lulus QC | ✓ | Lihat status | Lihat status | Lihat hasil terkait | ✓ |
| Daftar barang siap ambil | ✓ | Lihat | Lihat status | Lihat status | ✓ |
| Kirim pemberitahuan WhatsApp | ✓ | ✓ (opsional) | – | – | ✓ |
| Kelola user dan role | ✓ | – | – | – | – |
| Pengaturan sistem dan audit log | ✓ | – | – | – | – |

Izin detail tetap perlu dibuat granular agar Owner dapat mengatur akses khusus tanpa mengubah role inti. Namun jangan pernah memberikan tools kreatif ke role Admin, Produksi, atau Stok & QC.

---

## 2. Alur SPK end-to-end

### 2.1 Diagram alur utama

```mermaid
flowchart TD
    A[Desainer: cari / buat pelanggan] --> B[Desainer: buat draft order dan spesifikasi]
    B --> C[Desainer: lampirkan proof dan file desain]
    C --> D[Desainer: submit SPK]
    D --> E[Admin: review order dan harga]
    E -->|Perlu revisi| B
    E -->|Disetujui| F[Admin: terbitkan nota / invoice]
    F --> G[Menunggu pembayaran]
    G --> H[Admin: konfirmasi pembayaran / DP]
    H --> I[Order kembali ke Desainer]
    I --> J[Desainer: final check file dan spesifikasi]
    J -->|Perlu revisi| C
    J -->|Siap produksi| K[Produksi: antrean kerja]
    K --> L[Produksi: proses cetak / finishing]
    L --> M[Stok & QC: pemeriksaan hasil]
    M -->|Gagal QC| N[Rework ke Produksi]
    N --> L
    M -->|Lulus QC| O[Barang siap diambil]
    O --> P[Stok & QC: hubungi pelanggan via WhatsApp]
    P --> Q[Barang diserahkan / diambil]
    Q --> R[Order selesai + histori tersimpan]
```

### 2.2 Rincian proses per divisi

#### A. Desainer — membuat order dan SPK

- Cari pelanggan berdasarkan nama atau nomor WhatsApp/telepon.
- Jika belum ditemukan, buat data pelanggan baru.
- Buat satu order yang dapat berisi beberapa item pekerjaan.
- Isi jenis layanan, ukuran, satuan, bahan, jumlah, finishing, warna, tenggat, catatan, dan file.
- Lampirkan preview/proof untuk persetujuan pelanggan jika proses bisnis membutuhkannya.
- Lampirkan file produksi final sebagai versi terpisah. Jangan menimpa file lama tanpa membuat versi baru.
- Sistem membuat kode order dan draft SPK.
- Desainer submit SPK ke Admin.
- Setelah Admin mengonfirmasi pembayaran, order kembali ke antrean Desainer untuk pemeriksaan akhir file, ukuran, bahan, jumlah, finishing, dan catatan produksi.
- Desainer menekan **Siap Produksi** hanya jika semua checklist wajib terpenuhi.

#### B. Admin — review, nota, pembayaran

- Menerima daftar SPK masuk dengan filter baru, revisi, menunggu pembayaran, dan jatuh tempo.
- Memeriksa identitas pelanggan, detail pekerjaan, harga, diskon, tenggat, dan kelengkapan SPK.
- Dapat meminta revisi ke Desainer dengan catatan yang jelas.
- Jika disetujui, terbitkan invoice/nota dengan nomor unik.
- Catat pembayaran: metode, nominal, tanggal, referensi, bukti, dan petugas yang memverifikasi.
- Mendukung pembayaran penuh, DP, dan pelunasan jika Owner mengaktifkannya.
- **Pemisahan tanggung jawab:** Admin mengonfirmasi transaksi/uang. Desainer melakukan final check file dan spesifikasi setelah pembayaran dikonfirmasi. Jangan menyamakan dua verifikasi tersebut.
- Setelah syarat pembayaran terpenuhi, ubah status pembayaran dan kirim order kembali ke Desainer.

#### C. Produksi — antrean dan pengerjaan

- Hanya melihat pekerjaan yang sudah berstatus `READY_FOR_PRODUCTION`.
- Tampilkan papan produksi (kanban) berdasarkan status, tenggat, jenis mesin, dan prioritas.
- Detail SPK harus menampilkan spesifikasi yang relevan: bahan, ukuran, jumlah, finishing, instruksi, file final, dan catatan.
- Produksi mengambil pekerjaan dengan tombol **Mulai Kerja**. Simpan PIC, mesin, waktu mulai, dan estimasi.
- Update progres: menunggu bahan, persiapan, proses cetak, finishing, selesai produksi, tertahan, atau rework.
- Jika ada kendala, kirim catatan ke Admin/Desainer melalui timeline; jangan mengedit spesifikasi final secara diam-diam.
- Setelah selesai, serahkan item ke antrean QC.

#### D. Stok & QC — bahan, pemeriksaan, dan pengambilan

Sediakan satu workspace dengan tiga tab utama:

1. **Stok:** bahan masuk/keluar, stok tersedia, stok dipesan untuk SPK, stok minimum, satuan, supplier/vendor, dan penyesuaian stok.
2. **QC:** antrean hasil produksi, checklist per jenis produk, foto/catatan cacat jika ada, lulus/gagal, dan instruksi rework.
3. **Pengambilan:** daftar barang lulus QC dan siap diambil, status pemberitahuan pelanggan, tanggal pengambilan, petugas, dan bukti serah terima.

Tombol tindakan:

- `Lulus QC`
- `Tolak / Rework`
- `Siapkan Pengambilan`
- `Hubungi via WhatsApp`
- `Tandai Sudah Diberitahu`
- `Tandai Sudah Diambil`

Satu order dengan beberapa item harus mendukung status per item. Jangan menyatakan seluruh order siap diambil jika baru sebagian item yang lulus QC, kecuali pengguna memilih opsi pengambilan parsial.

#### E. Owner — kontrol bisnis

- Memantau seluruh alur dan pekerjaan yang tertahan.
- Mengelola pengguna, role, izin, status aktif/nonaktif, dan reset akses.
- Mengelola layanan, kategori, harga, biaya bahan, aturan DP, pajak/biaya tambahan, diskon, dan nomor dokumen.
- Memantau laporan penjualan, laba kotor estimasi, piutang, stok, produktivitas, waktu pengerjaan, rework, dan order terlambat.
- Membaca audit log dan riwayat perubahan penting.
- Mengelola backup, pengaturan, integrasi, dan status sistem.

---

## 3. Status pesanan dan aturan perpindahan

Pisahkan status **order/produksi** dari status **pembayaran**. Satu field status saja akan menimbulkan kebingungan ketika order sedang dicetak tetapi pembayaran masih memiliki sisa.

### 3.1 Status proses order

Gunakan status internal yang konsisten. Label tampilan boleh berbahasa Indonesia.

| Status key | Label | Penanggung jawab / makna |
|---|---|---|
| `DRAFT` | Draft Desain | Desainer sedang mengisi order |
| `SUBMITTED` | Diajukan ke Admin | SPK dikirim untuk review |
| `ADMIN_REVIEW` | Review Admin | Admin memeriksa order dan harga |
| `NEEDS_REVISION` | Perlu Revisi | Dikembalikan dengan alasan |
| `AWAITING_PAYMENT` | Menunggu Pembayaran | Nota diterbitkan |
| `PAYMENT_REVIEW` | Verifikasi Pembayaran | Bukti/transaksi sedang diperiksa |
| `DESIGN_FINAL_CHECK` | Final Check Desainer | Pembayaran sesuai aturan; file dan spesifikasi dicek |
| `READY_FOR_PRODUCTION` | Siap Produksi | Seluruh syarat produksi lulus |
| `IN_PRODUCTION` | Sedang Diproduksi | Pengerjaan sedang berlangsung |
| `PRODUCTION_HOLD` | Produksi Tertahan | Menunggu bahan/mesin/keputusan |
| `QC_PENDING` | Menunggu QC | Produksi selesai |
| `QC_REWORK` | Rework | QC menemukan masalah |
| `QC_PASSED` | Lulus QC | Hasil memenuhi standar |
| `READY_FOR_PICKUP` | Siap Diambil | Barang sudah dikemas dan siap diserahkan |
| `NOTIFIED_CUSTOMER` | Pelanggan Diberitahu | Pemberitahuan sudah dikonfirmasi terkirim oleh petugas/integrasi |
| `PARTIALLY_PICKED_UP` | Diambil Sebagian | Beberapa item sudah diserahkan |
| `COMPLETED` | Selesai | Semua item telah diserahkan |
| `CANCELLED` | Dibatalkan | Pembatalan dengan alasan dan otorisasi |

### 3.2 Status pembayaran terpisah

- `UNPAID`
- `DP_PARTIAL`
- `PAID`
- `REFUND_PENDING`
- `REFUNDED`
- `OVERDUE` (bisa dihitung dari jatuh tempo, bukan status proses order)

Aturan produksi dikonfigurasi Owner: default `PAID` wajib. Bila bisnis mengizinkan DP, Owner menetapkan persentase atau nominal minimum dan jenis order yang diperbolehkan. Jangan hard-code aturan DP.

### 3.3 Validasi transisi

- Semua perubahan status dilakukan melalui service/API terpusat, bukan update field langsung dari komponen UI.
- Setiap transisi memeriksa role, status asal, data wajib, dan aturan pembayaran.
- Simpan `from_status`, `to_status`, aktor, timestamp, alasan, dan metadata aman.
- Transisi yang tidak valid harus ditolak server dengan pesan yang bisa dipahami.
- Gunakan transaksi database untuk perubahan status dan penulisan event agar tidak terjadi status berubah tetapi histori gagal disimpan.
- Gunakan idempotency key atau perlindungan duplikasi pada submit SPK, pembayaran, dan perubahan status agar klik ganda tidak membuat transaksi/order ganda.
- Pembatalan, refund, dan koreksi pembayaran memerlukan alasan serta role yang berwenang.

---

## 4. Sistem pelanggan dan histori cetak

Buat **Customer Vault** yang sederhana, cepat dicari, dan terhubung langsung ke order.

### 4.1 Data pelanggan minimal

- Nama pelanggan.
- Nomor telepon/WhatsApp yang dinormalisasi ke format internasional, misalnya `+62...`.
- Nama usaha (opsional).
- Catatan pelanggan (opsional dan dibatasi).
- Tanggal dibuat dan terakhir diperbarui.
- Persetujuan/tujuan penggunaan data dan metadata sumber data bila diperlukan.

Hindari mengumpulkan informasi pribadi yang tidak diperlukan untuk pekerjaan percetakan.

### 4.2 Pencarian pelanggan cepat

- Satu kolom pencarian: nama atau nomor telepon.
- Debounce sekitar 250–350 ms; jangan mengirim request untuk setiap karakter secara langsung.
- Gunakan indeks database untuk kolom pencarian.
- Tampilkan hasil terbatas (misalnya 10–20 kandidat) dan sediakan pagination bila dibutuhkan.
- Cegah duplikasi pelanggan dengan peringatan nomor yang sama; jangan otomatis menggabungkan data tanpa konfirmasi.
- Sediakan tombol `Pelanggan Baru` jika hasil tidak ditemukan.
- Sediakan aksi `Gunakan Data Ini` untuk mengisi form order.

### 4.3 Histori cetak pelanggan

Saat membuka pelanggan, tampilkan histori:

- Kode order/SPK dan tanggal.
- Jenis cetakan/layanan.
- Ukuran dan satuan.
- Bahan/material.
- Jumlah dan finishing.
- Status order.
- Nilai transaksi hanya untuk role yang berwenang.
- File/proof terdahulu melalui akses file yang aman.
- Catatan revisi dan kualitas jika relevan.

Fitur yang disarankan: `Buat Order Serupa`. Fitur ini menyalin spesifikasi pekerjaan lama ke draft baru, tetapi tidak otomatis memakai file lama sebagai file final dan tidak otomatis menganggap pelanggan telah menyetujui desain lama.

### 4.4 Keamanan dan enkripsi data pelanggan

Targetnya ringan tanpa membuat pencarian menjadi lambat atau merusak data.

1. Semua koneksi memakai HTTPS/TLS.
2. Pastikan database/provider menggunakan encryption at rest dan backup terlindungi.
3. Jangan pernah menyimpan password, token, atau secret sebagai teks biasa.
4. Jangan menulis nama lengkap, nomor telepon, isi chat, atau bukti pembayaran ke log teknis/analytics.
5. Batasi akses data pelanggan berdasarkan kebutuhan role. Produksi cukup melihat detail kerja; tidak perlu melihat seluruh histori atau nilai transaksi.
6. Jika dibutuhkan enkripsi tingkat aplikasi untuk kolom pelanggan, gunakan library standar yang terawat (misalnya AES-256-GCM) dengan kunci di environment/secret manager, bukan di repository atau database.
7. Untuk pencarian data yang dienkripsi, gunakan blind index berbasis HMAC dengan secret terpisah dan mekanisme rotasi kunci yang dirancang sejak awal. Pahami bahwa pencarian fuzzy/substring dapat terbatas. Jangan membuat algoritma enkripsi sendiri.
8. Jika kebutuhan bisnis hanya pencarian internal dengan perlindungan standar database, TLS dan encryption-at-rest plus RBAC yang kuat lebih sederhana daripada mengenkripsi semua kolom dua kali.
9. Buat kebijakan retensi dan penghapusan/anonymisasi data sesuai kebutuhan operasional dan ketentuan privasi yang berlaku.
10. File pelanggan harus private; akses menggunakan authorization server dan signed URL berumur pendek, bukan URL publik permanen.

---

## 5. WhatsApp dan notifikasi pelanggan

Untuk versi awal, gunakan tombol yang membuka WhatsApp dengan pesan siap kirim.

Format link:

```text
https://wa.me/<nomor-format-internasional-tanpa-plus>?text=<pesan-yang-di-URL-encode>
```

Template contoh:

```text
Halo {nama_pelanggan}, pesanan cetak Anda dengan nomor {kode_order} sudah selesai dan telah melewati QC. Barang sudah siap diambil di {nama_toko}. Terima kasih.
```

Aturan penting:

- Nomor harus dinormalisasi dan divalidasi sebelum membuat link.
- Pesan mengambil data order dari server; jangan membiarkan placeholder tidak terganti.
- Tombol hanya membuka WhatsApp dan menyiapkan pesan. Jangan tandai `TERKIRIM` hanya karena link diklik.
- Setelah petugas mengirim pesan, sediakan `Tandai Sudah Diberitahu` untuk konfirmasi manual dan catat siapa serta kapan.
- Jika kelak memakai WhatsApp Business Platform/Cloud API resmi, simpan message ID, delivery status dari webhook, template, dan error. Jangan mengandalkan otomasi WhatsApp Web yang tidak resmi.
- Simpan log notifikasi minimal: order ID, tipe pesan, aktor, waktu, metode, dan status; hindari menyimpan isi pesan atau nomor lengkap di log yang tidak perlu.

Sediakan notifikasi in-app untuk perpindahan SPK: SPK baru, revisi, pembayaran dikonfirmasi, siap produksi, produksi tertahan, QC gagal/lulus, siap diambil, dan order terlambat.

---

## 6. Rekomendasi tools INTORMA

Tools ini adalah ide fitur. Prioritaskan yang membantu proses percetakan sehari-hari. Semua tools kreatif di bagian ini hanya Owner dan Desainer.

### 6.1 Studio Desain — Owner + Desainer

- Workspace file desain dengan folder per pelanggan/order.
- Preview file gambar/PDF tanpa perlu mengunduh semuanya.
- Versi file: draft, proof, revisi, final produksi.
- Catatan revisi yang terhubung ke order.
- Template ukuran populer untuk spanduk, stiker, poster, undangan, dan media lain.
- Kalkulator ukuran fisik, pixel, DPI/PPI, bleed, safe area, dan skala desain.
- Konversi satuan mm, cm, meter, pixel, inci.
- Pemeriksaan resolusi gambar sebelum produksi.
- Pemeriksaan dimensi file terhadap ukuran SPK.
- Peringatan mode/warna yang perlu dikonfirmasi sebelum cetak (jangan menjanjikan hasil warna identik tanpa color-management dan proof).
- Export proof pelanggan dengan watermark/label preview bila diperlukan.
- Checklist final file sebelum tombol `Siap Produksi` aktif.

### 6.2 Alat Stiker — Owner + Desainer

- Pengaturan ukuran stiker dan jarak antar objek.
- Layout/nesting untuk menghemat material.
- Pengaturan bleed dan cutline.
- Kalkulator kebutuhan bahan per lembar/roll.
- Duplikasi desain dan susun banyak desain dalam satu lembar.
- Preview hasil layout sebelum ekspor.

### 6.3 Alat Gambar — Owner + Desainer

- Resize dan crop.
- Background removal jika tersedia layanan yang sesuai.
- Konversi PNG/JPG/WebP/PDF sesuai kebutuhan.
- Kompresi gambar dengan pengaturan kualitas.
- Preview transparansi.
- Batch process untuk banyak file.
- Image upscaling hanya sebagai opsi; beri label bahwa hasil AI tidak menjamin detail asli kembali.

### 6.4 QR & Barcode — Owner + Desainer

- Generator QR untuk URL, kontak, Wi-Fi, dan teks.
- Generator barcode sesuai format yang didukung.
- Pengaturan ukuran dan margin.
- Ekspor SVG/PNG resolusi tinggi.
- Validasi hasil sebelum dipakai pada materi cetak.

### 6.5 Lab Fisika Cetak — Owner + Desainer

- Kalkulator estimasi pemakaian bahan berdasarkan ukuran dan jumlah.
- Kalkulator luas cetak, jumlah panel, dan perkiraan waste.
- Estimasi biaya bahan dan jasa berdasarkan master harga Owner.
- Kalkulator harga jual dan margin estimasi.
- Estimasi waktu produksi per mesin/jenis pekerjaan.
- Peringatan jika ukuran melebihi lebar mesin atau stok bahan tidak mencukupi.

### 6.6 Tools operasional yang bukan tools kreatif

Fitur ini tersedia sesuai izin divisi, bukan diberikan ke semua orang:

- Papan SPK dan antrean kerja.
- Kalender deadline dan kapasitas mesin.
- Checklist per jenis pekerjaan.
- Catatan serah terima antar divisi.
- Papan stok minimum dan permintaan pengadaan.
- QC checklist per kategori produk.
- Scan QR kode SPK untuk membuka ringkasan pekerjaan (dengan autentikasi).
- Command search untuk mencari order, pelanggan, dan pekerjaan sesuai izin.
- Ekspor laporan sesuai role.

---

## 7. Model data yang disarankan

**Jangan langsung membuat ulang semua tabel.** Agent harus memeriksa schema yang sudah ada, memetakan tabel/field yang ekuivalen, dan membuat migration tambahan yang aman.

Entitas inti yang perlu tersedia:

| Entitas | Isi penting |
|---|---|
| `users` | Akun login, identitas minimum, status aktif |
| `roles` | Role key dan nama role |
| `user_roles` | Relasi pengguna ke role, dapat lebih dari satu role |
| `permissions` | Kumpulan izin granular |
| `role_permissions` | Izin per role |
| `customers` | Nama, nomor ternormalisasi, catatan yang dibatasi |
| `orders` | Header order, customer, kode, tenggat, total, status proses |
| `order_items` | Item pekerjaan, spesifikasi dan status per item |
| `spk` | Nomor SPK, order, versi spesifikasi, PIC, tanggal |
| `spk_files` | File, jenis file, versi, storage key, ukuran, checksum |
| `invoices` | Nomor nota, subtotal, diskon, total, due date |
| `payments` | Nominal, metode, referensi, bukti private, verifier, waktu |
| `production_jobs` | Antrian, mesin, PIC, mulai/selesai, progres, kendala |
| `inventory_items` | Master bahan, satuan, stok minimum |
| `inventory_movements` | Stok masuk/keluar/penyesuaian dan referensi order |
| `inventory_reservations` | Alokasi bahan untuk SPK tertentu |
| `qc_inspections` | Checklist, hasil, pemeriksa, catatan, bukti |
| `pickups` | Persiapan, pemberitahuan, waktu dan petugas serah terima |
| `order_events` | Timeline perubahan status dan aktivitas order |
| `notifications` | Notifikasi in-app per pengguna |
| `audit_logs` | Jejak tindakan sensitif dan administrasi |
| `service_catalog` | Jenis layanan, spesifikasi default, harga dasar |
| `machine_resources` | Mesin, kapasitas dan batas ukuran (jika diperlukan) |

### 7.1 Aturan schema

- Gunakan primary key stabil (UUID atau standar proyek yang sudah ada) dan foreign key.
- Nomor order, SPK, dan invoice harus unik serta dibuat aman terhadap request bersamaan.
- Simpan timestamp dalam UTC; tampilkan sesuai zona waktu aplikasi `Asia/Jakarta` atau zona toko yang dikonfigurasi Owner.
- Simpan ukuran beserta unitnya. Jangan menganggap semua ukuran centimeter.
- Simpan uang sebagai integer satuan terkecil (misalnya rupiah integer), jangan `float`.
- Simpan harga/spesifikasi snapshot di order item/SPK agar perubahan master harga tidak mengubah histori order lama.
- Tambahkan index pada kode order/SPK, customer phone search index, status, due date, created_at, dan foreign keys yang sering dipakai.
- Gunakan pagination; jangan mengambil semua histori pelanggan atau semua order dalam satu request.
- File biner besar disimpan di object storage/private file storage, bukan sebagai base64 di tabel database.
- Database menyimpan metadata file dan storage key, bukan isi file besar.
- Buat constraint untuk mencegah quantity negatif, nominal pembayaran tidak valid, dan relasi yang tidak konsisten.

---

## 8. UI/UX per workspace

Gunakan design system INTORMA yang sudah ada. Jangan membuat lima aplikasi visual yang berbeda; buat satu shell UI dengan dashboard, sidebar, header, dan komponen yang konsisten. Menu dan isi dashboard berganti sesuai role.

### 8.1 Workspace selector

- Kartu role dengan nama, ikon, deskripsi singkat, dan jumlah tugas tertunda bila aman ditampilkan.
- Hanya role yang dimiliki akun yang dapat dipilih.
- Tampilkan akun aktif dan tombol keluar.
- Jika role tidak dimiliki, jangan tampilkan sebagai opsi yang bisa diklik.

### 8.2 Dashboard tiap divisi

**Owner**
- Ringkasan order aktif, omzet terkonfirmasi, piutang, order terlambat, stok menipis, rework, dan kapasitas produksi.
- Grafik/laporan dimuat terpisah dan hanya saat dibuka.
- Aktivitas penting dan alert sistem.

**Admin**
- SPK baru menunggu review.
- Invoice menunggu dibuat.
- Pembayaran menunggu verifikasi.
- Piutang dan jatuh tempo.
- Order yang dikembalikan Desainer.

**Desainer**
- Draft sendiri.
- SPK perlu dilengkapi.
- SPK perlu revisi.
- Pembayaran terkonfirmasi yang menunggu final check.
- Order siap dikirim ke Produksi.
- Tombol cepat membuka Studio Desain.

**Produksi**
- Antrean siap produksi.
- Sedang dikerjakan.
- Deadline terdekat.
- Pekerjaan tertahan.
- Pekerjaan selesai menunggu QC.

**Stok & QC**
- Stok menipis.
- Bahan yang perlu disiapkan.
- Hasil menunggu QC.
- QC gagal/rework.
- Barang siap diambil.
- Pengambilan hari ini dan belum diberitahu.

### 8.3 Desain interaksi

- Tabel harus memiliki search, filter, sorting, dan pagination.
- Mobile: gunakan card/list ringkas dan detail drawer; jangan memaksa tabel desktop melebar.
- Gunakan badge status yang konsisten.
- Setiap order punya satu halaman detail dengan tab: Ringkasan, SPK, File, Pembayaran, Produksi, QC, Histori.
- Tampilkan timeline aktivitas yang jelas: siapa melakukan apa dan kapan.
- Tombol berisiko (hapus, batal, refund, koreksi stok) wajib konfirmasi dan alasan.
- Tampilkan skeleton/loading state yang menjaga layout stabil.
- Hindari animasi berat di dashboard kerja; prioritaskan feedback cepat.

---

## 9. Keamanan teknis — wajib sebelum go-live

1. Implementasikan `requireAuth()` dan `requirePermission()` atau mekanisme setara pada setiap server endpoint/action.
2. Semua API membaca role dari sesi/token terverifikasi dan database; jangan percaya `role` dari body, query, localStorage, atau hidden input.
3. Terapkan default deny: izin yang tidak tercantum berarti ditolak.
4. Proteksi seluruh route halaman dan API; jangan hanya menyembunyikan sidebar.
5. Validasi semua input di server: tipe file, ukuran file, mime type, nominal, ukuran cetak, role, relasi pelanggan, dan status.
6. Batasi ukuran file dan periksa file upload; jangan percaya ekstensi file saja.
7. Gunakan signed URL privat dan waktu kedaluwarsa pendek untuk file sensitif.
8. Secret/connection string hanya di environment server, tidak pernah di client bundle atau repository.
9. Rate limit login, pencarian sensitif, upload, dan tindakan penting.
10. Terapkan cookie/session yang aman sesuai framework: HttpOnly, Secure, SameSite, expiry, dan rotasi sesi.
11. Audit perubahan role, pembayaran, invoice, refund, stok, pembatalan, dan perubahan status.
12. Jangan menampilkan stack trace, query database, atau secret kepada pengguna.
13. Uji akses dengan akun setiap role dan uji juga akses langsung ke URL/API.
14. Sediakan proses nonaktifkan akun dan cabut sesi.
15. Jangan menggunakan password yang pernah ditulis di chat, source code, dokumentasi publik, atau seed production.

---

## 10. Mengapa aplikasi terasa lambat dan cara mengatasinya

Jangan menebak penyebab tunggal. Ukur dahulu karena lambat bisa berasal dari frontend, jaringan, backend, database, cold start, file, atau proses render.

### 10.1 Audit awal — wajib dilakukan agent sebelum refactor

Buat laporan `docs/performance-audit.md` berisi:

- Framework, versi, package manager, versi runtime, dan build command yang sebenarnya.
- Daftar route dan komponen paling besar.
- Ukuran initial JavaScript bundle dan chunk per route.
- Daftar dependency berat dan alasan pemakaiannya.
- Jumlah request pada first load dan ukuran transfer.
- Waktu TTFB, FCP, LCP, INP, CLS (jika data tersedia).
- Waktu API: p50/p95 dan endpoint paling lambat.
- Query database lambat, jumlah query per halaman, dan indikasi N+1.
- Ukuran gambar/file yang dimuat pada dashboard.
- Error runtime, timeout, retry berulang, dan cold start yang terlihat.
- Perbandingan mobile dan desktop.
- Temuan berdasarkan bukti, bukan dugaan.

### 10.2 Optimasi frontend

- Pecah bundle per route/divisi. Jangan import semua tools kreatif ke dashboard utama.
- Terapkan lazy/dynamic import untuk editor gambar, PDF preview, chart, QR, dan library berat. Tools baru diunduh ketika pengguna benar-benar membuka tools.
- Jangan mount semua halaman divisi sekaligus dalam satu halaman dan sekadar menyembunyikannya dengan CSS.
- Kurangi dependency yang tumpang tindih; hapus paket yang tidak dipakai setelah diverifikasi.
- Gunakan gambar WebP/AVIF/responsive size; thumbnail untuk daftar, full preview hanya ketika detail dibuka.
- Lazy-load gambar di luar viewport.
- Hindari base64 untuk gambar besar.
- Gunakan font WOFF2 yang dibutuhkan saja; jangan memuat banyak keluarga/berat font tanpa alasan.
- Virtualisasi daftar yang sangat panjang dan gunakan pagination server-side.
- Debounce pencarian dan batalkan request lama bila query baru datang.
- Hindari polling terlalu sering; gunakan refresh terarah atau realtime hanya jika dibutuhkan dan sesuai infrastruktur yang sudah dimiliki.
- Jangan menjalankan proses manipulasi gambar besar pada main thread. Gunakan Web Worker/OffscreenCanvas bila cocok dan sesuai browser target.
- Chart dan modul laporan hanya dimuat pada halaman laporan/Owner.
- Hindari global state besar yang menyebabkan seluruh dashboard render ulang setiap kali satu field berubah.

### 10.3 Optimasi backend dan database

- Gunakan connection pooler yang direkomendasikan provider database dan pastikan konfigurasi cocok untuk deployment serverless.
- Periksa query menggunakan `EXPLAIN ANALYZE` pada lingkungan aman; optimalkan query yang terbukti lambat.
- Ambil field yang diperlukan saja; hindari `SELECT *` untuk list.
- Hentikan pola N+1 query; gunakan join/select terencana atau batch query.
- Tambahkan index berdasarkan query nyata, jangan membuat index secara membabi buta.
- Pisahkan endpoint dashboard per kebutuhan role; jangan kirim semua order, pelanggan, dan histori ke setiap dashboard.
- Batasi hasil list, gunakan pagination/cursor.
- Simpan file besar di object storage dan kirim direct upload signed URL bila stack mendukung.
- Hindari pemrosesan PDF/gambar berat di serverless request utama.
- Gunakan cache untuk katalog layanan dan konfigurasi yang jarang berubah; jangan cache data privat lintas pengguna atau status order yang harus selalu akurat.
- Hindari mengembalikan data pelanggan lengkap jika hanya diperlukan nama singkat dan kode order.
- Pastikan transaksi database pendek dan atomik untuk pembayaran, perubahan status, serta pergerakan stok.

### 10.4 Optimasi Vercel

- Periksa build output, function size, runtime logs, dan route yang paling lambat.
- Aktifkan/cek Vercel Speed Insights jika project mendukung dan akses tersedia.
- Bandingkan pengukuran real-user dengan Lighthouse lab test; keduanya memiliki tujuan berbeda.
- Gunakan cache/CDN untuk aset statis dan halaman publik yang aman dicache.
- Jangan cache halaman admin/customer yang berisi data privat secara publik.
- Periksa apakah fungsi sering cold start atau menunggu database eksternal.
- Jangan memindahkan semua endpoint ke Edge Runtime secara otomatis; pastikan driver database/library yang digunakan mendukungnya.

### 10.5 Target penerimaan performa

Ukur pada p75, pisahkan mobile dan desktop. Target umum Core Web Vitals:

- LCP: ≤ 2,5 detik.
- INP: ≤ 200 ms.
- CLS: ≤ 0,1.

Target operasional tambahan untuk diuji pada perangkat/jaringan realistis:

- Dashboard menampilkan kerangka dan konten utama lebih dahulu, tidak menunggu seluruh tools selesai dimuat.
- Navigasi antar workspace tidak mengunduh ulang semua aset besar.
- Pencarian pelanggan menampilkan hasil relevan tanpa memuat seluruh tabel pelanggan.
- Perubahan status memberi feedback segera, lalu menampilkan hasil server yang otoritatif.
- Tidak ada request berulang tanpa batas ketika pengguna diam.

Jangan mengklaim aplikasi sudah cepat sebelum mengukur setelah deploy dan membandingkannya dengan baseline.

---

## 11. Rencana implementasi bertahap

### Phase 0 — Audit dan peta sistem

- Baca repository, `package.json`, lockfile, schema database, migrations, auth, middleware, API routes, dan deployment config.
- Petakan seluruh route admin dan fitur yang sudah ada.
- Buat `docs/current-system-map.md`.
- Buat `docs/role-permission-matrix.md`.
- Buat `docs/performance-audit.md`.
- Catat tabel/fitur yang bisa dipakai ulang.
- Jangan melakukan perubahan schema besar pada fase ini.

**Exit criteria:** agent dapat menjelaskan stack dan alur saat ini, sumber lambat berdasarkan bukti, route yang perlu diproteksi, dan fitur existing yang dipertahankan.

### Phase 1 — RBAC dan workspace selector

- Buat/rapikan membership role dan permission.
- Buat workspace selector sesuai role yang dimiliki.
- Pasang server guard pada halaman dan API.
- Pisahkan shell/dashboard per role.
- Batasi seluruh tools kreatif hanya untuk Owner dan Desainer.
- Uji akses langsung URL dan request API untuk semua role.

**Exit criteria:** kelima role hanya bisa mengakses modul yang diizinkan; tidak ada kebocoran lewat endpoint.

### Phase 2 — SPK dan workflow inti

- Audit lalu rapikan order, order item, SPK, invoice, dan payment.
- Implementasikan state machine/transisi terpusat.
- Buat antrean SPK Admin.
- Buat alur verifikasi pembayaran oleh Admin.
- Kembalikan pesanan ke Desainer untuk final check.
- Aktifkan antrean Produksi hanya untuk SPK siap produksi.
- Catat event dan timeline di setiap transisi.

**Exit criteria:** satu pesanan uji dapat melalui draft → Admin → invoice → pembayaran → Desainer → produksi tanpa edit database manual.

### Phase 3 — Produksi, stok, QC, pengambilan

- Buat papan produksi dan checklist.
- Hubungkan reservasi stok dengan SPK.
- Buat mutasi stok yang dapat diaudit.
- Buat QC pass/fail/rework.
- Buat daftar barang siap diambil.
- Implementasikan penyerahan parsial jika order berisi beberapa item.

**Exit criteria:** pekerjaan dapat ditelusuri dari SPK hingga barang diserahkan, dan stok tidak berubah tanpa mutasi yang tercatat.

### Phase 4 — Customer Vault dan WhatsApp

- Buat pencarian pelanggan cepat.
- Hubungkan histori seluruh order ke profil pelanggan.
- Buat fitur order serupa.
- Tambahkan tombol WhatsApp prefilled.
- Tambahkan status pemberitahuan manual yang jujur.
- Terapkan kontrol akses dan minimisasi data pribadi.

**Exit criteria:** pelanggan lama bisa ditemukan berdasarkan nama/nomor dan histori cetak dapat dilihat oleh role yang berhak.

### Phase 5 — Tools desain dan otomasi

- Audit tools existing dan petakan ulang ke menu Desainer/Owner.
- Perbaiki integrasi tools dengan SPK dan file versioning.
- Prioritaskan kalkulator dan preflight yang paling sering dipakai.
- Tambahkan batch/image processing secara lazy-loaded.
- Tambahkan notifikasi in-app dan automasi status yang deterministik.

**Exit criteria:** tools hanya dapat dibuka Owner/Desainer, dan hasil final bisa dilampirkan pada SPK tanpa duplikasi file/record.

### Phase 6 — Optimasi, keamanan, dan go-live

- Lakukan audit performa before/after.
- Jalankan test RBAC, workflow, database, dan upload.
- Uji skenario pembayaran ganda, submit ganda, QC gagal, pengambilan parsial, dan pembatalan.
- Uji mobile dan desktop.
- Pastikan backup dan restore procedure.
- Buat changelog dan dokumentasi admin.

**Exit criteria:** semua checklist QA pada bagian 12 lulus dan tidak ada regresi fitur utama.

---

## 12. Checklist pengujian wajib

### Role dan akses

- [ ] Owner dapat masuk ke semua workspace dan tools.
- [ ] Admin tidak dapat membuka Studio Desain, Alat Stiker, Alat Gambar, dan tools kreatif lainnya.
- [ ] Desainer dapat membuka tools kreatif dan hanya data operasional yang diperlukan.
- [ ] Produksi tidak dapat mengubah invoice/pembayaran atau mengakses tools kreatif.
- [ ] Stok & QC tidak dapat mengubah invoice/pembayaran atau mengakses tools kreatif.
- [ ] Mengetik URL terlarang secara langsung tetap ditolak.
- [ ] Memanggil endpoint secara langsung dengan role salah tetap ditolak.
- [ ] Akun multi-role hanya dapat berpindah ke role yang benar-benar dimilikinya.
- [ ] Akun nonaktif tidak dapat memakai sesi lama.

### Workflow SPK

- [ ] Draft dapat disimpan tanpa membuat invoice.
- [ ] SPK yang belum lengkap tidak dapat dikirim.
- [ ] Admin dapat meminta revisi dengan alasan.
- [ ] Invoice memiliki nomor unik.
- [ ] Pembayaran ganda tidak tercatat dua kali.
- [ ] Order belum memenuhi aturan pembayaran tidak dapat masuk produksi.
- [ ] Setelah pembayaran dikonfirmasi, order kembali ke final check Desainer.
- [ ] Desainer tidak dapat mengubah status pembayaran.
- [ ] Produksi hanya menerima order siap produksi.
- [ ] QC gagal menghasilkan tugas rework yang bisa ditelusuri.
- [ ] QC lulus memindahkan item ke daftar siap diambil.
- [ ] Pengambilan parsial dan final tercatat dengan benar.

### Customer Vault

- [ ] Pencarian nama dan nomor telepon berfungsi.
- [ ] Nomor yang sama memberi peringatan duplikasi.
- [ ] Histori pelanggan tidak menampilkan data sensitif ke role yang tidak berhak.
- [ ] Order serupa membuat draft baru dan tidak mengubah histori lama.
- [ ] Nomor telepon tidak bocor ke log teknis.

### WhatsApp

- [ ] Link menggunakan nomor dengan format benar.
- [ ] Template pesan mengisi nama dan kode order dengan benar.
- [ ] Klik tombol tidak otomatis mengklaim pesan sudah terkirim.
- [ ] Konfirmasi manual mencatat aktor dan timestamp.

### Performa dan stabilitas

- [ ] Baseline dan hasil optimasi dicatat.
- [ ] Bundle tools tidak ikut termuat pada dashboard role yang tidak berhak.
- [ ] List memakai pagination.
- [ ] Dashboard tidak menarik data lintas divisi tanpa kebutuhan.
- [ ] Tidak ada error console/runtime utama.
- [ ] Tidak ada query N+1 yang belum ditangani pada halaman inti.
- [ ] Upload file gagal dengan pesan jelas saat format/ukuran tidak valid.
- [ ] Layout tetap stabil saat loading.
- [ ] Mobile dan desktop lolos uji alur order.

---

## 13. Instruksi kerja untuk AI coding agent

Laksanakan dengan aturan berikut:

1. Mulai dari Phase 0. Jangan langsung menulis ulang `/admin` atau database.
2. Periksa fitur yang sudah ada dan gunakan ulang komponen/endpoint/schema yang masih benar.
3. Sebelum migration, buat ringkasan perubahan schema, dampak data lama, rencana rollback, dan backup.
4. Buat perubahan kecil per phase; jangan menggabungkan semua fitur besar dalam satu deploy.
5. Jalankan typecheck, lint, unit test, integration test, dan production build sesuai script repository setelah setiap fase.
6. Buat test untuk izin server, bukan hanya test tampilan menu.
7. Jangan mengganti framework, auth provider, database provider, atau design system tanpa alasan teknis kuat dan laporan dampak.
8. Jangan menambah dependency berat bila fitur dapat dibuat dengan stack yang tersedia.
9. Jangan memasukkan password/secret nyata ke file, commit, dokumentasi, fixture, atau output log.
10. Gunakan data dummy pada test dan jangan mengubah data pelanggan/order produksi saat eksperimen.
11. Deploy perubahan besar ke preview terlebih dahulu. Minta pemeriksaan Owner sebelum migration/destructive action di production.
12. Setelah setiap phase, laporkan: file yang diubah, schema/migration, fitur yang selesai, hasil test, risiko yang tersisa, dan langkah rollback.
13. Jangan mengklaim phase selesai jika test akses langsung/API dan test alur terkait belum lulus.

### Format laporan akhir tiap phase

```text
PHASE:
STATUS: COMPLETE / PARTIAL / BLOCKED
RINGKASAN:
FITUR:
FILE YANG DIUBAH:
DATABASE / MIGRATION:
SECURITY TEST:
WORKFLOW TEST:
PERFORMANCE BEFORE/AFTER:
RISIKO / TODO:
ROLLBACK:
```

---

## 14. Prioritas paling penting

Urutan paling aman dan berdampak besar:

1. **Pisahkan role dan akses tools** terlebih dahulu. Ini memperbaiki masalah semua divisi bisa melihat/mengakses semua menu.
2. **Pastikan alur SPK, nota, pembayaran, dan final check** menjadi satu workflow yang benar.
3. **Bangun Produksi → QC → Pengambilan** agar pekerjaan dapat dilacak dan tidak berhenti di status “selesai” yang ambigu.
4. **Bangun Customer Vault dan histori** supaya input pelanggan berulang menjadi cepat.
5. **Optimalkan performa berdasarkan hasil audit**, terutama pemisahan bundle tools dan query per divisi.
6. **Tambahkan tools kreatif/otomasi lanjutan** setelah fondasi operasional stabil.

Hasil akhir yang diharapkan: ketika satu pekerjaan dibuat oleh Desainer, Admin menerima SPK dan mengurus nota/pembayaran, Desainer menyelesaikan final check, Produksi mengerjakan, Stok & QC memeriksa serta menyiapkan pengambilan, lalu pelanggan diberi kabar. Semua pihak melihat progres yang sama sesuai hak akses dan seluruh histori order tetap tersimpan.

---

## 15. Referensi teknis

Gunakan dokumentasi resmi yang sesuai dengan stack aktual project:

- Vercel Speed Insights: https://vercel.com/docs/speed-insights
- Vercel Speed Insights metrics: https://vercel.com/docs/speed-insights/metrics
- Next.js lazy loading (gunakan hanya jika project memang memakai Next.js): https://nextjs.org/docs/app/guides/lazy-loading
- Core Web Vitals thresholds: https://web.dev/articles/vitals

Dokumentasi ini bukan perintah untuk mengganti framework. Terapkan pola optimasi yang sesuai dengan framework dan arsitektur yang ditemukan pada Phase 0.
