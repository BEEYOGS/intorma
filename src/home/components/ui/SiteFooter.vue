<script setup lang="ts">
import { computed } from 'vue';
import { waHref } from '../../../lib/format';
import { useBootstrap } from '../../lib/bootstrap';
import { toggleComfort, toggleTheme, usePreferences } from '../../lib/preferences';
import BrandMark from './BrandMark.vue';

const { settings } = useBootstrap();
const { isDark, isComfort } = usePreferences();

const waLink = computed(() =>
  waHref(settings.waNumber, 'Halo in.torma, saya ingin berkonsultasi mengenai layanan desain dan cetak.'),
);
const year = new Date().getFullYear();

const LINK_GROUPS = [
  {
    title: 'Layanan',
    links: [
      { href: '/katalog', label: 'Katalog Lengkap' },
      { href: '/kalkulator', label: 'Kalkulator Cetak' },
      { href: '/order', label: 'Buat Pesanan' },
      { href: '/lacak', label: 'Lacak Pesanan' },
    ],
  },
  {
    title: 'Akses & Info',
    links: [
      { href: '/masuk', label: 'Portal Klien' },
      { href: '/download', label: 'Unduh Aplikasi' },
      { href: '/ulasan', label: 'Ulasan Klien' },
      { href: '/favorit', label: 'Favorit Saya' },
      { href: '/faq', label: 'Pertanyaan Umum' },
      { href: '/admin', label: 'Konsol Admin' },
    ],
  },
];
</script>

<template>
  <footer class="site-footer">
    <div class="site-footer-inner">
      <div class="footer-grid">
        <div class="footer-brand">
          <a href="/" aria-label="in.torma beranda"><BrandMark :size="16" /></a>
          <p>
            Studio desain grafis dan produksi cetak di Indonesia. Spesifikasi jelas, kalkulasi
            harga terbuka sebelum memesan, dan pelacakan progres dalam satu alur.
          </p>
          <dl class="footer-bank">
            <div>
              <dt>Bank</dt>
              <dd>{{ settings.bankName }}</dd>
            </div>
            <div>
              <dt>Rekening</dt>
              <dd class="mono">{{ settings.bankAccount }}</dd>
            </div>
            <div>
              <dt>a.n.</dt>
              <dd>{{ settings.bankHolder }}</dd>
            </div>
          </dl>
        </div>

        <nav v-for="group in LINK_GROUPS" :key="group.title" class="footer-links" :aria-label="group.title">
          <h2>{{ group.title }}</h2>
          <ul>
            <li v-for="link in group.links" :key="link.href">
              <a :href="link.href">{{ link.label }}</a>
            </li>
          </ul>
        </nav>

        <div class="footer-contact">
          <h2>Hubungi Studio</h2>
          <a :href="waLink" target="_blank" rel="noopener noreferrer" class="footer-wa">
            WhatsApp {{ settings.waDisplay }}
          </a>
          <p>{{ settings.note }}</p>
          <div class="footer-toggles">
            <button
              type="button"
              class="footer-toggle"
              :aria-label="isDark ? 'Ubah ke tema terang' : 'Ubah ke tema gelap'"
              @click="toggleTheme"
            >
              Tema {{ isDark ? 'Terang' : 'Gelap' }}
            </button>
            <button type="button" class="footer-toggle" :aria-pressed="isComfort" @click="toggleComfort">
              {{ isComfort ? 'Teks Besar Aktif' : 'Teks Besar' }}
            </button>
          </div>
        </div>
      </div>

      <div class="footer-legal">
        <p>© {{ year }} in.torma Studio. Seluruh hak cipta dilindungi.</p>
        <p class="mono">Studio Desain &amp; Cetak · Indonesia</p>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.site-footer {
  border-top: 1px solid var(--border);
  background: var(--bg-subtle);
}
.site-footer-inner {
  width: min(1180px, 100% - 40px);
  margin: 0 auto;
  padding: 44px 0 28px;
}
.footer-grid {
  display: grid;
  gap: 32px;
  grid-template-columns: 1fr;
}
.footer-brand { display: grid; gap: 12px; align-content: start; }
.footer-brand a { text-decoration: none; }
.footer-brand p, .footer-contact p {
  margin: 0;
  max-width: 34ch;
  color: var(--text-secondary);
  font-size: 0.8438rem;
  line-height: 1.65;
}
.footer-bank {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 20px;
  margin: 4px 0 0;
  font-size: 0.7813rem;
}
.footer-bank div { display: flex; gap: 6px; align-items: baseline; }
.footer-bank dt { color: var(--text-muted); }
.footer-bank dd { margin: 0; color: var(--text-primary); }
.footer-links h2, .footer-contact h2 {
  margin: 0 0 12px;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-primary);
}
.footer-links ul { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.footer-links a {
  color: var(--text-secondary);
  font-size: 0.8438rem;
  text-decoration: none;
  transition: color 160ms ease;
}
.footer-links a:hover { color: var(--text-primary); }
.footer-contact { display: grid; gap: 12px; align-content: start; }
.footer-wa {
  color: var(--text-primary);
  font-size: 0.8438rem;
  text-decoration: underline;
  text-decoration-color: var(--border-strong);
  text-underline-offset: 4px;
}
.footer-toggles { display: flex; flex-wrap: wrap; gap: 8px; }
.footer-toggle {
  padding: 6px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg);
  color: var(--text-secondary);
  font-size: 0.75rem;
  cursor: pointer;
  transition: color 160ms ease, border-color 160ms ease;
}
.footer-toggle:hover { color: var(--text-primary); border-color: var(--border-strong); }
.footer-toggle[aria-pressed='true'] { border-color: var(--accent); color: var(--accent); }
.footer-legal {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  justify-content: space-between;
  margin-top: 32px;
  padding-top: 18px;
  border-top: 1px solid var(--border);
  color: var(--text-muted);
  font-size: 0.75rem;
}
.footer-legal p { margin: 0; }
.mono { font-family: var(--font-mono); }

@media (min-width: 860px) {
  .footer-grid { grid-template-columns: 1.6fr 1fr 1fr 1.2fr; }
}
</style>
