/**
 * Express middleware bersama: admin auth check, customer ownership check,
 * request body shape validation.
 */
import crypto from 'node:crypto';
import express from 'express';
import { getEnv } from '../env';
import { badRequest, forbidden, unauthorized } from './responses';
import { resolveCustomerCaller } from './customer-session';

export interface AdminVerifyResult {
  ok: boolean;
  actor: string;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

export function signAdminToken(actor: string): string {
  const env = getEnv();
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const nonce = crypto.randomBytes(8).toString('hex');
  const actorB64 = Buffer.from(actor).toString('base64url');
  const payload = `${actorB64}.${expiresAt}.${nonce}`;
  const sig = crypto.createHmac('sha256', env.adminSecret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyAdminHeader(req: express.Request): AdminVerifyResult {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) return { ok: false, actor: 'admin' };
  const token = auth.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 4) return { ok: false, actor: 'admin' };
  const [actorB64, expStr, nonce, sig] = parts;
  const expiresAt = Number(expStr);
  if (!actorB64 || !Number.isFinite(expiresAt) || expiresAt < Date.now()) {
    return { ok: false, actor: 'admin' };
  }
  const env = getEnv();
  const payload = `${actorB64}.${expStr}.${nonce}`;
  const expected = crypto.createHmac('sha256', env.adminSecret).update(payload).digest('hex');
  if (!timingSafeEqualStr(sig, expected)) return { ok: false, actor: 'admin' };
  try {
    return { ok: true, actor: Buffer.from(actorB64, 'base64url').toString('utf8') || 'admin' };
  } catch {
    return { ok: true, actor: 'admin' };
  }
}

/**
 * Express middleware yang menolak request jika bukan admin terautentikasi.
 * Pakai: `app.use('/api/admin', requireAdmin)`.
 */
export function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const result = verifyAdminHeader(req);
  if (!result.ok) {
    unauthorized(res, 'Token admin tidak valid atau kedaluwarsa.');
    return;
  }
  (req as express.Request & { adminActor?: string }).adminActor = result.actor;
  next();
}

/**
 * Pastikan request body adalah plain object JSON; kalau null/invalid, balas 400.
 */
export function requireJsonBody(req: express.Request, res: express.Response, next: express.NextFunction): void {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    badRequest(res, 'Body harus berupa JSON object.');
    return;
  }
  next();
}

/**
 * Tolak request tanpa identitas pelanggan yang dapat dibuktikan maupun admin.
 *
 * CATATAN: middleware ini tidak dipakai rute mana pun saat ini. Ia diperbaiki
 * agar bila kelak dipakai tidak lagi menerima header `x-customer-wa` kosong
 * sebagai bukti identitas (audit F-3 / R-05).
 */
export function customerOrAdmin(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const isAdmin = verifyAdminHeader(req).ok;
  if (isAdmin) {
    next();
    return;
  }
  if (!resolveCustomerCaller(req).wa) {
    forbidden(res, 'Akses ditolak: tanpa identitas customer atau admin.');
    return;
  }
  next();
}
