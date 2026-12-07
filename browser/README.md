# INT.BROWSER

Browser desktop monokrom untuk Windows. Dibangun dengan Electron dan Vue 3, dengan antarmuka tenang yang tetap ringan di mesin 2 core. Data tab, riwayat, bookmark, dan pengaturan tetap di perangkat.

## Fitur

- Tab dengan favicon, judul, indikator loading, dan pemulihan tab yang baru ditutup.
- Address bar pintar: alamat, pencarian, dan saran riwayat.
- Beranda dengan pintasan, jam lokal, statistik ringkas, dan pencarian cepat.
- Bookmark, riwayat, unduhan, dan pengaturan yang tersimpan lokal.
- Unduhan dengan progres, buka file, tampilkan folder, dan bersihkan daftar.
- Cari di halaman, zoom, tema gelap/terang, dan mode layar penuh untuk video.
- Menu klik kanan native untuk tautan, teks, input, dan navigasi.
- Tanpa telemetri, tanpa akun, dan tanpa proxy khusus.

## Teknologi

- Electron 45 untuk jendela, sesi, unduhan, dan izin.
- Vue 3 + Vite untuk renderer, dengan komponen resmi [Vue Bits](https://vue-bits.dev) yang di-vendor ke `src/components/vuebits/`: Aurora, DotGrid, Noise, Magnet, ClickSpark, CountUp, DecryptedText, GradientText, dan SpotlightCard. Semua disesuaikan dengan palet monokrom dan mode gerak "Tenang".
- `motion-v` untuk animasi CountUp dan DecryptedText.
- Satu `<webview>` per tab; shell tetap terisolasi dari halaman web.

## Kredit

Komponen animasi berasal dari [Vue Bits](https://vue-bits.dev) karya David Haz (MIT). Sumber asli, daftar berkas, dan catatan adaptasi tersedia di [`src/components/vuebits/README.md`](src/components/vuebits/README.md).

## Menjalankan

```powershell
cd browser
npm install
npm start
```

Mode pengembangan dengan DevTools:

```powershell
npm run dev
```

## Build Windows

```powershell
npm run dist
```

Hasil build ada di `release/`:

- `INTBROWSER-0.2.0-x64-portable.exe`
- `INTBROWSER-0.2.0-x64-setup.msi`

Keduanya untuk Windows 10/11 x64. Tidak ada build APK: INT.BROWSER adalah aplikasi desktop Electron, bukan aplikasi Android.

## Pintasan

| Aksi | Pintasan |
| --- | --- |
| Tab baru | Ctrl+T |
| Tutup tab | Ctrl+W |
| Buka tab yang ditutup | Ctrl+Shift+T |
| Tab berikutnya / sebelumnya | Ctrl+Tab / Ctrl+Shift+Tab |
| Fokus alamat | Ctrl+L atau Ctrl+K |
| Muat ulang | Ctrl+R atau F5 |
| Cari di halaman | Ctrl+F |
| Bookmark | Ctrl+D |
| Unduhan | Ctrl+J |
| Riwayat | Ctrl+H |
| Kembali / maju | Alt+← / Alt+→ |
| Zoom in / out / reset | Ctrl++ / Ctrl+- / Ctrl+0 |
| DevTools halaman | F12 |

## Struktur

- `main.js` — jendela, sesi, unduhan, izin, context menu, dan layar penuh.
- `preload.js` — jembatan IPC yang aman untuk shell.
- `src/` — komponen Vue, store, stylesheet, dan ikon.
- `ui/` — hasil build Vite yang dimuat oleh Electron.
- `build/` — ikon aplikasi (PNG, ICO, dan ukuran turunannya).

## Catatan

- Data browser disimpan di `localStorage` dan folder `userData` Electron. Unduhan masuk ke folder Downloads sistem.
- DNS mengikuti pengaturan sistem; INT.BROWSER tidak mengubah DNS atau memasang DoH sendiri.
- Executable belum ditandatangani, jadi Windows SmartScreen bisa menampilkan peringatan saat pertama dijalankan.
- Versi ini belum mendukung ekstensi, sinkronisasi akun, atau multi-window.
- Lisensi MIT.
