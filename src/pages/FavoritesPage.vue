<script setup lang="ts">
/**
 * Layanan yang ditandai pelanggan.
 *
 * Favorit disimpan lokal per perangkat; detail layanan tetap dari bootstrap
 * server sehingga harga dan ketersediaan selalu terbaru.
 */
import { computed } from 'vue';
import { ArrowRight, Heart, ShoppingBag, Trash2 } from '@lucide/vue';
import AppLink from '../shell/AppLink.vue';
import Button from '../components/ui/Button.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import ServiceIllustration from '../components/shop/ServiceIllustration.vue';
import { bootstrapData, findService } from '../stores/bootstrap';
import { favoriteIds, toggleFavorite } from '../stores/favorites';
import { addToCart } from '../stores/cart';
import { notify } from '../stores/toast';
import { priceLabel } from '../lib/pricing';
import type { Service } from '../lib/types';

const data = bootstrapData();

const favorites = computed<Service[]>(() =>
  favoriteIds.value
    .map((id) => findService(id))
    .filter((service): service is Service => Boolean(service)),
);

const missing = computed(() => favoriteIds.value.filter((id) => !data.value.services.some((service) => service.id === id)));

function unfavorite(id: string) {
  toggleFavorite(id);
}

function addFavoriteToCart(service: Service) {
  addToCart(service.id, service.min_qty ?? 1);
  notify.success('Ditambahkan ke keranjang', service.name);
}
</script>

<template>
  <div class="fav-page">
    <header class="fav-head">
      <h1 class="fav-title"><Heart width="18" height="18" /> Favorit</h1>
      <p class="fav-sub">Simpan layanan yang ingin kamu pertimbangkan. Tersimpan di perangkat ini.</p>
    </header>

    <EmptyState
      v-if="!favorites.length"
      title="Belum ada favorit"
      description="Tekan ikon hati pada halaman layanan untuk menyimpannya di sini."
    >
      <template #icon><Heart :size="18" /></template>
      <template #action>
        <AppLink to="/katalog">
          <Button variant="primary" size="sm" :icon-right="ArrowRight">Jelajahi katalog</Button>
        </AppLink>
      </template>
    </EmptyState>

    <ul v-else class="fav-list">
      <li v-for="service in favorites" :key="service.id" class="fav-card">
        <div class="fav-visual">
          <ServiceIllustration :service-id="service.id" />
        </div>
        <div class="fav-body">
          <AppLink :to="'/layanan/' + service.id" class="fav-name">{{ service.name }}</AppLink>
          <p class="fav-blurb">{{ service.blurb }}</p>
          <p class="fav-price">{{ priceLabel(service) }}</p>
          <div class="fav-actions">
            <AppLink :to="'/layanan/' + service.id">
              <Button variant="primary" size="sm" :icon-left="ShoppingBag">Lihat detail</Button>
            </AppLink>
            <Button variant="ghost" size="sm" :icon-left="Trash2" @click="unfavorite(service.id)">Hapus</Button>
          </div>
        </div>
      </li>
    </ul>

    <p v-if="missing.length" class="fav-missing">
      {{ missing.length }} layanan favorit tidak lagi tersedia di katalog dan otomatis disembunyikan.
    </p>
  </div>
</template>

<style scoped>
.fav-page {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  max-width: 820px;
  margin-inline: auto;
  padding: 1rem;
}

.fav-head {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.fav-title {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  font-family: var(--font-display);
  font-size: 1.75rem;
  font-weight: 600;
  letter-spacing: -0.025em;
  color: var(--text-primary);
}

.fav-sub {
  font-size: 0.8125rem;
  color: var(--text-muted);
}

.fav-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}

.fav-card {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  gap: 0.625rem;
  padding: 0.625rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
}

.fav-visual {
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-sm);
  background: var(--bg-subtle);
  overflow: hidden;
}

.fav-body {
  display: flex;
  flex-direction: column;
  gap: 0.1875rem;
  min-width: 0;
}

.fav-name {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-primary);
  text-decoration: none;
}

.fav-blurb {
  font-size: 0.75rem;
  line-height: 1.55;
  color: var(--text-muted);
}

.fav-price {
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  color: var(--text-secondary);
}

.fav-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3125rem;
  margin-top: 0.25rem;
}

.fav-missing {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

</style>
