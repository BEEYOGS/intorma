/**
 * Pencabutan sesi admin — membuat logout benar-benar mengakhiri sesi.
 *
 * MASALAH YANG DIPERBAIKI (terbukti di server lokal, bukan dugaan):
 *   login -> token dipakai /api/admin/integrations (200) -> POST logout ->
 *   token yang SAMA masih 200. Token HMAC stateless berlaku 7 hari, jadi token
 *   yang bocor dari perangkat yang lupa logout tetap berguna sepekan penuh.
 *
 * DESAIN — kenapa ada cache di memori:
 * `verifyAdminHeader()` dipanggil di 62 tempat dan semuanya SINKRON. Mengubah
 * semua pemanggil menjadi async berarti menyentuh hampir setiap rute sekaligus
 * — risiko besar untuk manfaat yang tidak sepadan. Jadi:
 *
 *   - Setiap token membawa `jti` (penanda unik) yang ikut ditandatangani.
 *   - Saat logout, `jti` dicatat sebagai dicabut di tabel `admin_sessions`
 *     (migrasi 0008) DAN dimasukkan ke cache memori proses ini.
 *   - `isTokenRevoked()` sinkron dan memeriksa cache itu.
 *
 * Konsekuensi yang harus jujur disebut: di lingkungan serverless, proses lain
 * yang tidak menerima request logout tidak otomatis tahu. Untuk menutup celah
 * itu, cache diisi ulang dari database secara berkala (lihat
 * `refreshRevokedFromDatabase`), sehingga pencabutan menyebar dalam hitungan
 * detik, bukan seketika. Untuk penyebaran seketika, dibutuhkan pub/sub yang
 * butuh ABLY_API_KEY (terblokir pemilik). Jeda singkat ini jauh lebih baik
 * daripada tidak bisa logout sama sekali.
 *
 * Token LAMA tanpa `jti` tetap berlaku: tidak ada pengguna yang terkunci saat
 * pembaruan ini dipasang, dan token semacam itu tidak bisa dicabut.
 */
import { getPgSql } from '../store';

/** Berapa lama cache boleh dianggap segar sebelum membaca database lagi. */
const REVOKED_CACHE_TTL_MS = 10_000;

interface RevokedCache {
  jtis: Set<string>;
  loadedAt: number;
}

let cache: RevokedCache = { jtis: new Set(), loadedAt: 0 };

/** Jangan menyentuh database lebih dari sekali per TTL, walau request padat. */
let refreshInFlight: Promise<void> | null = null;

export const ADMIN_SESSIONS_DDL = `create table if not exists admin_sessions (
  jti text primary key,
  actor text not null,
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
)`;

/**
 * Muat ulang daftar `jti` yang dicabut dari database.
 *
 * Tidak pernah melempar: bila database bermasalah, daftar lama tetap dipakai
 * (fail-open pada cache, bukan mengunci semua admin keluar dari konsol).
 */
export async function refreshRevokedFromDatabase(force = false): Promise<void> {
  const now = Date.now();
  if (!force && now - cache.loadedAt < REVOKED_CACHE_TTL_MS) return;
  if (refreshInFlight) return refreshInFlight;

  const sql = getPgSql();
  if (!sql) return;

  refreshInFlight = (async () => {
    try {
      const rows = await sql.query(
        `select jti from admin_sessions where revoked_at is not null and expires_at > now()`,
      );
      cache = {
        jtis: new Set(rows.map((row: { jti: string }) => String(row.jti))),
        loadedAt: Date.now(),
      };
    } catch {
      // Diamkan: cache lama tetap berlaku. Kegagalan membaca bukan alasan
      // mengunci admin keluar.
      cache = { ...cache, loadedAt: Date.now() };
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

/**
 * Apakah token dengan `jti` ini sudah dicabut? Sinkron, memakai cache.
 * Pemanggil sebaiknya memicu `refreshRevokedFromDatabase()` lebih dulu bila
 * permintaan datang setelah TTL lewat.
 */
export function isTokenRevoked(jti: string): boolean {
  return cache.jtis.has(jti);
}

/** Catat sesi baru agar bisa dilihat dan dicabut. Tidak fatal bila gagal. */
export async function recordAdminSession(jti: string, actor: string, expiresAt: number): Promise<void> {
  const sql = getPgSql();
  if (!sql) return;
  try {
    await sql.query(
      `insert into admin_sessions (jti, actor, expires_at)
       values ($1, $2, to_timestamp($3 / 1000.0))
       on conflict (jti) do nothing`,
      [jti, actor, expiresAt],
    );
  } catch {
    // Sesi tetap sah walau pencatatannya gagal; yang hilang hanya kemampuan
    // mencabutnya lewat tombol logout.
  }
}

/**
 * Cabut satu sesi. Mengembalikan `true` bila tercatat.
 *
 * Cache diperbarui LEBIH DULU, jadi token langsung ditolak di proses ini walau
 * penulisan database lambat atau gagal.
 */
export async function revokeAdminSession(jti: string): Promise<boolean> {
  cache.jtis.add(jti);

  const sql = getPgSql();
  if (!sql) return true;
  try {
    await sql.query(
      `update admin_sessions set revoked_at = now() where jti = $1 and revoked_at is null`,
      [jti],
    );
    return true;
  } catch {
    // Cache sudah diperbarui; token ini tetap ditolak di proses ini.
    return false;
  }
}

/** Hanya untuk tes: kosongkan cache agar keadaan antar-tes tidak bocor. */
export function resetRevokedCacheForTests(): void {
  cache = { jtis: new Set(), loadedAt: 0 };
}
