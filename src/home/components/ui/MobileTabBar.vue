<script setup lang="ts">
import { computed, h } from 'vue';
import Dock from '../vuebits/Dock.vue';
import type { DockItemData } from '../vuebits/Dock.vue';
import { route } from '../../lib/router';
import { usePreferences } from '../../lib/preferences';

const { isDark, reducedMotion } = usePreferences();

function icon(paths: string[]) {
  return h(
    'svg',
    {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.75,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
    },
    paths.map((d) => h('path', { d })),
  );
}

const TABS = [
  { href: '/', label: 'Beranda', icon: icon(['M4 10.5 12 4l8 6.5', 'M6 9.5V20h12V9.5']) },
  { href: '/katalog', label: 'Katalog', icon: icon(['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h6v6h-6z']) },
  { href: '/order', label: 'Pesan', icon: icon(['M12 5v14M5 12h14']) },
  { href: '/kalkulator', label: 'Hitung', icon: icon(['M6 3h12v18H6z', 'M9 7h6', 'M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01']) },
  { href: '/lacak', label: 'Lacak', icon: icon(['m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3', 'm4 7.5 8 4.5 8-4.5M12 12v9']) },
];

const path = computed(() => {
  const raw = route.pathname || '/';
  return raw.length > 1 && raw.endsWith('/') ? raw.slice(0, -1) : raw;
});

const active = (href: string) =>
  href === '/' ? path.value === '/' : path.value === href || path.value.startsWith(`${href}/`);

const items = computed<DockItemData[]>(() =>
  TABS.map((tab) => ({
    label: tab.label,
    icon: tab.icon,
    href: tab.href,
    active: active(tab.href),
  })),
);
</script>

<template>
  <nav class="mobile-dock" aria-label="Navigasi bawah">
    <Dock
      :items="items"
      position="bottom"
      :theme="isDark ? 'dark' : 'light'"
      :base-item-size="40"
      :magnification="56"
      :distance="140"
      :gap="6"
      :roundness="12"
      :show-labels="true"
      :show-indicators="true"
      :bounce="!reducedMotion"
      :tiles="true"
      :auto-hide="false"
    />
  </nav>
</template>

<style scoped>
.mobile-dock {
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 50;
  height: calc(74px + env(safe-area-inset-bottom, 0px));
  padding-bottom: env(safe-area-inset-bottom, 0px);
  pointer-events: none;
}
.mobile-dock :deep(.dock) {
  bottom: 8px;
  pointer-events: auto;
}
@media (min-width: 1024px) {
  .mobile-dock { display: none; }
}
</style>
