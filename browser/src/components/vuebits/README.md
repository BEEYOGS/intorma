# Vue Bits

Komponen animasi di folder ini berasal dari [Vue Bits](https://vue-bits.dev) karya David Haz,
dirilis dengan lisensi MIT. Sumber diambil dari
[`DavidHDev/vue-bits`](https://github.com/DavidHDev/vue-bits):

| Komponen | Sumber upstream |
| --- | --- |
| Aurora | `src/content/Backgrounds/Aurora/Aurora.vue` |
| DotGrid | `src/content/Backgrounds/DotGrid/DotGrid.vue` |
| Noise | `src/content/Animations/Noise/Noise.vue` |
| Magnet | `src/content/Animations/Magnet/Magnet.vue` |
| ClickSpark | `src/content/Animations/ClickSpark/ClickSpark.vue` |
| CountUp | `src/content/TextAnimations/CountUp/CountUp.vue` |
| DecryptedText | `src/content/TextAnimations/DecryptedText/DecryptedText.vue` |
| GradientText | `src/content/TextAnimations/GradientText/GradientText.vue` |
| SpotlightCard | `src/content/Components/SpotlightCard/SpotlightCard.vue` |

## Adaptasi untuk INT.BROWSER

- **ClickSpark** dan **DecryptedText**: kelas utilitas Tailwind diganti CSS scoped karena
  aplikasi ini tidak memakai Tailwind.
- **GradientText**: ditambahkan prop `paused` agar gradien ikut membeku saat pengguna memilih
  mode gerak "Tenang".
- **Aurora, DotGrid, Noise** diposisikan absolut oleh halaman beranda dan diberi palet abu-abu
  agar menyatu dengan tema monokrom. Animasi dibekukan lewat `paused` saat mode "Tenang".
- **SpotlightCard** memakai permukaan kaca dan garis tema aplikasi melalui CSS variable
  `--spotlight-card-*`, bukan warna bawaan komponen.
- **CountUp** dijalankan dengan `mode="roll"`; **Magnet** dipakai untuk tombol pencarian dan
  tombol tab baru.

Logika animasi inti tidak diubah selain penyesuaian di atas.
