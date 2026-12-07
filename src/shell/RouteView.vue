<script setup lang="ts">
/**
 * Pemetaan rute -> halaman. Tabel ini satu-satunya daftar halaman yang ada,
 * jadi rute tak dikenal jatuh ke NotFoundPage dengan tautan yang berguna.
 */
import { computed, defineAsyncComponent, type Component } from 'vue';
import { route } from '../lib/router';
import { bootstrapData } from '../stores/bootstrap';

import HomePage from '../pages/HomePage.vue';
import CatalogPage from '../pages/CatalogPage.vue';
import ServicePage from '../pages/ServicePage.vue';
import CalculatorPage from '../pages/CalculatorPage.vue';
import OrderPage from '../pages/OrderPage.vue';
import TrackPage from '../pages/TrackPage.vue';
import NotaPage from '../pages/NotaPage.vue';
import FaqPage from '../pages/FaqPage.vue';
import ReviewsPage from '../pages/ReviewsPage.vue';
import FavoritesPage from '../pages/FavoritesPage.vue';
import PortalPage from '../pages/PortalPage.vue';
import DownloadPage from '../pages/DownloadPage.vue';
import NotFoundPage from '../pages/NotFoundPage.vue';

const routes: Array<{ match: RegExp; page: Component; props?: (path: string) => Record<string, string> }> = [
  { match: /^\/$/, page: HomePage },
  { match: /^\/katalog$/, page: CatalogPage },
  { match: /^\/layanan\/([^/]+)$/, page: ServicePage, props: (path) => ({ id: decodeURIComponent(path.split('/')[2]) }) },
  { match: /^\/kalkulator$/, page: CalculatorPage },
  { match: /^\/order$/, page: OrderPage },
  { match: /^\/lacak$/, page: TrackPage },
  { match: /^\/lacak\/([^/]+)$/, page: TrackPage, props: (path) => ({ code: decodeURIComponent(path.split('/')[2]) }) },
  { match: /^\/nota\/([^/]+)$/, page: NotaPage, props: (path) => ({ code: decodeURIComponent(path.split('/')[2]) }) },
  { match: /^\/faq$/, page: FaqPage },
  { match: /^\/ulasan$/, page: ReviewsPage },
  { match: /^\/favorit$/, page: FavoritesPage },
  { match: /^\/portal$/, page: PortalPage },
  { match: /^\/masuk$/, page: PortalPage },
  { match: /^\/download$/, page: DownloadPage },
];

const resolved = computed(() => {
  const path = route.path;
  for (const entry of routes) {
    if (entry.match.test(path)) {
      return { page: entry.page, props: entry.props?.(path) ?? {} };
    }
  }
  return { page: NotFoundPage, props: {} };
});
</script>

<template>
  <component :is="resolved.page" v-bind="resolved.props" :key="route.path" />
</template>
