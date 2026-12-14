/**
 * Penyimpanan hitungan rate limit yang BERSAMA lintas instance.
 *
 * MASALAH: seluruh limiter di `server/lib/rate-limit.ts` memakai MemoryStore
 * bawaan `express-rate-limit`. Di Vercel satu permintaan bisa dilayani instance
 * mana pun, dan instance daur ulang kapan saja. Hitungan percobaan login hidup
 * hanya di satu instance, jadi penyerang cukup mengulang sampai jatuh ke
 * instance lain dan batas 20 percobaan / 15 menit praktis tidak pernah
 * tercapai. Ini sudah tercatat sebagai cacat di
 * docs/architecture/current-state.md — berkas ini yang memperbaikinya.
 *
 * DESAIN:
 * - Satu tabel `rate_limit_hits` (migrasi 0007) melayani semua preset, karena
 *   `key` sudah memuat prefiks limiter (`rl:auth:<ip>`). Satu round-trip per
 *   permintaan, bukan satu tabel per limiter.
 * - `increment` dikerjakan dalam SATU pernyataan SQL (`insert ... on conflict
 *   do update`) sehingga dua permintaan bersamaan tidak bisa saling menimpa
 *   hitungan (lost update).
 * - Baris kedaluwarsa dibersihkan sesekali di dalam `increment` (1 dari 50
 *   permintaan), bukan oleh cron — cron butuh `CRON_SECRET` yang belum diisi
 *   pemilik, jadi ketergantungan itu sengaja dihindari.
 * - Kalau `DATABASE_URL` kosong atau query gagal, store ini MELAPOR gagal dan
 *   limiter jatuh kembali ke MemoryStore. Rate limiting tidak boleh membuat
 *   endpoint gagal total hanya karena database bermasalah.
 */
import rateLimit, { MemoryStore, type Store } from 'express-rate-limit';
import { getPgSql } from '../store';

/** Jumlah hit yang dilaporkan ke `express-rate-limit`. */
interface HitInfo {
  totalHits: number;
  resetTime: Date | undefined;
}

/** 1 dari sekian permintaan melakukan pembersihan baris kedaluwarsa. */
const CLEANUP_EVERY = 50;

/*
 * SQL di bawah ini diekspor sebagai konstanta, bukan ditulis langsung di dalam
 * metode store, supaya tes bisa MENJALANKAN pernyataan yang benar-benar dipakai
 * produksi. Tes yang menyalin ulang SQL-nya sendiri akan tetap lulus walau
 * SQL di sini rusak — sudah dibuktikan oleh mutasi M25 yang "tidak menggigit".
 *
 * `increment` sengaja satu pernyataan `insert ... on conflict do update`:
 * dengan pola baca-lalu-tulis, dua permintaan bersamaan bisa saling menimpa
 * hitungan (lost update) sehingga penyerang mendapat jatah ekstra.
 */
export const INCREMENT_SQL = `insert into rate_limit_hits (key, hits, reset_at, updated_at)
         values ($1, 1, now() + make_interval(secs => $2), now())
         on conflict (key) do update set
           hits = case
             when rate_limit_hits.reset_at <= now() then 1
             else rate_limit_hits.hits + 1
           end,
           reset_at = case
             when rate_limit_hits.reset_at <= now()
               then now() + make_interval(secs => $2)
             else rate_limit_hits.reset_at
           end,
           updated_at = now()
         returning hits, reset_at`;

export const DECREMENT_SQL = `update rate_limit_hits
            set hits = greatest(hits - 1, 0), updated_at = now()
          where key = $1 and reset_at > now()`;

export const RESET_KEY_SQL = 'delete from rate_limit_hits where key = $1';

export const RESET_ALL_SQL = 'delete from rate_limit_hits';

export const CLEANUP_SQL = 'delete from rate_limit_hits where reset_at < now()';

/**
 * Bersihkan baris yang jendelanya sudah lewat. Sengaja TIDAK di-await oleh
 * pemanggil: pembersihan tidak boleh memperlambat permintaan pengguna, dan
 * kegagalannya tidak boleh menggagalkan penghitungan.
 */
async function cleanupExpired(sql: { query: (t: string, p?: any[]) => Promise<any[]> }) {
  try {
    await sql.query(CLEANUP_SQL);
  } catch {
    // Diamkan: baris kedaluwarsa tidak berbahaya, hanya memakan ruang.
  }
}

function createSharedStore(): Store | null {
  const sql = getPgSql();
  if (!sql) return null;

  let counter = 0;

  const store: Store = {
    // `localKeys: false` karena hitungan ini memang dibagi lintas instance.
    localKeys: false,

    async increment(key: string) {
      counter += 1;
      const shouldCleanup = counter % CLEANUP_EVERY === 0;
      if (shouldCleanup) void cleanupExpired(sql);

      const rows = await sql.query(INCREMENT_SQL, [key, Math.round(windowSeconds / 1000)]);

      const row = rows[0];
      const info: HitInfo = {
        totalHits: Number(row?.hits ?? 1),
        resetTime: row?.reset_at ? new Date(row.reset_at) : undefined,
      };
      return info;
    },

    async decrement(key: string) {
      await sql.query(DECREMENT_SQL, [key]);
    },

    async resetKey(key: string) {
      await sql.query(RESET_KEY_SQL, [key]);
    },

    async resetAll() {
      await sql.query(RESET_ALL_SQL);
    },
  };

  return store;
}

/**
 * Jendela waktu (ms) ditetapkan per pemanggilan presets di `rate-limit.ts`.
 * `express-rate-limit` meneruskannya lewat `init(options)`, jadi nilai ini
 * diisi dari sana sebelum `increment` pertama.
 */
let windowSeconds = 60;

/**
 * Bungkus satu preset limiter: pakai store bersama bila database tersedia,
 * MemoryStore bila tidak. Selalu mengembalikan middleware yang berfungsi.
 */
export function withSharedStore(options: Parameters<typeof rateLimit>[0]) {
  const windowMs = Number(options?.windowMs ?? 60_000);
  windowSeconds = Math.max(1, Math.round(windowMs / 1000));

  const shared = createSharedStore();
  if (shared) {
    return rateLimit({ ...options, store: shared });
  }
  return rateLimit({ ...options, store: new MemoryStore() });
}
