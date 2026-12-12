/**
 * Identitas pemanggil untuk percakapan dan notification center.
 *
 * Admin memakai bearer token. Pelanggan memakai nomor WA yang sudah menjadi
 * model akses portal saat ini; route wajib tetap memeriksa kepemilikan
 * percakapan di server. Jangan memakai header ini sebagai bukti keanggotaan
 * tanpa lookup database.
 */
import type express from 'express';
import { normalizeWA } from '../../src/lib/format';
import { verifyAdminHeader } from './middleware';

export interface ChatCaller {
  role: 'admin' | 'customer';
  /** Nomor WA ternormalisasi untuk pelanggan; 'studio' untuk admin. */
  ref: string;
  actor: string;
  isAdmin: boolean;
}

export function resolveChatCaller(req: express.Request): ChatCaller | null {
  const admin = verifyAdminHeader(req);
  if (admin.ok) {
    return { role: 'admin', ref: 'studio', actor: admin.actor, isAdmin: true };
  }
  const wa = normalizeWA(String(req.get('x-customer-wa') ?? ''));
  if (!wa) return null;
  return { role: 'customer', ref: wa, actor: wa, isAdmin: false };
}

export function isConversationId(value: unknown): value is string {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    String(value ?? ''),
  );
}
