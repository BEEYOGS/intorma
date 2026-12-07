<script setup lang="ts">
import { computed, nextTick, onMounted, shallowRef, watch } from 'vue';
import ClickSpark from './components/vuebits/ClickSpark.vue';
import MobileTabBar from './components/ui/MobileTabBar.vue';
import SiteFooter from './components/ui/SiteFooter.vue';
import SiteHeader from './components/ui/SiteHeader.vue';
import { ensureBootstrap } from './lib/bootstrap';
import { usePreferences } from './lib/preferences';
import { route } from './lib/router';

type PageKey = 'home' | 'catalog' | 'reviews' | 'faq';

const PAGES: Record<PageKey, () => Promise<{ default: unknown }>> = {
  home: () => import('./pages/HomePage.vue'),
  catalog: () => import('./pages/CatalogPage.vue'),
  reviews: () => import('./pages/ReviewsPage.vue'),
  faq: () => import('./pages/FaqPage.vue'),
};

function pageKeyFor(pathname: string): PageKey | null {
  if (pathname === '/') return 'home';
  if (pathname === '/katalog') return 'catalog';
  if (pathname === '/ulasan') return 'reviews';
  if (pathname === '/faq') return 'faq';
  return null;
}

const { isDark, reducedMotion } = usePreferences();
const view = shallowRef<unknown>(null);
const currentKey = computed(() => pageKeyFor(route.pathname));
const sparkColor = computed(() => (isDark.value ? '#3291ff' : '#0070f3'));

async function load(key: PageKey | null): Promise<void> {
  if (!key) {
    view.value = null;
    return;
  }
  const module = await PAGES[key]();
  if (pageKeyFor(route.pathname) !== key) return;
  view.value = module.default;
  await nextTick();
  if (!window.location.hash) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
}

onMounted(() => {
  ensureBootstrap();
  load(currentKey.value);
});

watch(currentKey, (key) => {
  load(key);
});
</script>

<template>
  <div class="shell">
    <a class="skip-link" href="#konten">Lewati ke konten</a>
    <SiteHeader />
    <ClickSpark
      :spark-color="sparkColor"
      :spark-size="9"
      :spark-radius="16"
      :spark-count="8"
      :duration="420"
      :disabled="reducedMotion"
      class="shell-body"
    >
      <component :is="view" v-if="view" />
      <div v-else class="page-loading" role="status">
        <span class="loading-dot" aria-hidden="true"></span>
        <span>Memuat halaman…</span>
      </div>
      <SiteFooter />
      <MobileTabBar />
    </ClickSpark>
  </div>
</template>

<style scoped>
.shell { display: flex; flex-direction: column; min-height: 100dvh; background: var(--bg); color: var(--text-primary); }
.shell-body { display: flex; flex-direction: column; flex: 1; height: auto; }
@media (max-width: 1023px) {
  .shell-body { padding-bottom: calc(74px + env(safe-area-inset-bottom, 0px)); }
}
.skip-link {
  position: absolute;
  left: -9999px;
  top: 8px;
  z-index: 100;
  padding: 8px 14px;
  border-radius: var(--radius-md);
  background: var(--text-primary);
  color: var(--bg);
  font-size: 0.8125rem;
  text-decoration: none;
}
.skip-link:focus-visible { left: 16px; }
.page-loading {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 60dvh;
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 0.75rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.loading-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
  animation: loading-pulse 1.2s ease-in-out infinite;
}
@keyframes loading-pulse {
  0%, 100% { opacity: 0.35; transform: scale(0.8); }
  50% { opacity: 1; transform: scale(1); }
}
@media (prefers-reduced-motion: reduce) {
  .loading-dot { animation: none; }
}
</style>
