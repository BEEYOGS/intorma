<script setup lang="ts">
/**
 * Pemetaan rute konsol ke halaman admin. Semua halaman admin dimuat lazy
 * supaya bundel toko tidak ikut menanggung berat konsol.
 */
import { computed, defineAsyncComponent } from 'vue';
import { route } from '../lib/router';

const pages: Record<string, ReturnType<typeof defineAsyncComponent>> = {
  '/admin': defineAsyncComponent(() => import('../pages/admin/AdminOrdersPage.vue')),
  '/admin/pesanan': defineAsyncComponent(() => import('../pages/admin/AdminOrdersPage.vue')),
  '/admin/pemilik': defineAsyncComponent(() => import('../pages/admin/AdminOwnerPage.vue')),
  '/admin/layanan': defineAsyncComponent(() => import('../pages/admin/AdminServicesPage.vue')),
  '/admin/promo': defineAsyncComponent(() => import('../pages/admin/AdminPromosPage.vue')),
  '/admin/ulasan': defineAsyncComponent(() => import('../pages/admin/AdminReviewsPage.vue')),
  '/admin/pelanggan': defineAsyncComponent(() => import('../pages/admin/AdminCustomersPage.vue')),
  '/admin/pembayaran': defineAsyncComponent(() => import('../pages/admin/AdminPaymentsPage.vue')),
  '/admin/inventaris': defineAsyncComponent(() => import('../pages/admin/AdminInventoryPage.vue')),
  '/admin/pengadaan': defineAsyncComponent(() => import('../pages/admin/AdminProcurementPage.vue')),
  '/admin/analitik': defineAsyncComponent(() => import('../pages/admin/AdminAnalyticsPage.vue')),
  '/admin/pengaturan': defineAsyncComponent(() => import('../pages/admin/AdminSettingsPage.vue')),
};

const fallback = defineAsyncComponent(() => import('../pages/admin/AdminOrdersPage.vue'));

const page = computed(() => pages[route.path] ?? fallback);
</script>

<template>
  <component :is="page" :key="route.path" />
</template>
