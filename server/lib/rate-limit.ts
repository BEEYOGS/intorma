/**
 * Rate limiter presets — digunakan di route handler untuk mitigasi
 * brute-force, spam, dan abuse. Dipakai dari beberapa file routes/*.
 *
 * - `authLimiter`     — untuk login/admin setup/customer auth: ketat.
 * - `writeLimiter`    — untuk endpoint customer yang menulis record: sedang.
 * - `webhookLimiter`  — untuk webhook Midtrans/WA: longgar agar tidak drop event.
 */
import rateLimit from 'express-rate-limit';

export function authLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { ok: false, error: 'Terlalu banyak percobaan. Coba lagi beberapa menit.' },
  });
}

export function writeLimiter() {
  return rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: 60,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { ok: false, error: 'Permohonan terlalu sering. Harap tunggu sebentar.' },
  });
}

export function webhookLimiter() {
  return rateLimit({
    windowMs: 60 * 1000,
    limit: 240,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { ok: false, error: 'Rate limit exceeded' },
  });
}
