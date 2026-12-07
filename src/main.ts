import { createApp } from 'vue';
import App from './App.vue';
import './styles/theme.css';
import { initTheme } from './stores/preferences';
import { initSession } from './stores/session';
import { refreshBootstrap } from './stores/bootstrap';
import { reloadCart } from './stores/cart';

/*
 * Semua keadaan awal disiapkan sebelum komponen pertama dipasang.
 *
 * onMounted milik App berjalan setelah halaman anak, jadi halaman yang
 * membaca sesi/data pada render pertama (portal, lacak) akan melihat keadaan
 * kosong bila pemulihan ditunda. Urutan ini juga membuat tema sudah benar
 * sebelum paint pertama dan katalog mulai dimuat paralel dengan mount.
 */
initTheme();
initSession();
reloadCart();
void refreshBootstrap();

createApp(App).mount('#app');
