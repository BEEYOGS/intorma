/**
 * Menghitung progres animasi [0, 1] secara aman untuk callback `requestAnimationFrame`.
 *
 * Pada Chromium, timestamp `now` dari rAF dapat sedikit lebih kecil daripada
 * `performance.now()` yang dipanggil tepat sebelum penjadwalan frame. Tanpa
 * batas bawah `0`, easing kubik `1 - (1 - t)^3` bernilai negatif dan
 * `Math.round(-0.01)` menghasilkan `-0` yang dirender sebagai `"-0"` oleh
 * `toLocaleString('id-ID')`.
 */
export function clampAnimationProgress(now: number, start: number, durationMs: number): number {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return 1;
  const raw = (now - start) / durationMs;
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return raw >= 1 ? 1 : raw;
}

/** Normalisasi `-0` JavaScript menjadi `+0` agar tidak pernah dirender sebagai `"-0"`. */
export function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

/** Interpolasi nilai ease-out kubik yang terjamin aman dari overshoot negatif dan `-0`. */
export function easeOutCubicValue(from: number, to: number, progress: number): number {
  const t = Math.max(0, Math.min(1, progress));
  const eased = 1 - Math.pow(1 - t, 3);
  return normalizeZero(from + (to - from) * eased);
}
