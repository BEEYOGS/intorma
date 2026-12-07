<script setup lang="ts">
/**
 * Katalog layanan publik.
 *
 * Fitur: pencarian teks, filter kategori, pengurutan, dan simpan favorit.
 * Filter kategori disinkronkan ke query string (?kategori=) sehingga tautan dari
 * beranda atau footer langsung membuka tampilan yang benar.
 */
import { computed, ref, watch } from 'vue';
import { Heart, Search, SlidersHorizontal } from '@lucide/vue';
import AppLink from '../shell/AppLink.vue';
import Button from '../components/ui/Button.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import PillFilter from '../components/shop/PillFilter.vue';
import ServiceIllustration from '../components/shop/ServiceIllustration.vue';
import Input from '../components/ui/Input.vue';
import { bootstrapData, bootstrapDegraded, bootstrapLoading, bootstrapError } from '../stores/bootstrap';
import { favoriteIds, toggleFavorite } from '../stores/favorites';
import { notify } from '../stores/toast';
import { priceLabel } from '../lib/pricing';
import { push, queryParam, route } from '../lib/router';
import type { Service } from '../lib/types';

const data = bootstrapData();
const loading = bootstrapLoading;

type SortKey = 'urutan' | 'termurah' | 'tercepat' | 'nama';

const search = ref('');
const category = ref(queryParam('kategori') ?? 'semua');
const sort = ref<SortKey>('urutan');

// Jalur beranda/footer membawa ?kategori=; ikuti perubahan tanpa me-reload.
watch(
  () => route.search,
  () => {
    const next = queryParam('kategori') ?? 'semua';
    if (next !== category.value) category.value = next;
  },
);

watch(category, (next) => {
  const target = next === 'semua' ? '/katalog' : '/katalog?kategori=' + encodeURIComponent(next);
  push(target, { replace: true });
});

const CATEGORY_LABELS: Record<string, string> = {
  design: 'Desain',
  print: 'Cetak & Produksi',
  other: 'Lainnya',
};

const active = computed(() => data.value.services.filter((service) => service.active));

const categoryOptions = computed(() => {
  const counts = new Map<string, number>();
  for (const service of active.value) counts.set(service.category, (counts.get(service.category) ?? 0) + 1);
  const entries = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  return [
    { value: 'semua', label: 'Semua', count: active.value.length },
    ...entries.map(([value, count]) => ({ value, label: CATEGORY_LABELS[value] ?? value, count })),
  ];
});

const results = computed<Service[]>(() => {
  const q = search.value.trim().toLowerCase();
  const filtered = active.value.filter((service) => {
    const inCategory = category.value === 'semua' || service.category === category.value;
    if (!inCategory) return false;
    if (!q) return true;
    const haystack = [service.name, service.blurb, service.price_note, ...(service.option_groups ?? []).flatMap((g) => [g.label, ...g.options.map((o) => o.label)])]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  const sorted = [...filtered];
  switch (sort.value) {
    case 'termurah':
      sorted.sort((a, b) => a.price_from - b.price_from);
      break;
    case 'tercepat':
      sorted.sort((a, b) => a.days - b.days);
      break;
    case 'nama':
      sorted.sort((a, b) => a.name.localeCompare(b.name, 'id'));
      break;
    default:
      sorted.sort((a, b) => a.sort - b.sort);
  }
  return sorted;
});

const SORT_OPTIONS: Array<{ value: SortKey; label: string }> = [
  { value: 'urutan', label: 'Urutan studio' },
  { value: 'termurah', label: 'Termurah' },
  { value: 'tercepat', label: 'Tercepat' },
  { value: 'nama', label: 'Nama A–Z' },
];

function isSaved(id: string): boolean {
  return favoriteIds.value.includes(id);
}

function save(service: Service) {
  const savedNow = toggleFavorite(service.id);
  notify.success(savedNow ? service.name + ' disimpan' : service.name + ' dihapus dari favorit', savedNow ? 'Buka menu Favorit untuk melihat daftarnya.' : undefined);
}

function resetFilters() {
  search.value = '';
  category.value = 'semua';
  sort.value = 'urutan';
}
</script>

<template>
  <div class="catalog route-enter">
    <div class="container-shell">
      <header class="cat-head">
        <p class="cat-eyebrow">Katalog</p>
        <h1 class="cat-title">{{ active.length }} layanan siap dipesan.</h1>
        <p class="cat-copy">
          Setiap layanan memakai model harga yang sesuai dengan prosesnya: paket desain, area cetak per m², atau
          satuan cetak. Buka detail untuk melihat opsi dan estimasi biaya penuh.
        </p>
      </header>

      <p v-if="bootstrapDegraded" class="cat-notice">
        Menampilkan data tersimpan karena server belum bisa dihubungi{{ bootstrapError ? ': ' + bootstrapError : '.' }}
      </p>

      <div class="cat-toolbar">
        <label class="cat-search">
          <Search width="15" height="15" aria-hidden="true" />
          <Input v-model="search" type="search" placeholder="Cari layanan, bahan, atau ukuran…" size="sm" />
        </label>
        <PillFilter v-model="category" :options="categoryOptions" aria-label="Filter kategori" />
        <div class="cat-sort">
          <SlidersHorizontal width="13" height="13" aria-hidden="true" />
          <select v-model="sort" class="cat-select" aria-label="Urutkan layanan">
            <option v-for="option in SORT_OPTIONS" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
        </div>
      </div>

      <div v-if="loading && !results.length" class="cat-grid">
        <div v-for="n in 6" :key="n" class="cat-skeleton" />
      </div>

      <EmptyState
        v-else-if="!results.length"
        title="Tidak ada layanan yang cocok"
        description="Coba kata kunci lain, atau kembali ke seluruh katalog."
      >
        <template #action>
          <Button variant="secondary" size="sm" @click="resetFilters">Reset filter</Button>
        </template>
      </EmptyState>

      <div v-else class="cat-grid">
        <article v-for="service in results" :key="service.id" class="service-card">
          <div class="card-art">
            <ServiceIllustration :service-id="service.id" />
            <button
              type="button"
              class="card-save"
              :class="{ saved: isSaved(service.id) }"
              :aria-pressed="isSaved(service.id)"
              :aria-label="isSaved(service.id) ? 'Hapus dari favorit' : 'Simpan ke favorit'"
              @click="save(service)"
            >
              <Heart width="14" height="14" />
            </button>
          </div>

          <div class="card-body">
            <div class="card-meta">
              <span>{{ CATEGORY_LABELS[service.category] ?? service.category }}</span>
              <span aria-hidden="true">·</span>
              <span>± {{ service.days }} hari</span>
            </div>
            <h2 class="card-title">{{ service.name }}</h2>
            <p class="card-blurb">{{ service.blurb }}</p>

            <div class="card-foot">
              <span class="card-price">{{ priceLabel(service) }}</span>
              <div class="card-actions">
                <AppLink :to="'/layanan/' + service.id" class="card-detail">Detail</AppLink>
                <AppLink :to="'/order?layanan=' + service.id" class="card-order">Pesan</AppLink>
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>
  </div>
</template>

<style scoped>
.catalog {
  padding-block: 2rem 3.5rem;
}

.cat-head {
  max-width: 52rem;
  padding-bottom: 1.5rem;
  border-bottom: 1px solid var(--border);
}

.cat-eyebrow {
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-muted);
}

.cat-title {
  margin-top: 0.375rem;
  font-family: var(--font-display);
  font-size: clamp(1.75rem, 4.4vw, 2.75rem);
  font-weight: 600;
  letter-spacing: -0.035em;
  line-height: 1.08;
  color: var(--text-primary);
}

.cat-copy {
  margin-top: 0.625rem;
  font-size: 0.875rem;
  line-height: 1.65;
  color: var(--text-secondary);
  max-width: 62ch;
}

.cat-notice {
  margin-top: 1rem;
  padding: 0.625rem 0.75rem;
  border-radius: var(--radius-sm);
  border: 1px solid color-mix(in oklab, var(--warning) 34%, transparent);
  background: color-mix(in oklab, var(--warning) 10%, transparent);
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.cat-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.625rem;
  padding-block: 1.25rem;
}

.cat-search {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex: 1 1 260px;
  max-width: 340px;
  padding-inline: 0.625rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: var(--bg);
  color: var(--text-muted);
}

.cat-search :deep(input) {
  border: none;
  box-shadow: none;
  background: transparent;
  padding-inline: 0;
}

.cat-search :deep(input:focus) {
  box-shadow: none;
}

.cat-sort {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  margin-left: auto;
  color: var(--text-muted);
}

.cat-select {
  height: 32px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: var(--bg);
  color: var(--text-primary);
  font-size: 0.75rem;
  padding-inline: 0.5rem;
  cursor: pointer;
}

.cat-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.875rem;
}

@media (min-width: 640px) {
  .cat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (min-width: 1000px) {
  .cat-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.cat-skeleton {
  height: 300px;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--surface-hover);
  animation: pulse 1.5s ease-in-out infinite;
}

@keyframes pulse {
  50% {
    opacity: 0.55;
  }
}

.service-card {
  display: flex;
  flex-direction: column;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--bg);
  overflow: hidden;
  transition:
    border-color 160ms ease,
    transform 200ms var(--motion-ease),
    box-shadow 200ms ease;
}

.service-card:hover {
  border-color: var(--border-strong);
  transform: translateY(-2px);
  box-shadow: var(--shadow-card);
}

.card-art {
  position: relative;
  height: 132px;
  padding: 18px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-subtle);
  color: var(--text-primary);
}

.card-save {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-muted);
  cursor: pointer;
  transition: color 140ms ease, border-color 140ms ease;
}

.card-save:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.card-save.saved {
  color: var(--danger);
  border-color: color-mix(in oklab, var(--danger) 36%, transparent);
}

.card-save.saved :deep(svg) {
  fill: currentColor;
}

.card-body {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  padding: 0.875rem;
  flex: 1;
}

.card-meta {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.card-title {
  font-size: 0.9375rem;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--text-primary);
}

.card-blurb {
  font-size: 0.8125rem;
  line-height: 1.55;
  color: var(--text-secondary);
  flex: 1;
}

.card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-top: 0.5rem;
  padding-top: 0.625rem;
  border-top: 1px solid var(--border);
}

.card-price {
  font-family: var(--font-mono);
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
}

.card-actions {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

.card-detail,
.card-order {
  display: inline-flex;
  align-items: center;
  height: 28px;
  padding-inline: 0.5625rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 500;
  text-decoration: none;
  transition:
    background-color 140ms ease,
    color 140ms ease,
    border-color 140ms ease;
}

.card-detail {
  border: 1px solid var(--border);
  color: var(--text-secondary);
}

.card-detail:hover {
  border-color: var(--border-strong);
  color: var(--text-primary);
}

.card-order {
  background: var(--text-primary);
  border: 1px solid var(--text-primary);
  color: var(--bg);
}

.card-order:hover {
  opacity: 0.86;
}
</style>
