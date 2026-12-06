# Nusa Browser

Browser desktop ringan untuk Windows, dibangun dengan Electron dan UI Geist. Fokusnya sederhana: tab yang cepat, alamat yang jelas, dan data yang tetap di perangkat.

## Fitur

- Tab dengan favicon, judul, indikator loading, dan pemulihan tab yang baru ditutup.
- Address bar pintar: alamat, pencarian, dan riwayat.
- Beranda dengan pintasan, jam lokal, riwayat terakhir, dan pencarian cepat.
- Bookmark, riwayat, dan pengaturan yang tersimpan lokal.
- Unduhan dengan progres, buka file, tampilkan folder, dan bersihkan daftar.
- Cari di halaman, zoom, tema gelap/terang, dan mode layar penuh untuk video.
- Menu klik kanan native untuk tautan, teks, input, navigasi, dan inspect element.
- Tanpa telemetry dan tanpa akun.

## Menjalankan

```powershell
cd browser
npm install
npm start
```

Build portable Windows:

```powershell
npm run dist
```

Hasil build: `release/NusaBrowser-0.1.0-portable.exe`.

## Pintasan

| Aksi | Pintasan |
| --- | --- |
| Tab baru | Ctrl+T |
| Tutup tab | Ctrl+W |
| Tab berikutnya / sebelumnya | Ctrl+Tab / Ctrl+Shift+Tab |
| Fokus alamat | Ctrl+L atau Ctrl+K |
| Muat ulang | Ctrl+R atau F5 |
| Cari di halaman | Ctrl+F |
| Bookmark | Ctrl+D |
| Unduhan | Ctrl+J |
| Riwayat | Ctrl+H |
| Kembali / maju | Alt+← / Alt+→ |
| Zoom in / out / reset | Ctrl++ / Ctrl+- / Ctrl+0 |
| Buka tab yang ditutup | Ctrl+Shift+T |
| DevTools halaman | F12 |

## Struktur

- `main.js` — window, session, unduhan, izin, context menu, dan layar penuh.
- `preload.js` — jembatan IPC yang aman untuk shell.
- `ui/` — tampilan, stylesheet, font, dan logika tab.
- `build/icon.png` — ikon aplikasi.

## Catatan

- Data browser disimpan di `localStorage` dan folder `userData` Electron. Unduhan masuk ke folder Downloads sistem.
- DNS mengikuti pengaturan sistem. Nusa tidak mengubah DNS atau memasang DoH sendiri.
- Executable belum ditandatangani, jadi Windows SmartScreen bisa menampilkan peringatan saat pertama dijalankan.
- Versi ini belum mendukung ekstensi, sinkronisasi akun, atau multi-window.
