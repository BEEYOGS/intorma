<script setup lang="ts">
/**
 * Navigasi utama berbasis PillNav (Vue Bits).
 *
 * Adaptasi yang sengaja dibuat:
 * - item aktif dihitung dari rute, bukan dari klik terakhir;
 * - tautan memakai AppLink (lihat MainNavLink) sehingga navigasi tetap SPA dan
 *   masih bisa dibuka di tab baru;
 * - palet warna dipetakan ke token aplikasi lewat variabel --pn-*.
 */
import { computed } from 'vue';
import MainPillNav from '../vue-bits/PillNav/MainPillNav.vue';
import type { NavItem } from '../vue-bits/PillNav/types';
import { route } from '../lib/router';

const props = withDefaults(defineProps<{ items: NavItem[]; theme?: 'light' | 'dark' }>(), { theme: 'light' });

const activeHref = computed(() => {
  const match = props.items.find((item) =>
    item.href === '/' ? route.path === '/' : route.path === item.href || route.path.startsWith(item.href + '/'),
  );
  return match?.href ?? props.items[0]?.href;
});
</script>

<template>
  <MainPillNav :items="items" :active-href="activeHref" :theme="theme" />
</template>

<style>
/*
 * Pemetaan token aplikasi ke variabel PillNav. Ditempatkan global (bukan
 * scoped) karena variabel CSS harus terlihat oleh DOM di dalam PillNav.
 */
.main-pill-nav {
  /* Jarak logo ke pilihan pertama supaya tidak menyatu secara visual. */
  --pn-gap: 12px;
  --pn-solid: transparent;
  --pn-surface: transparent;
  --pn-edge: transparent;
  --pn-rim: var(--border);
  --pn-shadow: none;
  --pn-text: var(--text-secondary);
  --pn-strong: var(--text-primary);
  --pn-pill: var(--text-primary);
  --pn-pill-ink: var(--bg);
  --pn-pill-shadow: none;
  --pn-dot: var(--text-primary);
  --pn-ring: var(--border-strong);
  --pn-row-hover: var(--surface-hover);
  --pn-tile: var(--surface);
  --pn-tile-rim: inset 0 0 0 1px var(--border);
}
</style>
