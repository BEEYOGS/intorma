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
import { logger } from '../logger';

/** Jumlah hit yang dilaporkan ke `express-rate-limit`. */
interface HitInfo {
  totalHits: number;
  resetTime: Date | undefined;
}

/** Koneksi minimal yang dibutuhkan store; `getPgSql()` mengembalikan bentuk ini. */
export interface RateLimitSql {
  query(text: string, params?: any[]): Promise<any[]>;
}

/** 1 dari sekian permintaan melakukan pembersihan baris kedaluwarsa. */
const CLEANUP_EVERY = 50;

/**
 * DDL tabel hitungan, disamakan dengan `db/migrations/0007-rate-limit-store.sql`.
 * Diekspor supaya tes bisa menjalankannya dan membandingkan bentuknya dengan
 * migrasi — bukan menyalin ulang di dalam tes.
 */
export const RATE_LIMIT_DDL = [
  `create table if not exists rate_limit_hits (
    key text primary key,
    hits integer not null default 0,
    reset_at timestamptz not null,
    updated_at timestamptz not null default now()
  )`,
  `create index if not exists rate_limit_hits_reset_at_idx on rate_limit_hits (reset_at)`,
] as const;

/**
 * Apakah galat ini berarti "tabelnya belum ada" (kode Postgres 42P01)?
 *
 * `ensureNeonSchema()` membuat `rate_limit_hits` DI DALAM `if (!hasOrders)`,
 * jadi database yang sudah punya tabel `orders` — yaitu seluruh instalasi
 * produksi — tidak pernah mendapat tabel ini. Migrasi 0007 ada, tetapi tidak
 * dijalankan otomatis oleh aplikasi.
 */
export function isMissingTableError(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  if (!e) return false;
  if (e.code === '42P01') return true;
  // Driver Neon kadang membungkus galat; periksa pesannya juga.
  return typeof e.message === 'string' && /relation "?[\w.]+"? does not exist/i.test(e.message);
}

/**
 * Store bersama yang MEMBUAT TABELNYA SENDIRI bila belum ada.
 *
 * Tipe kembaliannya `Store` (bukan `Store | null`): pemanggil selalu mendapat
 * store yang berfungsi, karena `MemoryStore` tersedia tanpa database. Versi
 * lama mengembalikan `Store | null` dan memaksa setiap pemanggil memeriksa
 * null — sumber galat tipe di `wa.ts` saat fungsi ini pertama ditulis.
 */
export function createResilientSharedStore(sql: RateLimitSql | null): Store {
  const base = createSharedStore(sql);
  if (!sql || !base) return new MemoryStore();
  let siap: Promise<boolean> | null = null;

  const pastikanTabel = (): Promise<boolean> => {
    if (!siap) {
      siap = (async () => {
        for (const ddl of RATE_LIMIT_DDL) await sql.query(ddl);
        return true;
      })().catch(
        logger.swallow(false, { msg: 'gagal menyiapkan tabel rate_limit_hits' }),
      );
    }
    return siap;
  };

  let cadangan: Store | null = null;
  const storeCadangan = (): Store => {
    if (!cadangan) {
      logger.error('rate limit: jatuh ke MemoryStore, hitungan TIDAK dibagi lintas instance', {});
      cadangan = new MemoryStore();
    }
    return cadangan;
  };

  return {
    localKeys: false,
    async increment(key: string) {
      const sehat = await pastikanTabel();
      if (!sehat) return storeCadangan().increment(key);
      try {
        return await base.increment(key);
      } catch (err) {
        if (isMissingTableError(err)) {
          siap = null; // coba buat ulang pada permintaan berikutnya
          logger.error('rate limit: tabel hilang saat increment', { err: String(err) });
          return storeCadangan().increment(key);
        }
        throw err;
      }
    },
    async decrement(key: string) {
      if (!(await pastikanTabel())) return storeCadangan().decrement(key);
      try {
        await base.decrement(key);
      } catch {
        // Gagal mengurangi hitungan hanya membuat batas sedikit lebih ketat.
      }
    },
    async resetKey(key: string) {
      if (!(await pastikanTabel())) return storeCadangan().resetKey?.(key);
      await base.resetKey?.(key);
    },
    async resetAll() {
      if (!(await pastikanTabel())) return storeCadangan().resetAll?.();
      await base.resetAll?.();
    },
  };
}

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

/**
 * Bangun store bersama di atas koneksi tertentu.
 *
 * Koneksi diterima sebagai argumen (bukan dibaca sendiri dari `getPgSql()`)
 * supaya tes bisa membuktikan cabang ini benar-benar dipakai — tanpa itu,
 * mutasi "selalu pakai MemoryStore" tidak menggigit apa pun.
 */
export function createSharedStore(sql: RateLimitSql | null): Store | null {
  if (!sql) return null;

  let counter = 0;

  const store: Store = {
    // `localKeys: false` karena hitungan ini memang dibagi lintas instance.
    localKeys: false,

    async increment(key: string) {
      counter += 1;
      const shouldCleanup = counter % CLEANUP_EVERY === 0;
      if (shouldCleanup) void cleanupExpired(sql);

      // `windowSeconds` sudah dalam detik (dihitung di `withSharedStore()`).
      // Sebelumnya baris ini membaginya lagi dengan 1000 sehingga jendelanya
      // menjadi 0 detik: setiap permintaan memulai jendela baru dan batasnya
      // tidak pernah tercapai. Ditangkap oleh tes tiruan koneksi.
      const rows = await sql.query(INCREMENT_SQL, [key, windowSeconds]);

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
 * Panjang jendela dalam DETIK.
 *
 * Sengaja bernama jelas: nilainya dulu tertukar dengan milidetik sehingga
 * `increment` membagi lagi dengan 1000 dan jendelanya menjadi 0 detik — batas
 * brute-force tidak pernah tercapai. Nilai ini diisi `withSharedStore()` dari
 * `options.windowMs` sebelum `increment` pertama.
 */
let windowSeconds = 60;

/**
 * Bungkus satu preset limiter: pakai store bersama bila database tersedia,
 * MemoryStore bila tidak. Selalu mengembalikan middleware yang berfungsi.
 *
 * `resolveSql` bisa diganti oleh tes supaya cabang "database tersedia" dapat
 * dibuktikan tanpa server Postgres sungguhan. Tanpa itu, mutasi yang membuat
 * fungsi ini selalu memilih MemoryStore TIDAK MENGGIGIT tes mana pun.
 */

/**
 * Middleware limiter yang tahan tabel hilang. Inilah yang dipakai semua preset
 * di `rate-limit.ts`; bentuk kembaliannya harus middleware (`rateLimit(...)`),
 * bukan `Store`, karena itulah yang diterima `app.get/post(...)`.
 */
export function rateLimitWithResilientStore(
  options: Parameters<typeof rateLimit>[0],
  resolveSql: () => RateLimitSql | null = getPgSql,
) {
  const windowMs = Number(options?.windowMs ?? 60_000);
  windowSeconds = Math.max(1, Math.round(windowMs / 1000));
  return rateLimit({ ...options, store: createResilientSharedStore(resolveSql()) });
}
export function withSharedStore(
  options: Parameters<typeof rateLimit>[0],
  resolveSql: () => RateLimitSql | null = getPgSql,
) {
  const windowMs = Number(options?.windowMs ?? 60_000);
  windowSeconds = Math.max(1, Math.round(windowMs / 1000));

  const shared = createSharedStore(resolveSql());
  if (shared) {
    return rateLimit({ ...options, store: shared });
  }
  return rateLimit({ ...options, store: new MemoryStore() });
}
