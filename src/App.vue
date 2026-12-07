<script setup lang="ts">
/**
 * Akar aplikasi: metadata rute, posisi gulir, dan pemilihan kerangka.
 *
 * Keadaan awal (tema, sesi, keranjang, katalog) disiapkan di main.ts sebelum
 * aplikasi dipasang, sehingga setiap halaman sudah melihat data yang benar
 * pada render pertama.
 */
import { onBeforeUnmount, onMounted, watch } from 'vue';
import { useRoute } from './lib/router';
import { applyRouteMeta } from './lib/route-meta';
import SiteShell from './shell/SiteShell.vue';
import AdminGate from './shell/AdminGate.vue';
import CommandPalette from './shell/CommandPalette.vue';
import ToastHost from './components/ui/ToastHost.vue';

const route = useRoute();

function onNavigate() {
  window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
}

onMounted(() => {
  window.addEventListener('intorma:navigate', onNavigate);
});

onBeforeUnmount(() => {
  window.removeEventListener('intorma:navigate', onNavigate);
});

watch(
  () => route.path,
  (path) => applyRouteMeta(path),
  { immediate: true },
);
</script>

<template>
  <ToastHost />
  <CommandPalette />
  <AdminGate v-if="route.path.startsWith('/admin')" />
  <SiteShell v-else />
</template>
