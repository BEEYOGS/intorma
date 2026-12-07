<script setup lang="ts">
import { toggleComfort, toggleTheme, usePreferences } from '../../lib/preferences';
import CardNav from '../vuebits/CardNav.vue';
import BrandMark from './BrandMark.vue';

const { isDark, isComfort } = usePreferences();

const NAV_CARDS = [
  {
    label: 'Produksi',
    description: 'Dari brief sampai barang jadi.',
    links: [
      { label: 'Katalog layanan', href: '/katalog' },
      { label: 'Kalkulator cetak', href: '/kalkulator' },
      { label: 'Buat pesanan', href: '/order' },
    ],
  },
  {
    label: 'Jelajahi',
    description: 'Hasil kerja, ulasan, dan akses klien.',
    links: [
      { label: 'Ulasan klien', href: '/ulasan' },
      { label: 'Favorit saya', href: '/favorit' },
      { label: 'Unduh aplikasi', href: '/download' },
    ],
  },
  {
    label: 'Bantuan',
    description: 'Lacak pesanan atau tanya langsung.',
    links: [
      { label: 'Lacak pesanan', href: '/lacak' },
      { label: 'Pertanyaan umum', href: '/faq' },
      { label: 'Portal klien', href: '/masuk' },
    ],
  },
];

const CTA = { label: 'Mulai pesan', href: '/order' };
</script>

<template>
  <header class="shell-header">
    <div class="shell-header__inner">
      <a href="/" class="brand-link" aria-label="in.torma beranda">
        <BrandMark :size="20" />
      </a>

      <div class="desktop-nav">
        <CardNav
          :items="NAV_CARDS"
          :cta="CTA"
          :theme="isDark ? 'dark' : 'light'"
          surface="glass"
          card-effect="rise"
          :intro="false"
          :max-width="820"
          menu-text="Menu"
          close-text="Tutup"
          menu-aria-label="Buka menu navigasi"
          close-aria-label="Tutup menu navigasi"
          aria-label="Navigasi utama"
        />
      </div>

      <div class="shell-actions">
        <button
          type="button"
          class="icon-button"
          :aria-label="isDark ? 'Ubah ke tema terang' : 'Ubah ke tema gelap'"
          :aria-pressed="isDark"
          @click="toggleTheme"
        >
          <svg v-if="isDark" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </svg>
          <svg v-else viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
          </svg>
        </button>
        <button
          type="button"
          class="icon-button text-button"
          :aria-pressed="isComfort"
          :aria-label="isComfort ? 'Matikan teks besar' : 'Aktifkan teks besar'"
          @click="toggleComfort"
        >
          Aa
        </button>
        <a href="/order" class="header-cta">Mulai pesan</a>
      </div>
    </div>
  </header>
</template>

<style scoped>
.shell-header {
  position: sticky;
  top: 0;
  z-index: 40;
  border-bottom: 1px solid var(--border);
  background: color-mix(in srgb, var(--bg) 86%, transparent);
  backdrop-filter: blur(16px);
}
.shell-header__inner {
  display: flex;
  align-items: center;
  gap: 18px;
  height: 64px;
  width: min(1240px, 100% - 40px);
  margin: 0 auto;
}
.brand-link { display: inline-flex; flex: none; align-items: center; text-decoration: none; }
.desktop-nav { display: none; flex: 1; min-width: 0; max-width: 860px; margin: 0 auto; }
.shell-actions {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg);
  color: var(--text-secondary);
  cursor: pointer;
  transition: color 160ms ease, border-color 160ms ease;
}
.icon-button:hover { color: var(--text-primary); border-color: var(--border-strong); }
.icon-button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.icon-button svg { width: 16px; height: 16px; }
.icon-button[aria-pressed='true'] { border-color: var(--accent); color: var(--accent); }
.text-button { font-family: var(--font-mono); font-size: 0.75rem; font-weight: 600; }
.header-cta {
  display: none;
  align-items: center;
  height: 32px;
  padding: 0 14px;
  border-radius: var(--radius-md);
  background: var(--text-primary);
  color: var(--bg);
  font-size: 0.8125rem;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
  transition: background 160ms ease;
}
.header-cta:hover { background: var(--accent); color: #fff; }

@media (min-width: 640px) {
  .header-cta { display: inline-flex; }
}
@media (min-width: 1024px) {
  .desktop-nav { display: block; }
  .shell-actions { margin-left: 0; }
  .header-cta { display: none; }
}
</style>
