<script setup lang="ts">
import { computed } from 'vue';
import { route } from '../../lib/router';

const TABS = [
  {
    href: '/',
    label: 'Beranda',
    match: (path: string) => path === '/',
    icon: 'home',
  },
  {
    href: '/katalog',
    label: 'Katalog',
    match: (path: string) => path === '/katalog' || path.startsWith('/katalog/'),
    icon: 'grid',
  },
  {
    href: '/order',
    label: 'Pesan',
    match: (path: string) => path === '/order' || path.startsWith('/order/'),
    icon: 'plus',
  },
  {
    href: '/kalkulator',
    label: 'Hitung',
    match: (path: string) => path === '/kalkulator',
    icon: 'calculator',
  },
  {
    href: '/lacak',
    label: 'Lacak',
    match: (path: string) => path === '/lacak' || path.startsWith('/lacak/'),
    icon: 'package',
  },
] as const;

const path = computed(() => {
  const raw = route.pathname || '/';
  return raw.length > 1 && raw.endsWith('/') ? raw.slice(0, -1) : raw;
});
</script>

<template>
  <nav class="mobile-tabs" aria-label="Navigasi bawah seluler">
    <div class="mobile-tabs__inner">
      <a
        v-for="tab in TABS"
        :key="tab.href"
        :href="tab.href"
        :aria-current="tab.match(path) ? 'page' : undefined"
        :class="['mobile-tab', { 'is-active': tab.match(path) }]"
      >
        <span v-if="tab.match(path)" class="mobile-tab__rail" aria-hidden="true" />
        <svg
          v-if="tab.icon === 'home'"
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M4 10.5 12 4l8 6.5" />
          <path d="M6 9.5V20h12V9.5" />
        </svg>
        <svg
          v-else-if="tab.icon === 'grid'"
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <rect x="4" y="4" width="6" height="6" rx="1" />
          <rect x="14" y="4" width="6" height="6" rx="1" />
          <rect x="4" y="14" width="6" height="6" rx="1" />
          <rect x="14" y="14" width="6" height="6" rx="1" />
        </svg>
        <svg
          v-else-if="tab.icon === 'plus'"
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="M12 8v8M8 12h8" />
        </svg>
        <svg
          v-else-if="tab.icon === 'calculator'"
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <rect x="5" y="3" width="14" height="18" rx="2" />
          <path d="M8 7h8M8.5 12h0M12 12h0M15.5 12h0M8.5 16h0M12 16h0M15.5 16h0" />
        </svg>
        <svg
          v-else
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
          <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
        </svg>
        <span>{{ tab.label }}</span>
      </a>
    </div>
  </nav>
</template>

<style scoped>
.mobile-tabs {
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 50;
  display: block;
  border-top: 1px solid var(--border);
  background: color-mix(in srgb, var(--bg) 90%, transparent);
  backdrop-filter: blur(16px);
  padding-bottom: env(safe-area-inset-bottom, 0px);
  transform: translateZ(0);
}
.mobile-tabs__inner {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  width: min(32rem, 100%);
  height: 56px;
  margin: 0 auto;
}
.mobile-tab {
  position: relative;
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  color: var(--text-secondary);
  font-size: 10.5px;
  font-weight: 500;
  line-height: 1;
  text-decoration: none;
  transition: color 150ms ease;
}
.mobile-tab:hover { color: var(--text-primary); }
.mobile-tab.is-active { color: var(--accent); font-weight: 600; }
.mobile-tab svg { width: 18px; height: 18px; }
.mobile-tab__rail {
  position: absolute;
  top: 0;
  width: 26px;
  height: 2px;
  border-radius: 999px;
  background: var(--accent);
}
@media (min-width: 768px) {
  .mobile-tabs { display: none; }
}
</style>
