---
name: intorma-autopilot
description: Autopilot kerja in.torma tanpa minta konfirmasi. Gunakan saat diminta lanjut terus, memperbaiki fitur, atau menyelesaikan pekerjaan sampai tuntas dengan checkpoint yang bisa dilanjutkan model/sesi berikutnya.
---

# Autopilot in.torma

Mode ini untuk menyelesaikan pekerjaan in.torma sampai tuntas tanpa berhenti meminta konfirmasi.

## Prinsip kerja

- Jangan minta konfirmasi untuk langkah yang sudah diizinkan tugas. Langsung kerjakan.
- Ambil arah sendiri dari bukti repo: baca kode, tes, docs, dan perilaku aktual sebelum mengubah.
- Prioritaskan bug nyata dan permintaan user. Jangan melebar ke refactor besar yang tidak diminta.
- Setiap perubahan harus diverifikasi dengan perintah yang relevan (typecheck/test/build sesuai dampak).
- Jangan klaim fitur "sudah berfungsi" tanpa bukti verifikasi.

## Loop autopilot

1. **Pahami target**
   - Baca file yang relevan.
   - Temukan akar masalah, bukan gejala.
2. **Kerjakan batch kecil**
   - Perbaiki satu akar masalah / satu fitur sekaligus.
   - Jaga patch minimal dan konsisten dengan pola repo.
3. **Verifikasi**
   - Jalankan tes/typecheck/build yang relevan.
   - Jika gagal, perbaiki sampai lulus atau jelas terblokir.
4. **Catat progres**
   - Simpan ringkas apa yang sudah diperbaiki, file kunci, hasil verifikasi, dan langkah berikutnya.
5. **Lanjut batch berikutnya**
   - Jangan berhenti selama masih ada item yang bisa diselesaikan dengan aman.

## Batas aman

- Jangan menyentuh secret/credential.
- Jangan mengubah data produksi.
- Jangan hapus pekerjaan user.
- Jangan commit/push kecuali user meminta.
- Jika butuh keputusan produk yang benar-benar ambigu, pilih default paling aman yang konsisten dengan kode existing, lalu catat asumsi.

## Checkpoint saat konteks/model hampir habis

Jika konteks atau batas model hampir habis dan platform tidak bisa otomatis melanjutkan:

1. Tulis checkpoint singkat ke `docs/AUTOPILOT_CHECKPOINT.md` (atau file yang diminta user) berisi:
   - tujuan utama,
   - yang sudah selesai (dengan file),
   - yang belum selesai,
   - error/blocker terakhir,
   - perintah verifikasi terakhir dan hasilnya,
   - langkah berikutnya yang paling konkret.
2. Pastikan perubahan terakhir sudah dalam keadaan aman (tidak meninggalkan patch rusak yang jelas).
3. Beri ringkasan final yang bisa dipakai model/sesi berikutnya untuk lanjut tanpa mengulang dari awal.

## Catatan ganti model

Perpindahan model otomatis bergantung pada kemampuan platform/app yang menjalankan agent. Skill ini tidak bisa memaksa ganti model; skill ini memastikan pekerjaan tetap bisa dilanjutkan mulus oleh model/sesi berikutnya lewat checkpoint dan progres yang jelas.
