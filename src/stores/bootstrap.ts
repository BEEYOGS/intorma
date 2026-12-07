/**
 * Data publik (katalog, pengaturan pembayaran, ulasan, aktivitas) yang dimuat
 * sekali saat aplikasi dibuka dan bisa disegarkan dari mana saja.
 *
 * Sebelum respons pertama datang, UI memakai data katalog lokal supaya halaman
 * tetap terbaca (mis. saat offline atau server lambat). Begitu server menjawab,
 * server selalu menang karena harga & ketersediaan adalah milik server.
 */
import { readonly, ref } from 'vue';

import { api, type BootstrapResponse } from '../lib/api';
import { INITIAL_PAYMENT_SETTINGS, INITIAL_REVIEWS, INITIAL_SERVICES } from '../lib/catalog-data';

const fallback: BootstrapResponse = {
  services: INITIAL_SERVICES,
  settings: INITIAL_PAYMENT_SETTINGS,
  reviews: INITIAL_REVIEWS,
  activity: [],
  gateways: {
    midtransEnabled: false,
    midtransEnvironment: 'sandbox',
    driveEnabled: false,
    waProvider: 'fonnte',
    waConfigured: false,
    siteUrl: 'https://in-torma.vercel.app',
    vapidPublicKey: '',
  },
};

const data = ref<BootstrapResponse>(fallback);
const loading = ref(true);
const degraded = ref(false);
const error = ref<string | null>(null);

let inflight: Promise<void> | null = null;

/**
 * Data mentah (tidak deep-readonly) supaya tetap kompatibel dengan tipe domain
 * `Service`/`Review` yang dipakai bersama server. Jangan dimutasi langsung —
 * pakai refreshBootstrap().
 */
export function bootstrapData() {
  return data;
}

export const bootstrapLoading = readonly(loading);
export const bootstrapDegraded = readonly(degraded);
export const bootstrapError = readonly(error);

let tracked: Promise<void> | null = null;

export function refreshBootstrap(): Promise<void> {
  if (tracked) return tracked;
  inflight = (async () => {
    loading.value = true;
    try {
      const next = await api.bootstrap();
      if (Array.isArray(next?.services) && Array.isArray(next?.reviews) && next?.settings) {
        data.value = {
          ...data.value,
          ...next,
          activity: Array.isArray(next.activity) ? next.activity : [],
          gateways: next.gateways ?? data.value.gateways,
        };
        degraded.value = false;
        error.value = null;
      } else {
        degraded.value = true;
        error.value = 'Data katalog dari server tidak valid; menampilkan data tersimpan.';
      }
    } catch (err) {
      // Offline atau server lama dibangun: tetap tampilkan data tersimpan.
      degraded.value = true;
      error.value = err instanceof Error ? err.message : 'Gagal memuat data katalog.';
    } finally {
      loading.value = false;
      inflight = null;
    }
  })();
  tracked = inflight.finally(() => {
    tracked = null;
  });
  return tracked;
}

/** Cari layanan aktif berdasarkan id (hanya dari data yang sudah dimuat). */
export function findService(id: string) {
  return data.value.services.find((service) => service.id === id) ?? null;
}
