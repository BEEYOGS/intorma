<script setup lang="ts">
/**
 * Footer publik: navigasi ringkas, kontak resmi dari pengaturan pembayaran
 * server, dan preferensi tampilan. Semua tautan mengarah ke rute nyata.
 */
import { computed } from 'vue';
import { MessageCircle, Smartphone } from '@lucide/vue';
import AppLink from './AppLink.vue';
import BrandLogo from '../components/ui/BrandLogo.vue';
import { bootstrapData } from '../stores/bootstrap';
import { waHref } from '../lib/format';
import { comfortMode, currentTheme, motionEnabled, toggleComfort, toggleMotion, toggleTheme } from '../stores/preferences';

const settings = computed(() => bootstrapData().value.settings);
const year = new Date().getFullYear();

const columns = [
  {
    title: 'Layanan',
    links: [
      { label: 'Katalog lengkap', href: '/katalog' },
      { label: 'Kalkulator harga', href: '/kalkulator' },
      { label: 'Buat pesanan', href: '/order' },
      { label: 'Lacak pesanan', href: '/lacak' },
    ],
  },
  {
    title: 'Studio',
    links: [
      { label: 'Ulasan klien', href: '/ulasan' },
      { label: 'Pertanyaan umum', href: '/faq' },
      { label: 'Favorit saya', href: '/favorit' },
      { label: 'Unduh aplikasi', href: '/download' },
    ],
  },
];
</script>

<template>
  <footer class="site-foot no-print">
    <div class="container-shell foot-grid">
      <div class="foot-brand">
        <AppLink to="/" class="foot-logo"><BrandLogo size="md" /></AppLink>
        <p class="foot-desc">
          Studio desain &amp; cetak presisi. Spesifikasi dihitung terbuka, progres produksi bisa kamu
          pantau kapan saja dengan kode pesanan.
        </p>
        <div class="foot-contact">
          <a :href="waHref(settings.waNumber)" class="contact-link" target="_blank" rel="noopener">
            <MessageCircle width="14" height="14" />
            <span>{{ settings.waDisplay }}</span>
          </a>
          <AppLink to="/download" class="contact-link">
            <Smartphone width="14" height="14" />
            <span>Aplikasi in.torma</span>
          </AppLink>
        </div>
      </div>

      <nav v-for="column in columns" :key="column.title" class="foot-col" :aria-label="column.title">
        <p class="foot-title">{{ column.title }}</p>
        <AppLink v-for="link in column.links" :key="link.href" :to="link.href" class="foot-link">
          {{ link.label }}
        </AppLink>
      </nav>

      <div class="foot-col">
        <p class="foot-title">Tampilan</p>
        <button type="button" class="foot-action" @click="toggleTheme()">
          Tema {{ currentTheme === 'dark' ? 'gelap' : 'terang' }}
        </button>
        <button type="button" class="foot-action" @click="toggleComfort()">
          Mode nyaman: {{ comfortMode ? 'aktif' : 'nonaktif' }}
        </button>
        <button type="button" class="foot-action" @click="toggleMotion()">
          Animasi: {{ motionEnabled ? 'aktif' : 'nonaktif' }}
        </button>
        <AppLink to="/admin" class="foot-action muted">Konsol studio</AppLink>
      </div>
    </div>

    <div class="container-shell foot-base">
      <p>© {{ year }} in.torma Studio. Seluruh harga sudah termasuk PPN.</p>
      <p class="foot-meta">Bank {{ settings.bankName }} · a.n. {{ settings.bankHolder }}</p>
    </div>
  </footer>
</template>

<style scoped>
.site-foot {
  margin-top: auto;
  border-top: 1px solid var(--border);
  background: var(--bg-subtle);
}

.foot-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) repeat(2, minmax(0, 1fr)) minmax(0, 1fr);
  gap: 2rem;
  padding-block: 2.5rem;
}

@media (max-width: 860px) {
  .foot-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1.75rem;
  }
}

@media (max-width: 520px) {
  .foot-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.foot-brand {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.foot-logo {
  text-decoration: none;
}

.foot-desc {
  font-size: 0.8125rem;
  line-height: 1.6;
  color: var(--text-secondary);
  max-width: 42ch;
}

.foot-contact {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.contact-link {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  height: 30px;
  padding-inline: 0.625rem;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-secondary);
  font-size: 0.75rem;
  text-decoration: none;
  transition:
    color 150ms ease,
    border-color 150ms ease;
}

.contact-link:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.foot-col {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.foot-title {
  font-size: 0.6875rem;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}

.foot-link,
.foot-action {
  font-size: 0.8125rem;
  color: var(--text-secondary);
  text-decoration: none;
  background: none;
  border: none;
  padding: 0;
  text-align: left;
  cursor: pointer;
  transition: color 150ms ease;
}

.foot-link:hover,
.foot-action:hover {
  color: var(--text-primary);
}

.foot-action.muted {
  color: var(--text-muted);
}

.foot-base {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-block: 1.25rem;
  border-top: 1px solid var(--border);
  font-size: 0.75rem;
  color: var(--text-muted);
}

.foot-meta {
  font-family: var(--font-mono);
}
</style>
