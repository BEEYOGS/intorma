<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import { toggleComfort, toggleTheme, usePreferences } from '../../lib/preferences';
import { route } from '../../lib/router';
import BrandMark from './BrandMark.vue';

const { isDark, isComfort } = usePreferences();

const NAV = [
  { href: '/katalog', label: 'Katalog' },
  { href: '/kalkulator', label: 'Kalkulator' },
  { href: '/lacak', label: 'Lacak' },
  { href: '/ulasan', label: 'Ulasan' },
  { href: '/faq', label: 'FAQ' },
];

const menuOpen = ref(false);

const closeMenu = () => {
  menuOpen.value = false;
};

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') closeMenu();
};

watch(() => route.pathname, closeMenu);

window.addEventListener('keydown', onKeydown);
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));
</script>

<template>
  <header class="shell-header">
    <div class="shell-header-inner">
      <a href="/" class="brand-link" aria-label="in.torma beranda" @click="closeMenu">
        <BrandMark :size="20" />
      </a>

      <nav class="shell-nav" aria-label="Navigasi utama">
        <a
          v-for="item in NAV"
          :key="item.href"
          :href="item.href"
          :aria-current="route.pathname === item.href ? 'page' : undefined"
          :class="['shell-nav-link', { 'is-active': route.pathname === item.href }]"
        >
          {{ item.label }}
        </a>
      </nav>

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
        <button
          type="button"
          class="icon-button menu-button"
          :aria-expanded="menuOpen"
          aria-controls="shell-menu"
          :aria-label="menuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'"
          @click="menuOpen = !menuOpen"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">
            <path v-if="menuOpen" d="M6 6l12 12M18 6L6 18" />
            <path v-else d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <a href="/order" class="header-cta">Mulai Pesan</a>
      </div>
    </div>

    <nav v-if="menuOpen" id="shell-menu" class="shell-menu" aria-label="Navigasi seluler">
      <a
        v-for="item in NAV"
        :key="item.href"
        :href="item.href"
        :aria-current="route.pathname === item.href ? 'page' : undefined"
        @click="closeMenu"
      >{{ item.label }}</a>
      <a href="/download" @click="closeMenu">Unduh Aplikasi</a>
      <a href="/order" class="menu-cta" @click="closeMenu">Mulai Pesan</a>
    </nav>
  </header>
</template>

<style scoped>
.shell-header {
  position: sticky;
  top: 0;
  z-index: 40;
  border-bottom: 1px solid var(--border);
  background: color-mix(in srgb, var(--bg) 82%, transparent);
  backdrop-filter: blur(14px);
}
.shell-header-inner {
  display: flex;
  align-items: center;
  gap: 24px;
  height: 56px;
  width: min(1180px, 100% - 40px);
  margin: 0 auto;
}
.brand-link {
  display: inline-flex;
  align-items: center;
  text-decoration: none;
}
.shell-nav {
  display: none;
  align-items: center;
  gap: 4px;
}
.shell-nav-link {
  padding: 6px 10px;
  border-radius: var(--radius-md);
  color: var(--text-secondary);
  font-size: 0.8438rem;
  text-decoration: none;
  transition: color 160ms ease, background 160ms ease;
}
.shell-nav-link:hover { color: var(--text-primary); background: var(--surface-hover); }
.shell-nav-link.is-active { color: var(--text-primary); }
.shell-nav-link.is-active::after {
  content: '';
  display: block;
  height: 1px;
  margin-top: 2px;
  background: var(--accent);
}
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
.menu-button { display: inline-flex; }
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
  transition: background 160ms ease;
}
.header-cta:hover { background: var(--accent); color: #fff; }
.shell-menu {
  display: grid;
  gap: 2px;
  padding: 8px 20px 16px;
  border-top: 1px solid var(--border);
}
.shell-menu a {
  padding: 9px 4px;
  color: var(--text-secondary);
  font-size: 0.875rem;
  text-decoration: none;
}
.shell-menu a:hover { color: var(--text-primary); }
.shell-menu .menu-cta {
  margin-top: 8px;
  padding: 10px 16px;
  border-radius: var(--radius-md);
  background: var(--text-primary);
  color: var(--bg);
  font-weight: 500;
  text-align: center;
}
.shell-menu .menu-cta:hover { background: var(--accent); color: #fff; }

@media (min-width: 768px) {
  .shell-nav { display: inline-flex; }
  .menu-button { display: none; }
  .header-cta { display: inline-flex; }
  .shell-menu { display: none; }
}
</style>
