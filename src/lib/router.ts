/**
 * Router SPA ringan berbasis riwayat peramban.
 *
 * Tidak memakai vue-router supaya bundel awal tetap kecil dan supaya rute
 * yang tidak dikenal bisa ditangani dengan jelas. Kontraknya:
 * - `push` menulis riwayat lalu memperbarui state reaktif;
 * - peramban kembali/maju (popstate) menyinkronkan ulang;
 * - tautan biasa dengan href internal otomatis ditangkap di AppLink.
 */
import { reactive } from 'vue';

export interface RouteLocation {
  /** Path tanpa query/hash, selalu diawali '/'. */
  path: string;
  /** Sisanya: '?a=1#b'. */
  search: string;
  hash: string;
}

function read(): RouteLocation {
  return {
    path: window.location.pathname || '/',
    search: window.location.search || '',
    hash: window.location.hash || '',
  };
}

const state = reactive<RouteLocation>(read());

function commit() {
  const next = read();
  state.path = next.path;
  state.search = next.search;
  state.hash = next.hash;
  window.dispatchEvent(new CustomEvent('intorma:navigate'));
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', commit);
}

/**
 * Rute reaktif. Tidak dijadikan deep-readonly supaya tipe-nya tetap
 * `RouteLocation` (sama seperti vue-router); jangan ditulis langsung — pakai
 * push()/replace().
 */
export const route: RouteLocation = state;

/** Navigasi internal; URL eksternal diteruskan ke peramban. */
export function push(to: string, options: { replace?: boolean } = {}): void {
  if (/^(https?:|mailto:|tel:)/i.test(to)) {
    window.location.href = to;
    return;
  }
  const url = new URL(to, window.location.origin);
  const next = url.pathname + url.search + url.hash;
  const current = window.location.pathname + window.location.search + window.location.hash;
  if (next === current) return;
  if (options.replace) window.history.replaceState({}, '', next);
  else window.history.pushState({}, '', next);
  commit();
}

export function replace(to: string): void {
  push(to, { replace: true });
}

/** Aktif bila path sama persis, atau (opsional) bila path berada di bawahnya. */
export function isActive(path: string, target: string, prefix = false): boolean {
  if (target === '/') return path === '/';
  return prefix ? path === target || path.startsWith(target + '/') : path === target;
}

/** Hook untuk komponen; membaca route yang sama. */
export function useRoute(): RouteLocation {
  return route;
}

export function queryParam(name: string): string | null {
  return new URLSearchParams(state.search).get(name);
}
