/**
 * Express middleware bersama: admin auth check, customer ownership check,
 * request body shape validation.
 */
import crypto from 'node:crypto';
import express from 'express';
import { getEnv } from '../env';
import { isTokenRevoked, refreshRevokedFromDatabase } from './admin-sessions';
import { badRequest, forbidden, unauthorized } from './responses';
import { resolveCustomerCaller } from './customer-session';
import { normalizeRole, rolesHavePermission, type PermissionKey, type RoleKey } from '../../src/lib/rbac';

export interface AdminVerifyResult {
  ok: boolean;
  actor: string;
  /** Penanda unik sesi; dibutuhkan logout untuk mencabut token ini. */
  jti?: string;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

/**
 * Masa berlaku token admin.
 *
 * Sengaja diekspor: nilai ini juga dipakai untuk mencatat sesi, dan tes
 * memeriksa agar umur sesi yang tercatat sama dengan umur token.
 */
export const ADMIN_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface SignedAdminToken {
  token: string;
  jti: string;
  expiresAt: number;
}

/**
 * Buat token admin. Format: `actorB64.exp.jti.sig`.
 *
 * `jti` adalah penanda unik sesi yang IKUT ditandatangani, sehingga logout
 * dapat mencabut satu token tertentu tanpa memengaruhi token lain. Token lama
 * berformat `actorB64.exp.nonce.sig` tetap diterima (lihat verifyAdminHeader).
 */
export function signAdminTokenWithJti(actor: string): SignedAdminToken {
  const env = getEnv();
  const expiresAt = Date.now() + ADMIN_TOKEN_TTL_MS;
  const jti = crypto.randomBytes(12).toString('hex');
  const actorB64 = Buffer.from(actor).toString('base64url');
  const payload = `${actorB64}.${expiresAt}.${jti}`;
  const sig = crypto.createHmac('sha256', env.adminSecret).update(payload).digest('hex');
  return { token: `${payload}.${sig}`, jti, expiresAt };
}

export function signAdminToken(actor: string): string {
  return signAdminTokenWithJti(actor).token;
}

export function verifyAdminHeader(req: express.Request): AdminVerifyResult {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) return { ok: false, actor: 'admin' };
  const token = auth.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 4) return { ok: false, actor: 'admin' };
  const [actorB64, expStr, jti, sig] = parts;
  const expiresAt = Number(expStr);
  if (!actorB64 || !Number.isFinite(expiresAt) || expiresAt < Date.now()) {
    return { ok: false, actor: 'admin' };
  }
  const env = getEnv();
  const payload = `${actorB64}.${expStr}.${jti}`;
  const expected = crypto.createHmac('sha256', env.adminSecret).update(payload).digest('hex');
  if (!timingSafeEqualStr(sig, expected)) return { ok: false, actor: 'admin' };
  /*
   * Token yang sudah logout harus ditolak. `jti` token lama (nonce acak) tidak
   * pernah ada di daftar dicabut, jadi token lama tetap berlaku seperti dulu.
   */
  if (jti && isTokenRevoked(jti)) return { ok: false, actor: 'admin' };
  let actor = 'admin';
  try {
    actor = Buffer.from(actorB64, 'base64url').toString('utf8') || 'admin';
  } catch {
    actor = 'admin';
  }
  return { ok: true, actor, jti };
}

/**
 * Express middleware yang menolak request jika bukan admin terautentikasi.
 * Pakai: `app.use('/api/admin', requireAdmin)`.
 *
 * Menyegarkan daftar sesi yang dicabut lebih dulu (dibatasi TTL di
 * admin-sessions.ts), supaya token yang di-logout di proses/instance lain juga
 * ditolak di sini. Pemanggilan tidak di-await agar request tidak menunggu
 * database saat cache masih segar.
 */
export async function requireAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
): Promise<void> {
  await refreshRevokedFromDatabase();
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

/**
 * Resolusi role untuk request admin (fail-closed).
 *
 * Prioritas:
 * 1. req.adminRoles (sudah dimuat middleware)
 * 2. pemetaan role di store (DB / mode lokal single-admin)
 * 3. bila tidak ditemukan atau DB gagal -> [] (tidak pernah eskalasi ke OWNER)
 */
export async function resolveAdminRoles(req: express.Request): Promise<RoleKey[]> {
  const actor = (req as express.Request & { adminActor?: string }).adminActor;
  const explicit = (req as express.Request & { adminRoles?: unknown }).adminRoles;
  if (Array.isArray(explicit)) {
    const roles = explicit.map(normalizeRole).filter((r): r is RoleKey => Boolean(r));
    if (roles.length > 0) {
      (req as express.Request & { adminRoles?: RoleKey[] }).adminRoles = roles;
      return roles;
    }
  }
  if (!actor) return [];
  try {
    const { storeRepo } = await import('../store');
    const raw = await storeRepo.getAdminRoles(actor);
    const resolved = raw.map(normalizeRole).filter((r): r is RoleKey => Boolean(r));
    (req as express.Request & { adminRoles?: RoleKey[] }).adminRoles = resolved;
    return resolved;
  } catch {
    return [];
  }
}

export function requirePermission(permission: PermissionKey) {
  return async (req: express.Request, res: express.Response, next: express.NextFunction): Promise<void> => {
    await refreshRevokedFromDatabase();
    const auth = verifyAdminHeader(req);
    if (!auth.ok) {
      unauthorized(res, 'Token admin tidak valid atau kedaluwarsa.');
      return;
    }
    (req as express.Request & { adminActor?: string; adminJti?: string }).adminActor = auth.actor;
    (req as express.Request & { adminJti?: string }).adminJti = auth.jti;
    const roles = await resolveAdminRoles(req);
    if (!rolesHavePermission(roles, permission)) {
      forbidden(res, 'Akses ditolak: role Anda tidak memiliki izin untuk tindakan ini.');
      return;
    }
    next();
  };
}

/** Helper inline untuk handler yang membutuhkan salah satu dari beberapa izin. */
export async function checkAdminAnyPermission(
  req: express.Request,
  res: express.Response,
  permissions: readonly PermissionKey[],
): Promise<(AdminVerifyResult & { roles: RoleKey[] }) | null> {
  await refreshRevokedFromDatabase();
  const auth = verifyAdminHeader(req);
  if (!auth.ok) {
    unauthorized(res, 'Token admin tidak valid atau kedaluwarsa.');
    return null;
  }
  (req as express.Request & { adminActor?: string; adminJti?: string }).adminActor = auth.actor;
  (req as express.Request & { adminJti?: string }).adminJti = auth.jti;
  const roles = await resolveAdminRoles(req);
  if (!permissions.some((permission) => rolesHavePermission(roles, permission))) {
    forbidden(res, 'Akses ditolak: role Anda tidak memiliki izin untuk tindakan ini.');
    return null;
  }
  return { ...auth, roles };
}

/** Helper inline untuk handler yang belum memakai middleware chain. */
export async function checkAdminPermission(
  req: express.Request,
  res: express.Response,
  permission: PermissionKey,
): Promise<(AdminVerifyResult & { roles: RoleKey[] }) | null> {
  return checkAdminAnyPermission(req, res, [permission]);
}
