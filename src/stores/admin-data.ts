/**
 * Data konsol: satu permintaan /api/admin/dashboard untuk semua halaman.
 *
 * Komposisi:
 * - `useAdminData()` mengembalikan state bersama (pesanan, layanan, promo,
 *   ulasan, pelanggan, pengaturan, audit) plus aksi muat ulang & pembaruan;
 * - bernama modul, bukan per-komponen, supaya berpindah menu tidak memuat
 *   ulang seluruh data dan angka yang tampil tetap konsisten;
 * - setiap aksi pembaruan mengembalikan pesan error yang bisa ditampilkan
 *   pemanggil (tidak menelan galat diam-diam).
 */
import { computed, readonly, ref } from 'vue';
import { api, ApiError, type AdminDashboardResponse } from '../lib/api';
import { invalidateAdminSession } from './session';

const dashboard = ref<AdminDashboardResponse | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);
const lastLoadedAt = ref<Date | null>(null);

export const adminData = readonly(dashboard);
export const adminLoading = readonly(loading);
export const adminError = readonly(error);
export const adminLastLoadedAt = readonly(lastLoadedAt);

let inflight: Promise<void> | null = null;

function describe(cause: unknown): string {
  if (cause instanceof ApiError) {
    return cause.status === 401 ? 'Sesi konsol berakhir. Silakan masuk lagi.' : cause.message;
  }
  return cause instanceof Error ? cause.message : 'Gagal menghubungi server.';
}

function handleAuthError(cause: unknown): boolean {
  if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
    invalidateAdminSession();
    return true;
  }
  return false;
}

export async function loadAdminData(options: { force?: boolean } = {}): Promise<void> {
  if (inflight) return inflight;
  if (dashboard.value && !options.force) return;
  inflight = (async () => {
    loading.value = true;
    try {
      const next = await api.adminDashboard();
      dashboard.value = {
        ...next,
        orders: next.orders ?? [],
        services: next.services ?? [],
        promos: next.promos ?? [],
        reviews: next.reviews ?? [],
        customers: next.customers ?? [],
        audits: next.audits ?? [],
        messageUnread: next.messageUnread ?? {},
      };
      lastLoadedAt.value = new Date();
      error.value = null;
    } catch (cause) {
      if (handleAuthError(cause)) return;
      error.value = describe(cause);
    } finally {
      loading.value = false;
      inflight = null;
    }
  })();
  return inflight;
}

export function useAdminData(): {
  data: typeof dashboard;
  loading: typeof loading;
  error: typeof error;
  lastLoadedAt: typeof lastLoadedAt;
  reload: (options?: { force?: boolean }) => Promise<void>;
  mutate: (fn: (current: AdminDashboardResponse) => AdminDashboardResponse) => void;
} {
  void loadAdminData();
  return {
    data: dashboard,
    loading,
    error,
    lastLoadedAt,
    reload: loadAdminData,
    mutate: (fn) => {
      if (!dashboard.value) return;
      dashboard.value = fn(dashboard.value);
    },
  };
}

export const adminOrders = computed(() => dashboard.value?.orders ?? []);
export const adminServices = computed(() => dashboard.value?.services ?? []);
export const adminPromos = computed(() => dashboard.value?.promos ?? []);
export const adminReviews = computed(() => dashboard.value?.reviews ?? []);
export const adminCustomers = computed(() => dashboard.value?.customers ?? []);
export const adminAudits = computed(() => dashboard.value?.audits ?? []);
export const adminSettings = computed(() => dashboard.value?.settings ?? null);