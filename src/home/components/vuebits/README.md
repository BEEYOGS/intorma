# Vue Bits

Komponen animasi di folder ini berasal dari [Vue Bits](https://vue-bits.dev) karya David Haz,
rilis dengan lisensi MIT + Commons Clause. Sumber diambil dari
[`DavidHDev/vue-bits`](https://github.com/DavidHDev/vue-bits). Teks lisensi
lengkap ada di [`LICENSE.md`](./LICENSE.md).

Salinan lain di repo ini ada di `browser/src/components/vuebits/` (INT.BROWSER).
Versi di sini disesuaikan untuk beranda Vue `in.torma`.

## Catatan adaptasi untuk beranda Vue

- Kelas Tailwind bawaan vue-bits diganti CSS scoped; warna diambil dari token tema
  (`--bg`, `--surface`, `--text-primary`, `--accent`, `--border`).
- Animasi dimatikan lewat status reduced motion aplikasi (`prefers-reduced-motion: reduce`).
- Warna DotGrid dan GradientText dilewatkan dari halaman pemakai, bukan di-hardcode di komponen.

Logika animasi inti tidak diubah dari upstream.
