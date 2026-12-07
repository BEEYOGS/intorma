<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { optionPriceLabel, priceLabel } from '../../lib/pricing';
import { rupiah } from '../../lib/format';
import type { Service } from '../../lib/types';
import GeistFrame from '../components/ui/GeistFrame.vue';
import Magnet from '../components/vuebits/Magnet.vue';
import SpotlightCard from '../components/vuebits/SpotlightCard.vue';
import { ensureBootstrap, useBootstrap, useFavorites } from '../lib/bootstrap';
import { route } from '../lib/router';
import { usePreferences } from '../lib/preferences';

type CategoryFilter = 'all' | 'design' | 'print' | 'other' | 'favorites';
type BudgetFilter = 'all' | 'under100' | '100to300' | 'over300';
type SortKey = 'recommended' | 'cheapest' | 'fastest';

const CATEGORY_FILTERS: Array<{ value: CategoryFilter; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'design', label: 'Desain' },
  { value: 'print', label: 'Cetak' },
  { value: 'other', label: 'Lainnya' },
  { value: 'favorites', label: 'Favorit' },
];

const BUDGET_FILTERS: Array<{ value: BudgetFilter; label: string }> = [
  { value: 'all', label: 'Semua harga' },
  { value: 'under100', label: 'Di bawah 100rb' },
  { value: '100to300', label: '100rb – 300rb' },
  { value: 'over300', label: 'Di atas 300rb' },
];

const SORT_OPTIONS: Array<{ value: SortKey; label: string }> = [
  { value: 'recommended', label: 'Rekomendasi' },
  { value: 'cheapest', label: 'Termurah' },
  { value: 'fastest', label: 'Tercepat' },
];

const { services } = useBootstrap();
const { isDark, reducedMotion } = usePreferences();
const { favorites, isFavorite, toggleFavorite } = useFavorites();

onMounted(() => {
  ensureBootstrap();
});

function categoryFromQuery(): CategoryFilter {
  const value = new URLSearchParams(route.search).get('kategori');
  return value === 'design' || value === 'print' || value === 'other' ? value : 'all';
}

const query = ref('');
const category = ref<CategoryFilter>(categoryFromQuery());
const budget = ref<BudgetFilter>('all');
const sort = ref<SortKey>('recommended');
const detail = ref<Service | null>(null);

watch(
  () => route.search,
  () => {
    category.value = categoryFromQuery();
  },
);

const counts = computed(() => {
  const list = services.filter((service) => service.active);
  return {
    all: list.length,
    design: list.filter((service) => service.category === 'design').length,
    print: list.filter((service) => service.category === 'print').length,
    other: list.filter((service) => service.category === 'other').length,
    favorites: list.filter((service) => favorites.value.includes(service.id)).length,
  } satisfies Record<CategoryFilter, number>;
});

const filtered = computed(() => {
  const keyword = query.value.trim().toLowerCase();
  const items = services.filter((service) => {
    if (!service.active) return false;
    if (category.value !== 'all' && category.value !== 'favorites' && service.category !== category.value) {
      return false;
    }
    if (category.value === 'favorites' && !favorites.value.includes(service.id)) return false;

    if (budget.value === 'under100' && (service.price_from <= 0 || service.price_from > 100_000)) return false;
    if (budget.value === '100to300' && (service.price_from < 100_000 || service.price_from > 300_000)) return false;
    if (budget.value === 'over300' && service.price_from <= 300_000) return false;

    if (keyword) {
      const optionText = service.option_groups
        .map((group) => [group.label, group.help ?? '', ...group.options.map((option) => option.label)].join(' '))
        .join(' ');
      const haystack =
        `${service.name} ${service.blurb} ${service.id} ${service.price_note ?? ''} ${optionText}`.toLowerCase();
      if (!haystack.includes(keyword)) return false;
    }
    return true;
  });

  if (sort.value === 'cheapest') {
    return [...items].sort((a, b) => (a.price_from || Number.MAX_SAFE_INTEGER) - (b.price_from || Number.MAX_SAFE_INTEGER));
  }
  if (sort.value === 'fastest') {
    return [...items].sort((a, b) => a.days - b.days || a.sort - b.sort);
  }
  return [...items].sort((a, b) => a.sort - b.sort);
});

const spotlights = computed(() =>
  filtered.value.map((service) => ({
    service,
    orderHref: `/order?layanan=${service.id}`,
  })),
);

const panel = ref<HTMLElement | null>(null);
let lastFocused: HTMLElement | null = null;

function openDetail(service: Service, event: MouseEvent): void {
  lastFocused = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
  detail.value = service;
}

watch(detail, async (service) => {
  if (service) {
    document.body.style.overflow = 'hidden';
    await nextTick();
    panel.value?.focus();
    return;
  }
  document.body.style.overflow = '';
  lastFocused?.focus();
  lastFocused = null;
});

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    if (detail.value) detail.value = null;
    return;
  }
  if (event.key !== 'Tab' || !detail.value || !panel.value) return;

  const items = [...panel.value.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) => element.offsetParent !== null,
  );
  if (!items.length) {
    event.preventDefault();
    return;
  }

  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;

  if (!panel.value.contains(active)) {
    event.preventDefault();
    first.focus();
    return;
  }
  if (event.shiftKey && (active === first || active === panel.value)) {
    event.preventDefault();
    last.focus();
    return;
  }
  if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
};

onMounted(() => document.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown);
  document.body.style.overflow = '';
});

const resetFilters = () => {
  query.value = '';
  category.value = 'all';
  budget.value = 'all';
  sort.value = 'recommended';
};
</script>

<template>
  <main id="konten" class="page-main">
    <GeistFrame class="page-frame">
      <header class="page-head">
        <p class="eyebrow">Katalog</p>
        <h1>Pilih layanan, lihat harga, lalu pesan.</h1>
        <p class="lede">
          Setiap layanan memuat bidang, bahan, dan opsi finishing lengkap dengan tarif tambahan
          yang terbuka.
        </p>
      </header>

      <div class="toolbar">
        <label class="search">
          <span class="sr-only">Cari layanan</span>
          <input v-model="query" type="search" placeholder="Cari layanan, bahan, atau finishing…" />
        </label>

        <div class="chips" role="group" aria-label="Filter kategori">
          <button
            v-for="item in CATEGORY_FILTERS"
            :key="item.value"
            type="button"
            :class="['chip', { 'is-active': category === item.value }]"
            :aria-pressed="category === item.value"
            @click="category = item.value"
          >
            {{ item.label }}
            <span class="chip-count">{{ counts[item.value] }}</span>
          </button>
        </div>

        <div class="selects">
          <select v-model="budget" aria-label="Rentang harga">
            <option v-for="item in BUDGET_FILTERS" :key="item.value" :value="item.value">{{ item.label }}</option>
          </select>
          <select v-model="sort" aria-label="Urutkan layanan">
            <option v-for="item in SORT_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</option>
          </select>
        </div>
      </div>

      <p class="result-count" aria-live="polite">
        {{ filtered.length }} layanan ditampilkan
      </p>

      <div v-if="spotlights.length" class="grid">
        <SpotlightCard
          v-for="entry in spotlights"
          :key="entry.service.id"
          :theme="isDark ? 'dark' : 'light'"
          :intensity="reducedMotion ? 0 : 0.18"
          :spotlight-size="260"
          :border-glow="reducedMotion ? 0 : 0.4"
          :proximity="70"
          :grain="0.04"
          class="catalog-card"
        >
          <div class="card">
            <p class="card-meta">
              <span class="pill">
                {{ entry.service.category === 'design' ? 'Desain' : entry.service.category === 'print' ? 'Cetak' : 'Lainnya' }}
              </span>
              <button
                type="button"
                class="fav"
                :aria-pressed="isFavorite(entry.service.id)"
                :aria-label="isFavorite(entry.service.id) ? `Hapus ${entry.service.name} dari favorit` : `Simpan ${entry.service.name} ke favorit`"
                @click="toggleFavorite(entry.service.id)"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" :class="{ 'is-on': isFavorite(entry.service.id) }">
                  <path
                    d="M12 20s-7-4.4-7-9.3A4.2 4.2 0 0 1 12 7.6 4.2 4.2 0 0 1 19 10.7C19 15.6 12 20 12 20Z"
                  />
                </svg>
              </button>
            </p>
            <h2>{{ entry.service.name }}</h2>
            <p class="blurb">{{ entry.service.blurb }}</p>
            <p class="price">{{ priceLabel(entry.service) }}</p>
            <p class="days">Estimasi ± {{ entry.service.days }} hari kerja</p>
            <div class="card-actions">
              <Magnet :magnet-strength="4" :max-offset="3" :padding="60" :scale="1.02" :disabled="reducedMotion">
                <a :href="entry.orderHref" class="btn-primary">Pesan</a>
              </Magnet>
              <button type="button" class="btn-ghost" @click="openDetail(entry.service, $event)">Rincian</button>
            </div>
          </div>
        </SpotlightCard>
      </div>

      <div v-else class="empty">
        <p>Tidak ada layanan yang cocok dengan filter ini.</p>
        <button type="button" class="btn-ghost" @click="resetFilters">Reset filter</button>
      </div>
    </GeistFrame>

    <Teleport to="body">
      <div v-if="detail" class="modal" role="dialog" aria-modal="true" :aria-labelledby="`detail-${detail.id}`" @click.self="detail = null">
      <div ref="panel" class="modal-panel" tabindex="-1">
        <header class="modal-head">
          <div>
            <p class="pill">
              {{ detail.category === 'design' ? 'Desain' : detail.category === 'print' ? 'Cetak' : 'Lainnya' }}
            </p>
            <h2 :id="`detail-${detail.id}`">{{ detail.name }}</h2>
          </div>
          <button type="button" class="btn-ghost" aria-label="Tutup rincian" @click="detail = null">Tutup</button>
        </header>

        <p class="blurb">{{ detail.blurb }}</p>
        <dl class="facts">
          <div><dt>Harga</dt><dd>{{ priceLabel(detail) }}</dd></div>
          <div><dt>Estimasi</dt><dd>± {{ detail.days }} hari kerja</dd></div>
          <div v-if="detail.price_from > 0"><dt>Mulai dari</dt><dd>{{ rupiah(detail.price_from) }}</dd></div>
        </dl>
        <p v-if="detail.price_note" class="note">{{ detail.price_note }}</p>

        <div v-for="group in detail.option_groups ?? []" :key="group.code" class="group">
          <h3>{{ group.label }}</h3>
          <p v-if="group.help" class="group-help">{{ group.help }}</p>
          <ul>
            <li v-for="option in group.options" :key="option.code">
              <span>{{ option.label }}</span>
              <span class="mono">{{ optionPriceLabel(detail, option) }}</span>
            </li>
          </ul>
        </div>

        <footer class="modal-foot">
          <a :href="`/order?layanan=${detail.id}`" class="btn-primary">Pesan layanan ini</a>
        </footer>
        </div>
      </div>
    </Teleport>
  </main>
</template>

<style scoped>
.page-main { flex: 1; }
.page-frame { padding: 0 32px 64px; }
.page-head { padding: 48px 0 28px; }
.eyebrow {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--text-muted);
}
.page-head h1 {
  margin: 10px 0 10px;
  max-width: 20ch;
  font-family: var(--font-display);
  font-size: clamp(1.75rem, 4vw, 2.5rem);
  font-weight: 500;
  letter-spacing: -0.04em;
  line-height: 1.05;
}
.lede { margin: 0; max-width: 60ch; font-size: 0.875rem; line-height: 1.65; color: var(--text-secondary); }

.toolbar { display: grid; gap: 12px; padding: 16px 0; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
.search input, .selects select {
  width: 100%;
  height: 38px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg);
  color: var(--text-primary);
  font-size: 0.8438rem;
}
.search input:focus-visible, .selects select:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg);
  color: var(--text-secondary);
  font-size: 0.7813rem;
  cursor: pointer;
  transition: color 160ms ease, border-color 160ms ease, background 160ms ease;
}
.chip:hover { color: var(--text-primary); border-color: var(--border-strong); }
.chip.is-active { border-color: var(--accent); color: var(--accent); background: var(--accent-soft); }
.chip-count { font-family: var(--font-mono); font-size: 0.6875rem; opacity: 0.75; }
.selects { display: grid; gap: 8px; grid-template-columns: 1fr 1fr; }
.result-count { margin: 16px 0; font-size: 0.7813rem; color: var(--text-muted); }

.grid { display: grid; gap: 14px; grid-template-columns: 1fr; }
.catalog-card { padding: 0; }
.card { display: flex; flex: 1; flex-direction: column; gap: 8px; padding: 20px; }
.card-meta { display: flex; align-items: center; justify-content: space-between; margin: 0; }
.pill {
  display: inline-block;
  margin: 0;
  padding: 2px 8px;
  border: 1px solid var(--border);
  border-radius: 999px;
  font-family: var(--font-mono);
  font-size: 0.6563rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-secondary);
}
.fav { border: 0; background: none; padding: 2px; cursor: pointer; color: var(--text-muted); }
.fav svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.6; }
.fav svg.is-on { fill: var(--accent); stroke: var(--accent); }
.fav:hover { color: var(--accent); }
.card h2 { margin: 0; font-family: var(--font-display); font-size: 1.0313rem; font-weight: 600; letter-spacing: -0.02em; }
.blurb { margin: 0; font-size: 0.8125rem; line-height: 1.55; color: var(--text-secondary); }
.price { margin: 2px 0 0; font-family: var(--font-mono); font-size: 0.8125rem; color: var(--text-primary); }
.days { margin: 0; font-size: 0.75rem; color: var(--text-muted); }
.card-actions { display: flex; gap: 8px; margin-top: auto; padding-top: 6px; }
.btn-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 34px;
  padding: 0 14px;
  border-radius: var(--radius-md);
  background: var(--text-primary);
  color: var(--bg);
  font-size: 0.8125rem;
  font-weight: 500;
  text-decoration: none;
  transition: background 160ms ease, color 160ms ease;
}
.btn-primary:hover { background: var(--accent); color: #fff; }
.btn-ghost {
  height: 34px;
  padding: 0 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg);
  color: var(--text-primary);
  font-size: 0.8125rem;
  cursor: pointer;
}
.btn-ghost:hover { border-color: var(--border-strong); background: var(--surface-hover); }
.empty { display: grid; justify-items: start; gap: 12px; padding: 48px 0; color: var(--text-secondary); }

.modal {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgb(0 0 0 / 0.38);
  backdrop-filter: blur(3px);
}
.modal-panel:focus { outline: none; }
.modal-panel {
  width: min(560px, 100%);
  max-height: 86dvh;
  overflow: auto;
  display: grid;
  gap: 14px;
  padding: 24px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: 0 24px 60px rgb(0 0 0 / 0.18);
}
.modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.modal-head h2 { margin: 8px 0 0; font-family: var(--font-display); font-size: 1.25rem; font-weight: 600; letter-spacing: -0.02em; }
.facts { display: flex; flex-wrap: wrap; gap: 8px 24px; margin: 0; }
.facts div { display: grid; gap: 1px; }
.facts dt { font-size: 0.6875rem; color: var(--text-muted); }
.facts dd { margin: 0; font-size: 0.8125rem; color: var(--text-primary); }
.note { margin: 0; font-size: 0.7813rem; line-height: 1.6; color: var(--text-secondary); }
.group { display: grid; gap: 6px; }
.group h3 { margin: 0; font-size: 0.8125rem; font-weight: 600; }
.group-help { margin: 0; font-size: 0.75rem; color: var(--text-muted); }
.group ul { margin: 0; padding: 0; list-style: none; display: grid; }
.group li {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 6px 0;
  border-top: 1px solid var(--border);
  font-size: 0.7813rem;
  color: var(--text-secondary);
}
.mono { font-family: var(--font-mono); color: var(--text-primary); }
.modal-foot { display: flex; justify-content: flex-end; }
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

@media (max-width: 640px) {
  .page-frame { padding: 0 20px 48px; }
  .page-head { padding: 32px 0 22px; }
}
@media (min-width: 720px) {
  .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .toolbar { grid-template-columns: 1fr auto; align-items: center; }
  .selects { grid-template-columns: 160px 160px; }
  .chips { grid-column: 1 / -1; }
}
@media (min-width: 1040px) {
  .grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
