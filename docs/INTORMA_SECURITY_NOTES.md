# INTORMA — Security Notes

Dokumen ini mencatat batas keamanan aktual dan aturan untuk fitur percakapan/notifikasi. Tidak ada klaim bahwa sistem sudah bebas dari semua risiko.

## Model identitas saat ini

### Admin

- Bearer token HMAC dengan expiry 7 hari dan signature `ADMIN_SECRET`.
- Token disimpan di `sessionStorage`.
- `verifyAdminHeader` memverifikasi signature dan expiry.
- Actor admin dapat dipakai untuk audit dan scoping notifikasi.

### Pelanggan

- Portal memakai nomor WhatsApp; server mengembalikan profil dan pesanan.
- Endpoint privat memakai `x-customer-wa` dan memeriksa kepemilikan resource.
- **Tidak ada OTP, cookie sesi, atau token pelanggan bertanda tangan.**

Implikasi: siapa pun yang mengetahui nomor WA dapat mengirim header tersebut. Ini adalah kelemahan yang sudah ada sebelum pekerjaan ini. Fitur baru tidak boleh menganggap header itu sebagai autentikasi kuat.

## Aturan wajib untuk chat dan notifikasi

1. **Server-side authorization**
   - Setiap conversation harus diverifikasi terhadap pemanggil.
   - Pelanggan hanya boleh mengakses conversation dengan `customer_wa` yang cocok setelah normalisasi.
   - Admin hanya boleh mengakses setelah token valid.
   - Jangan menerima `customer_wa`, `sender`, `role`, atau `member_id` dari body sebagai bukti identitas.

2. **IDOR**
   - Semua lookup `:id` harus disertai filter kepemilikan.
   - Jangan membedakan “tidak ada” dan “bukan milik Anda” dengan data sensitif; gunakan 404/403 yang konsisten.
   - Listing tidak boleh membocorkan nama/isi percakapan pelanggan lain.

3. **Input validation**
   - Body pesan: trim, normalisasi newline, batas panjang (mulai 2.000 karakter), tolak kosong.
   - `clientMessageId`: UUID/format terbatas; idempotensi unik per conversation.
   - Cursor: opaque/angka tervalidasi; limit dibatasi (mis. 1–50).
   - Tolak HTML/script; render sebagai teks, bukan `dangerouslySetInnerHTML`.

4. **Rate limit**
   - Gunakan limiter existing untuk endpoint tulis.
   - Batasi pembuatan percakapan dan pengiriman pesan.
   - Jangan membuat endpoint yang dapat dipakai untuk spam push/email.

5. **Push**
   - Endpoint subscription hanya untuk pengguna terverifikasi.
   - Jangan pernah mengirim isi pesan lengkap di payload push; gunakan cuplikan pendek.
   - Hapus endpoint 404/410; jangan retry tanpa batas.
   - Kegagalan push tidak boleh menggagalkan penyimpanan pesan.

6. **Data minimization**
   - Simpan snapshot nama pelanggan, bukan salinan seluruh profil.
   - Log audit tidak memuat body pesan.
   - Jangan menaruh token/session di URL.

7. **SQL**
   - Semua nilai memakai parameter query.
   - Kolom/limit/cursor yang dinamis harus di-whitelist, bukan diinterpolasi dari input.
   - Kode baru tidak menambah `any`; gunakan tipe record eksplisit.

8. **XSS**
   - React escapes text by default; jangan memakai `innerHTML` untuk pesan.
   - Attachment/link eksternal harus divalidasi `http(s)` dan dirender dengan `rel="noopener noreferrer"`.

9. **CSRF**
   - API memakai bearer header, bukan cookie, sehingga CSRF classik tidak berlaku.
   - Bila kelak memakai cookie sesi, wajib SameSite + CSRF token.

10. **PII**
    - Nomor WA dan isi chat adalah data pribadi.
    - Jangan mengekspos nomor lengkap di UI publik.
    - Batasi retensi dan akses admin sesuai kebutuhan operasional.

## Batas yang belum diselesaikan

- Verifikasi kepemilikan nomor WA (OTP) belum ada.
- Belum ada enkripsi at-rest khusus untuk isi chat di luar enkripsi database penyedia.
- Belum ada scanning attachment karena attachment chat belum diimplementasikan.
- CSP Helmet dinonaktifkan; perubahan CSP harus melalui pengujian menyeluruh.
- Realtime Ably belum dikonfigurasi; tidak ada klaim enkripsi end-to-end.

## Checklist review sebelum rilis

- [ ] Dua pelanggan berbeda tidak dapat saling membaca percakapan.
- [ ] Pelanggan tidak dapat mengubah `sender` menjadi admin.
- [ ] Admin tanpa token ditolak pada semua route chat/notifikasi.
- [ ] Percobaan ID acak menghasilkan 404/403 tanpa data.
- [ ] Pesan kosong/oversize/dengan HTML ditolak atau di-escape.
- [ ] Idempotency key mencegah duplikat saat retry.
- [ ] Unread count hanya menghitung pesan yang ditujukan ke pemanggil.
- [ ] Push tidak membocorkan isi panjang dan endpoint mati dibersihkan.
- [ ] `npm run lint`, `npm test`, `npm run build` lulus.
