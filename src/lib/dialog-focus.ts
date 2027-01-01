/**
 * Helper murni untuk menjebak fokus keyboard (Tab / Shift+Tab) di dalam
 * dialog modal. Dipisahkan dari komponen agar kasus tepi — fokus berada di
 * luar dialog, elemen fokus habis, pembungkusan elemen pertama/terakhir —
 * dapat diuji tanpa DOM.
 */
export const DIALOG_FOCUSABLE_SELECTOR = [
  'a[href]:not([tabindex="-1"])',
  'button:not([disabled]):not([tabindex="-1"])',
  'input:not([disabled]):not([tabindex="-1"])',
  'select:not([disabled]):not([tabindex="-1"])',
  'textarea:not([disabled]):not([tabindex="-1"])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * Tentukan indeks elemen fokus tujuan saat Tab ditekan di dalam dialog.
 * - `null` berarti biarkan peramban memindahkan fokus secara alami.
 * - angka berarti panggil `preventDefault()` lalu fokuskan elemen pada indeks itu.
 *
 * `activeIndex = -1` menandakan fokus sedang berada di luar daftar elemen
 * fokus dialog (mis. pada kontainer dialog atau body).
 */
export function resolveDialogTabTarget(
  count: number,
  activeIndex: number,
  shiftKey: boolean,
): number | null {
  if (count <= 0) return null;
  if (shiftKey) {
    if (activeIndex <= 0 || activeIndex >= count) return count - 1;
    return null;
  }
  if (activeIndex < 0 || activeIndex >= count - 1) return 0;
  return null;
}
