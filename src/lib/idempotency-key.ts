/**
 * Pembangun kunci idempotensi deterministik untuk webhook, antrean WA, dan checkout.
 */
import crypto from 'node:crypto';

export function buildIdempotencyKey(
  namespace: string,
  ...parts: Array<string | number | null | undefined>
): string {
  const ns = String(namespace ?? 'op').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const normalized = parts.map((p) => String(p ?? '').trim()).join('|');
  const hash = crypto.createHash('sha256').update(`${ns}:${normalized}`).digest('hex').slice(0, 24);
  return `${ns}_${hash}`;
}

export function isValidIdempotencyKey(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9_-]+_[a-f0-9]{24}$/.test(value);
}
