/**
 * Entry point tunggal aplikasi web.
 *
 * Shell Vue 3 + vue-bits.dev (src/home) melayani beranda, katalog, ulasan, dan FAQ
 * lalu berpindah antar rute tanpa memuat ulang halaman. Rute lain dilayani
 * aplikasi React (src/main.tsx). Keduanya dimuat dinamis, dan karena hanya satu
 * yang aktif per dokumen, keduanya memakai elemen mount yang sama (#root).
 */
import { normalizePath, VUE_ROUTES } from './home/lib/routes';

if (VUE_ROUTES.has(normalizePath(window.location.pathname))) {
  void import('./home/boot');
} else {
  void import('./main.tsx');
}
