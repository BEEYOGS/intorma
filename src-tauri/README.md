# in.torma native (Tauri 2 + Rust)

Cangkang aplikasi native untuk in.torma. WebView memuat situs produksi
`https://in-torma.vercel.app`; seluruh backend (Neon, Midtrans, WhatsApp,
Google Drive) tetap di server yang sama, jadi tidak ada secret yang dibundel
ke dalam aplikasi.

## Perintah

```bash
npm run native:dev     # tauri dev: menjalankan `npm run dev` (port 3000) lalu membuka jendela
npm run native:test    # cargo test: uji kebijakan URL Rust
npm run native:check   # cargo check
npm run native:build   # build rilis + installer platform (Windows: MSI + NSIS)
```

Prasyarat build desktop: Rust stable, WebView2 (sudah ada di Windows 11), dan
Visual Studio Build Tools (C++). Di mesin pengembangan ini `cargo`/`rustc`
berada di `%USERPROFILE%\.cargo\bin` (tambahkan ke PATH shell bila perlu).

Hasil build Windows:

- `src-tauri/target/release/intorma.exe`
- `src-tauri/target/release/bundle/msi/in.torma_1.0.0_x64_en-US.msi`
- `src-tauri/target/release/bundle/nsis/in.torma_1.0.0_x64-setup.exe`

## Perilaku jendela (Rust)

- Jendela `main` dibuat di `src/lib.rs` (bukan dari konfigurasi) dengan ukuran
  awal 1280x820, minimum 360x600, tema gelap, latar `#09090b`.
- `src/policy.rs` menentukan kebijakan navigasi:
  - origin yang sama dengan URL aplikasi tetap di dalam WebView;
  - tautan `http`/`https`/`mailto`/`tel` ke origin lain dibuka di browser/aplikasi
    sistem, bukan di dalam aplikasi;
  - `window.open`/`target="_blank"` tidak pernah membuat jendela WebView baru;
    tautan yang sah diserahkan ke browser sistem;
  - skema lain (`file:`, `javascript:`, `data:`, `blob:`, `ftp:`) diblokir.
- `INTORMA_NATIVE_URL` dapat menimpa URL aplikasi untuk staging/uji lokal.
  Nilainya wajib `https://...` atau `http://localhost`/`127.0.0.1`/`[::1]`;
  nilai lain diabaikan dan kembali ke bawaan (dev: `http://localhost:3000`,
  rilis: `https://in-torma.vercel.app`).
- Tidak ada IPC Tauri yang diekspos ke halaman remote: konfigurasi tidak memakai
  `dangerousRemoteDomainIpcAccess`, capability hanya `core:default`.

## Mobile (Android/iOS)

Proyek ini adalah proyek Tauri 2 sehingga target mobile dapat diinisialisasi
kemudian dengan `npx tauri android init` / `npx tauri ios init` setelah Android
SDK/NDK atau Xcode tersedia. Ikon Android dan iOS sudah dibuat di
`icons/android` dan `icons/ios`. Target mobile **belum** diinisialisasi dan
belum diuji; `tauri.conf.json` saat ini memakai `frontendDist` berupa URL
remote, jadi pastikan kebijakan jaringan mobile diuji ulang saat target itu
diaktifkan.

## Batasan yang disengaja

- Aplikasi membutuhkan koneksi internet ke backend produksi; tidak ada mode
  offline atau server lokal tertanam.
- Build saat ini belum ditandatangani (tanpa sertifikat code signing Windows /
  Apple / Android). Installer Windows akan memunculkan peringatan SmartScreen
  sampai sertifikat tersedia.
- Integrasi browser tertentu (Web Push, service worker, dialog cetak) perlu
  diuji ulang di WebView2 pada perangkat nyata.
