/**
 * Builder link wa.me aman dengan normalisasi nomor Indonesia.
 */
import { normalizeWA } from './format';

export function buildWaShareUrl(phone: string, text: string): string {
  const wa = normalizeWA(phone) || '6289617607952';
  return `https://wa.me/${wa}?text=${encodeURIComponent(text.trim())}`;
}
