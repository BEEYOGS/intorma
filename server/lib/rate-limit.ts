/**
 * Rate limiter presets — digunakan di route handler untuk mitigasi
 * brute-force, spam, dan abuse. Dipakai dari beberapa file routes/*.
 *
 * - `authLimiter`     — untuk login/admin setup/customer auth: ketat.
 * - `writeLimiter`    — untuk endpoint customer yang menulis record: sedang.
 * - `webhookLimiter`  — untuk webhook Midtrans/WA: longgar agar tidak drop event.
 * - `orderLookupLimiter` — untuk pembacaan pesanan berbasis kode: hanya
 *   kegagalan (401/404) yang dihitung supaya percobaan menebak kode berurutan
 *   berhenti, sementara pelanggan sah yang polling tidak ikut terblokir.
 * - `customerLookupLimiter` — untuk pencarian pesanan dari nomor WA: ketat
 *   agar nomor pelanggan tidak dapat dienumerasi.
 *
 * SEMUA preset memakai `withSharedStore()` (lihat rate-limit-store.ts), bukan
 * MemoryStore bawaan. Alasannya: di Vercel satu permintaan bisa dilayani
 * instance mana pun dan instance daur ulang kapan saja, jadi hitungan yang
 * hanya hidup di memori satu instance membuat batas brute-force praktis tidak
 * pernah tercapai — penyerang cukup mengulang sampai jatuh ke instance lain.
 * Bila database tidak tersedia, `withSharedStore()` otomatis jatuh kembali ke
 * MemoryStore sehingga limiter tetap berfungsi (hanya tidak bersama).
 */
import { rateLimitWithResilientStore } from './rate-limit-store';

export function authLimiter() {
  return rateLimitWithResilientStore({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { ok: false, error: 'Terlalu banyak percobaan. Coba lagi beberapa menit.' },
  });
}

export function writeLimiter() {
  return rateLimitWithResilientStore({
    windowMs: 10 * 60 * 1000,
    limit: 60,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { ok: false, error: 'Permohonan terlalu sering. Harap tunggu sebentar.' },
  });
}

/**
 * Pembacaan pesanan berdasarkan kode. Kode pesanan berurutan (INT-DDMMYY001)
 * mudah ditebak, jadi hanya request yang gagal (kode salah/kode tanpa bukti
 * kepemilikan) yang dihitung. Setelah 20 kegagalan per 10 menit, IP diblokir
 * sementara — cukup untuk memutus enumerasi tanpa mengganggu pelanggan sah
 * yang memuat ulang pesanannya sendiri.
 */
export function orderLookupLimiter() {
  return rateLimitWithResilientStore({
    windowMs: 10 * 60 * 1000,
    limit: 20,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      ok: false,
      error: 'Terlalu banyak percobaan membuka pesanan. Tunggu beberapa menit lalu coba lagi.',
    },
  });
}

/** Pencarian pesanan dari nomor WA — batasi agar nomor pelanggan tidak bisa dienumerasi. */
export function customerLookupLimiter() {
  return rateLimitWithResilientStore({
    windowMs: 10 * 60 * 1000,
    limit: 12,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      ok: false,
      error: 'Terlalu banyak pencarian. Coba lagi beberapa menit lagi.',
    },
  });
}

export function webhookLimiter() {
  return rateLimitWithResilientStore({
    windowMs: 60 * 1000,
    limit: 240,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { ok: false, error: 'Rate limit exceeded' },
  });
}
