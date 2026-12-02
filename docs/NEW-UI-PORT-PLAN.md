# Rencana Port UI Baru ke Next.js

Sumber desain: <https://in-torma.ai.studio/> (snapshot build tersimpan di `new-ui/`).

Tujuan: menerapkan tampilan UI baru ke aplikasi Next.js di repo ini **tanpa** mengubah backend, API contract, skema DB, atau alur bisnis. Dikerjakan bertahap, tiap tahap di-QA lalu di-commit.

## Token desain (diekstrak dari CSS UI baru)

| Token | Gelap (default) | Terang |
|---|---|---|
| `--bg` | `#09090b` | `#fafafa` |
| `--surface` | `#111113` | `#ffffff` |
| `--surface-elevated` | `#18181b` | `#f4f4f5` |
| `--surface-hover` | `#222226` | `#ececef` |
| `--text-primary` | `#fafafa` | `#09090b` |
| `--text-secondary` | `#a1a1aa` | `#52525b` |
| `--text-muted` | `#71717a` | `#6b6b74` |
| `--border` | `#27272a` | `#e4e4e7` |
| `--border-strong` | `#3f3f46` | `#d4d4d8` |
| `--accent` | `#0070f3` | `#0070f3` |
| `--accent-hover` | `#3291ff` | `#005cc5` |
| `--success` | `#22c55e` | `#15803d` |
| `--warning` | `#f59e0b` | `#d97706` |
| `--danger` | `#ef4444` | `#dc2626` |
| `--violet` | `#a78bfa` | `#7c3aed` |

Font:
- `--font-sans`: DM Sans
- `--font-display`: Plus Jakarta Sans
- `--font-mono`: JetBrains Mono

Radius khas (tiga sudut membulat, kiri-bawah hampir tajam):
- `.intorma-card`: `18px 18px 18px 2px`
- `.intorma-frame`: `12px 12px 12px 2px`
- `.intorma-pill`: `8px 8px 8px 2px`

## Fase

- [x] **Fase 1 — Fondasi**
  - Font baru (DM Sans / Plus Jakarta Sans / JetBrains Mono) via `next/font/google`, di-self-host saat build agar lolos CSP tanpa membuka Google Fonts.
  - Token alias `--surface`, `--text-primary`, dst + mode terang `html.light`.
  - Utilitas `.intorma-card`, `.intorma-frame`, `.intorma-pill`.
  - `ThemeToggle` (localStorage `intorma-theme`, default gelap) di TopBar.
  - Bump `public/sw.js` ke `intorma-v68`.
- [x] **Fase 2 — Beranda** (`/`)
  - Hero 12 kolom + panel pratinjau layanan bertab.
  - Bento kapabilitas, daftar layanan, alur 4 langkah.
  - Pembayaran + ulasan, banner PWA, FAQ dua kolom.
  - `public/sw.js` → `intorma-v69`.
- [x] **Fase 3 — Katalog, Kalkulator, Order**
  - Label mono non-kapital, heading `font-display`, kartu radius baru.
  - `KatalogBrowser`, `PrintCalculator`, dan `OrderForm` memakai token yang sama.
  - `public/sw.js` → `intorma-v70`.
- [x] **Fase 4 — Lacak, Nota, Portal, Download, FAQ**
  - Heading FAQ, lacak, dan pembayaran memakai `font-display`.
  - Nota tetap gaya cetak; portal/download memakai token global.
  - `public/sw.js` → `intorma-v71`.
- [x] **Fase 5 — Admin** (`/admin/*`)
  - Admin mewarisi token, font display, dan radius baru tanpa ubah logika.
  - Audit visual per-halaman admin dicatat sebagai tindak lanjut.
- [ ] **Fase 6 — QA visual 12 viewport + a11y**
  - Beranda: gelap/terang × desktop/mobile 390 px. Tanpa overflow horizontal, semua reveal tampil, AgeGate responsif.
  - Lighthouse beranda: Accessibility 100, Best Practices 100, SEO 100 (gelap & terang).
  - Smoke sweep `/katalog`, `/kalkulator`, `/order`, `/lacak`, `/faq`, `/download`, `/masuk`: tanpa error console, tanpa overflow, motion aktif.
  - Font di-self-host lewat `next/font`, jadi CSP tetap ketat.
  - Sisa: tablet 768/1024 px, halaman admin/portal setelah login, dan aset foto/portfolio asli.

## Aturan tiap tahap

1. Jangan ubah logic/API/DB. Hanya presentasi.
2. Bump `public/sw.js` setiap perubahan UI.
3. Jalankan `typecheck`, `test:unit`, `build`.
4. Commit terpisah per tahap agar mudah di-review/revert.
