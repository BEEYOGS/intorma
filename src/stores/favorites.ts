/**
 * Layanan favorit yang disimpan pelanggan di perangkatnya.
 */
import { computed, readonly, ref } from 'vue';

const KEY = 'intorma-favorites';

function read(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

const ids = ref<string[]>(typeof window !== 'undefined' ? read() : []);

export const favoriteIds = readonly(ids);
export const favoriteCount = computed(() => ids.value.length);

export function isFavorite(serviceId: string): boolean {
  return ids.value.includes(serviceId);
}

export function toggleFavorite(serviceId: string): boolean {
  const next = ids.value.includes(serviceId)
    ? ids.value.filter((id) => id !== serviceId)
    : [...ids.value, serviceId];
  ids.value = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Abaikan storage yang diblokir.
  }
  return next.includes(serviceId);
}
