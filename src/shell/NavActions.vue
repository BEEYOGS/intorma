<script setup lang="ts">
/**
 * Aksi sekunder di kanan navigasi: favorit, tema, portal klien, dan masuk
 * konsol. Setiap tombol selalu memiliki tujuan nyata (tidak ada placeholder).
 */
import { computed } from 'vue';
import { ArrowUpRight, Heart, LayoutGrid } from '@lucide/vue';
import ThemeToggle from './ThemeToggle.vue';
import AppLink from './AppLink.vue';
import { favoriteCount } from '../stores/favorites';
import { customerSession } from '../stores/session';
import { cartQuantity } from '../stores/cart';

const label = computed(() =>
  customerSession.value ? customerSession.value.name.split(' ')[0] : 'Portal',
);
</script>

<template>
  <nav class="nav-actions" aria-label="Aksi cepat">
    <AppLink v-if="cartQuantity > 0" to="/order" class="count-pill" title="Lanjutkan pesanan">
      <LayoutGrid width="14" height="14" />
      <span>{{ cartQuantity }}</span>
    </AppLink>

    <AppLink to="/favorit" class="count-pill" title="Layanan favorit">
      <Heart width="14" height="14" />
      <span v-if="favoriteCount > 0">{{ favoriteCount }}</span>
    </AppLink>

    <ThemeToggle />

    <AppLink to="/portal" class="portal-btn">
      <span>{{ label }}</span>
      <ArrowUpRight width="14" height="14" />
    </AppLink>
  </nav>
</template>

<style scoped>
.nav-actions {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

.count-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  height: 36px;
  min-width: 36px;
  padding-inline: 0.5rem;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-secondary);
  font-family: var(--font-mono);
  font-size: 0.75rem;
  text-decoration: none;
  transition:
    color 150ms ease,
    border-color 150ms ease,
    background-color 150ms ease;
}

.count-pill:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
  background: var(--surface-hover);
}

.portal-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  height: 36px;
  padding-inline: 0.75rem;
  border-radius: 9999px;
  border: 1px solid var(--text-primary);
  background: var(--text-primary);
  color: var(--bg);
  font-size: 0.8125rem;
  font-weight: 500;
  text-decoration: none;
  transition: opacity 150ms ease;
}

.portal-btn:hover {
  opacity: 0.86;
}

@media (max-width: 640px) {
  .portal-btn span {
    display: none;
  }

  .portal-btn {
    padding-inline: 0.625rem;
  }
}
</style>
