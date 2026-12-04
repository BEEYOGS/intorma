/**
 * Validasi input terpusat untuk endpoint API.
 * Tujuan: mengurangi repetisi `String(x ?? '').trim()` dan panjang minimum
 * yang tersebar di banyak route handler.
 */

export function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

export function trim(value: unknown, fallback = ''): string {
  return str(value, fallback).trim();
}

export function trimUpper(value: unknown): string {
  return trim(value).toUpperCase();
}

export function trimSlice(value: unknown, max: number): string {
  return trim(value).slice(0, max);
}

export function toInt(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

export function toNum(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function toBool(value: unknown): boolean {
  return value === true || value === 'true' || value === 1 || value === '1';
}

export function minLength(value: string, min: number): boolean {
  return value.length >= min;
}

export function hasMinLength(value: unknown, min: number): boolean {
  return trim(value).length >= min;
}

/** Pastikan body minimal sebuah object (bukan null/array/string). */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
