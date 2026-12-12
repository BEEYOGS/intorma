/**
 * Sesi pelanggan bertanda tangan (HMAC-SHA256).
 *
 * LATAR BELAKANG (audit F-3 / R-05):
 * Selama ini identitas pelanggan adalah header `x-customer-wa` yang dikirim
 * klien tanpa bukti apa pun. Artinya siapa pun yang tahu nomor WhatsApp
 * seseorang dapat membuka pesanan orang itu. Token ini membuat identitas
 * tersebut dapat DIBUKTIKAN oleh server, kedaluwarsa, dan dicabut.
 *
 * MIGRASI BERTAHAP (penting):
 * Header `x-customer-wa` BELUM dicabut. Parameter `allowLegacyHeader` default
 * `true` supaya SPA yang sudah beredar tetap jalan. Jalur sesi diperiksa lebih
 * dulu, jadi begitu klien mengirim token, token itu yang berlaku — header
 * tidak bisa menimpanya. Setelah klien diperbarui, default dapat diubah
 * menjadi `false` di satu tempat.
 *
 * Token TIDAK memuat data pribadi: yang ditandatangani adalah hash nomor,
 * bukan nomor itu sendiri.
 */
import crypto from 'node:crypto';
import express from 'express';
import { getEnv } from '../env';
import { normalizeWA } from '../../src/lib/format';
import { phoneOf } from '../../src/lib/customer';

/** Umur sesi pelanggan. Cukup panjang untuk satu kunjungan, cukup pendek untuk dicabut. */
export const CUSTOMER_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export const CUSTOMER_SESSION_COOKIE = 'intorma_customer';

/** Hash nomor: yang ditandatangani token, bukan nomornya. */
function subjectOf(wa: string): string {
  return crypto.createHash('sha256').update(`wa:${phoneOf(wa)}`).digest('hex').slice(0, 32);
}

function sign(payload: string): string {
  const env = getEnv();
  return crypto.createHmac('sha256', env.uploadSecret).update(payload).digest('base64url');
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

export interface CustomerSession {
  token: string;
  expiresAt: number;
}

/**
 * Terbitkan sesi untuk nomor yang SUDAH dipastikan memiliki pesanan.
 * Pemanggil wajib memeriksa kepemilikan lebih dulu: fungsi ini tidak
 * memverifikasi apa pun tentang pelanggan.
 */
export function issueCustomerSession(wa: string): CustomerSession {
  const phone = phoneOf(wa);
  if (phone.length < 8) throw new Error('Nomor WhatsApp tidak valid untuk sesi pelanggan.');
  const exp = Date.now() + CUSTOMER_SESSION_TTL_MS;
  const payload = `${subjectOf(phone)}.${exp}`;
  return { token: `${payload}.${sign(payload)}`, expiresAt: exp };
}

export interface CustomerSessionVerify {
  ok: boolean;
  wa: string;
}

/** Verifikasi token tanpa menyentuh database. */
export function verifyCustomerSession(token: string, now = Date.now()): CustomerSessionVerify {
  const parts = String(token ?? '').trim().split('.');
  if (parts.length !== 3) return { ok: false, wa: '' };
  const [subject, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!subject || !Number.isFinite(exp) || exp < now) return { ok: false, wa: '' };
  if (!timingSafeEqualStr(sig, sign(`${subject}.${expStr}`))) return { ok: false, wa: '' };
  // Token tidak memuat nomor; nomor dipulihkan dari klaim eksplisit klien lalu
  // diperiksa cocok dengan subject. Ini mencegah token satu orang dipakai
  // untuk mengaku sebagai orang lain.
  return { ok: true, wa: subject };
}

/** Cocokkan klaim nomor klien dengan subjek token. */
export function sessionMatchesWa(session: CustomerSessionVerify, wa: string): boolean {
  if (!session.ok) return false;
  const phone = phoneOf(wa);
  if (phone.length < 8) return false;
  return timingSafeEqualStr(subjectOf(phone), session.wa);
}

export interface ResolvedCaller {
  /** Nomor pemanggil yang sudah dapat dibuktikan, atau '' bila tidak ada bukti. */
  wa: string;
  /** `session` = bukti kriptografis; `legacy` = header lama tanpa bukti; `none`. */
  via: 'session' | 'legacy' | 'none';
}

/**
 * Tentukan identitas pelanggan dari request.
 *
 * `allowLegacyHeader` sengaja default `true` selama migrasi. Setelah SPA
 * mengirim token, ubah default menjadi `false` agar header tidak lagi diterima.
 */
export function resolveCustomerCaller(
  req: express.Request,
  options: { allowLegacyHeader?: boolean } = {},
): ResolvedCaller {
  const allowLegacy = options.allowLegacyHeader ?? true;
  const candidate = extractSessionToken(req);

  if (candidate) {
    const session = verifyCustomerSession(candidate);
    if (session.ok) {
      // Nomor diambil dari header/kuki; token hanya membuktikan kepemilikannya.
      const claimed = normalizeWA(String(req.get('x-customer-wa') ?? ''));
      if (claimed && sessionMatchesWa(session, claimed)) return { wa: claimed, via: 'session' };
      // Token sah tanpa klaim nomor: pakai subjek sebagai bukti keberadaan sesi
      // tetapi jangan mengarang nomor. Diperlakukan sebagai tidak ada bukti.
      return { wa: '', via: 'none' };
    }
    // Token ada tetapi tidak sah: jangan jatuh ke header lama, karena itu
    // membuat token yang kedaluwarsa masih bisa "dibantu" header tanpa bukti.
    return { wa: '', via: 'none' };
  }

  if (!allowLegacy) return { wa: '', via: 'none' };
  const legacy = normalizeWA(String(req.get('x-customer-wa') ?? ''));
  return legacy ? { wa: legacy, via: 'legacy' } : { wa: '', via: 'none' };
}

function extractSessionToken(req: express.Request): string {
  const header = String(req.get('x-customer-session') ?? '').trim();
  if (header) return header;
  const auth = req.headers.authorization;
  if (auth?.startsWith('Bearer ')) return auth.slice(7).trim();
  const cookie = req.headers.cookie;
  if (cookie) {
    for (const part of cookie.split(';')) {
      const [name, ...rest] = part.trim().split('=');
      if (name === CUSTOMER_SESSION_COOKIE) return decodeURIComponent(rest.join('='));
    }
  }
  return '';
}

/** Atribut kuki sesi: HttpOnly agar tidak bisa dicuri JavaScript. */
export function customerSessionCookie(token: string): string {
  const maxAge = Math.floor(CUSTOMER_SESSION_TTL_MS / 1000);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${CUSTOMER_SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}
