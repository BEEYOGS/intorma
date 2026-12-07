# in.torma Desktop untuk Windows

Project sudah memakai Tauri 2 dan WebView2. Wrapper memuat website produksi `https://in-torma.vercel.app/?source=installed_app`; situs tetap menjadi sumber data untuk akun, pesanan, katalog, pembayaran, dan backend. Inno Setup di folder ini membungkus executable Tauri yang sama menjadi installer Windows `.exe`, bukan membuat database atau backend baru.

## Prasyarat build

- Windows 10/11 64-bit
- Node.js 20.12+
- Rust 1.90+ dan MSVC Build Tools + Windows SDK
- WebView2 Evergreen Bootstrapper resmi dari Microsoft
- Inno Setup 6

Install dependency dari lockfile dengan `npm ci`. Jangan mengganti target atau URL production Tauri tanpa review domain dan CSP.

## Build production dan installer

```powershell
$env:WEBVIEW2_BOOTSTRAPPER = "C:\path\to\MicrosoftEdgeWebView2Setup.exe"
$env:INNO_SETUP_COMPILER = "C:\Program Files (x86)\Inno Setup 6\ISCC.exe"
npm run desktop:installer
```

Script membuat icon/artwork dari ikon aplikasi resmi, menjalankan `tauri build --no-bundle`, memastikan executable release ada, memverifikasi Authenticode Microsoft pada WebView2 bootstrapper, lalu memanggil Inno Setup. Hasilnya `dist\in.torma-Setup.exe`.

Installer menggunakan pemasangan per-machine di `C:\Program Files\in.torma`, meminta hak administrator, menawarkan shortcut Desktop/Start Menu, dan menampilkan checkbox Launch pada halaman Finish. Inno Setup mendaftarkan uninstaller dan metadata product version. Pengaturan aplikasi, pesanan, file, dan akun tetap berada di website/backend.

## Versi, upgrade, dan troubleshooting

Samakan versi pada `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, dan `installer/in-torma.iss`. AppId Inno dipertahankan untuk upgrade antar-rilis Inno berikutnya. Upgrade dari installer Tauri NSIS/MSI yang sudah pernah dirilis **belum diverifikasi**; jangan memasang Inno Setup di atas versi tersebut sebelum menguji backup, upgrade, shortcut, dan uninstall pada mesin Windows terpisah.

Website di-load live, sehingga deploy halaman tidak memerlukan installer baru. Update binary Tauri memerlukan build, review, code-signing, dan release; auto-update tidak diaktifkan.

- Cargo/MSVC error: pasang Rust 1.90+, Visual Studio Build Tools, dan Windows SDK.
- Icon/bitmap tidak ditemukan: jalankan `npm run desktop:assets`.
- `ISCC.exe` tidak ditemukan: pasang Inno Setup 6 atau atur `INNO_SETUP_COMPILER`.
- Bootstrapper ditolak: unduh ulang WebView2 Bootstrapper resmi Microsoft dan cek signature.
- Halaman tidak dapat dimuat: pastikan internet, sertifikat TLS, domain production, dan CSP Tauri.
- Jangan distribusikan installer sebelum uji install, shortcut, login, upload/download, offline, upgrade, dan uninstall di Windows.

Build Tauri gagal pada mesin pengembangan saat ini karena Cargo, MSVC, Inno Setup, dan bootstrapper belum tersedia. Belum ada `.exe` final dan belum ada pengujian install/upgrade/uninstall.
