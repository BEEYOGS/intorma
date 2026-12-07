<script setup lang="ts">
/**
 * Kerangka halaman publik: navigasi atas, konten rute, aksi mengambang, dan
 * footer. Navigasi dipisah per komponen supaya bisa dipakai ulang di header
 * halaman unduh maupun portal.
 */
import { computed } from 'vue';
import MainNav from './MainNav.vue';
import SiteFooter from './SiteFooter.vue';
import RouteView from './RouteView.vue';
import NavActions from './NavActions.vue';
import ClickSpark from '../vue-bits/ClickSpark/ClickSpark.vue';
import { motionEnabled } from '../stores/preferences';

const navItems = [
  { label: 'Beranda', href: '/' },
  { label: 'Katalog', href: '/katalog' },
  { label: 'Kalkulator', href: '/kalkulator' },
  { label: 'Lacak', href: '/lacak' },
  { label: 'FAQ', href: '/faq' },
  { label: 'Ulasan', href: '/ulasan' },
];

const spark = computed(() => motionEnabled.value);
</script>

<template>
  <div class="site">
    <header class="site-head no-print">
      <div class="container-shell site-head-inner">
        <MainNav :items="navItems" />
        <NavActions />
      </div>
    </header>

    <main class="site-main">
      <RouteView />
    </main>

    <SiteFooter />

    <ClickSpark v-if="spark" :spark-color="'#0070f3'" :spark-size="8" :spark-length="14" :spark-count="6" :duration="420" />
  </div>
</template>

<style scoped>
.site {
  display: flex;
  flex-direction: column;
  min-height: 100dvh;
  background: var(--bg);
}

.site-head {
  position: sticky;
  top: 0;
  z-index: 60;
  padding-block: 0.75rem;
  background: color-mix(in oklab, var(--bg) 82%, transparent);
  backdrop-filter: blur(14px) saturate(140%);
  border-bottom: 1px solid transparent;
  transition: border-color 200ms ease;
}

.site-head-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.site-main {
  flex: 1 1 auto;
  min-height: 60dvh;
}
</style>
