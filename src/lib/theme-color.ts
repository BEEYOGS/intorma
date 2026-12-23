/**
 * Menyelesaikan warna tema untuk kanvas/WebGL.
 *
 * `THREE.Color` tidak mengenal `var(--accent)` - nilainya dianggap model warna
 * tak dikenal dan jatuh ke default sambil memunculkan peringatan konsol. Nilai
 * CSS variable harus dibaca dari dokumen lebih dulu. Di lingkungan tanpa DOM
 * (tes Node, SSR) kembalikan fallback agar tetap deterministik.
 */

const VAR_PATTERN = /^var\(\s*(--[A-Za-z0-9_-]+)\s*(?:,\s*([^)]+))?\)$/;

export function resolveThemeColor(value: string, fallback = '#fafafa'): string {
  const raw = String(value ?? '').trim();
  if (!raw) return fallback;
  const match = raw.match(VAR_PATTERN);
  if (!match) return raw;
  const [, name, inlineFallback] = match;
  const cadangan = (inlineFallback ?? fallback).trim() || fallback;
  if (typeof document === 'undefined' || !document.documentElement) return cadangan;
  const computed = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return computed || cadangan;
}
