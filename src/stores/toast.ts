/**
 * Notifikasi ringkas (sukses/galat/info) yang muncul di pojok kanan atas.
 * Satu pesan baru menggantikan yang lama agar layar tidak tertumpuk.
 */
import { readonly, ref } from 'vue';

export type ToastTone = 'info' | 'success' | 'error' | 'warning';

export interface ToastMessage {
  id: number;
  tone: ToastTone;
  title: string;
  detail?: string;
}

const current = ref<ToastMessage | null>(null);
let timer: ReturnType<typeof setTimeout> | null = null;
let seq = 0;

export const activeToast = readonly(current);

export function dismissToast(): void {
  current.value = null;
  if (timer) clearTimeout(timer);
  timer = null;
}

export function toast(title: string, options: { tone?: ToastTone; detail?: string; ttl?: number } = {}): void {
  dismissToast();
  seq += 1;
  current.value = { id: seq, tone: options.tone ?? 'info', title, detail: options.detail };
  timer = setTimeout(dismissToast, options.ttl ?? (options.tone === 'error' ? 6_000 : 4_200));
}

export const notify = {
  success: (title: string, detail?: string) => toast(title, { tone: 'success', detail }),
  error: (title: string, detail?: string) => toast(title, { tone: 'error', detail }),
  info: (title: string, detail?: string) => toast(title, { tone: 'info', detail }),
  warning: (title: string, detail?: string) => toast(title, { tone: 'warning', detail }),
};

/** Ubah galat apa pun menjadi pesan yang layak ditampilkan. */
export function errorMessage(err: unknown, fallback = 'Terjadi kesalahan. Coba lagi.'): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err) return err;
  return fallback;
}
