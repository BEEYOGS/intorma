import { reactive, ref } from 'vue';
import { api } from '../../lib/api';
import {
  INITIAL_PAYMENT_SETTINGS,
  INITIAL_REVIEWS,
  INITIAL_SERVICES,
} from '../../lib/catalog-data';
import type { PaymentSettings, Review, Service } from '../../lib/types';

interface BootstrapState {
  services: Service[];
  reviews: Review[];
  settings: PaymentSettings;
}

const FAVORITES_STORAGE_KEY = 'intorma-favorites';

const state = reactive<BootstrapState>({
  services: INITIAL_SERVICES,
  reviews: INITIAL_REVIEWS,
  settings: INITIAL_PAYMENT_SETTINGS,
});

let pending: Promise<void> | null = null;

/** Muat data studio sekali per kunjungan; seed katalog tetap tampil bila API gagal. */
export function ensureBootstrap(): Promise<void> {
  if (pending) return pending;
  pending = api
    .bootstrap()
    .then((data) => {
      if (Array.isArray(data.services) && Array.isArray(data.reviews) && data.settings) {
        state.services = data.services;
        state.reviews = data.reviews;
        state.settings = data.settings;
      }
    })
    .catch((error) => {
      pending = null;
      if (import.meta.env.DEV) console.warn('Bootstrap studio gagal dimuat, memakai seed katalog.', error);
    });
  return pending;
}

export function useBootstrap(): BootstrapState {
  return state;
}

function readFavorites(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(FAVORITES_STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

const favorites = ref<string[]>(readFavorites());

export function useFavorites() {
  const isFavorite = (id: string) => favorites.value.includes(id);

  const toggleFavorite = (id: string) => {
    const next = isFavorite(id) ? favorites.value.filter((item) => item !== id) : [...favorites.value, id];
    favorites.value = next;
    try {
      window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  };

  return { favorites, isFavorite, toggleFavorite };
}
