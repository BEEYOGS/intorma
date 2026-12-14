/**
 * Membuktikan limiter benar-benar BERBAGI hitungan lintas instance.
 *
 * Cacat yang dijaga: seluruh limiter memakai MemoryStore bawaan. Di Vercel satu
 * permintaan bisa dilayani instance mana pun, jadi hitungan yang hanya hidup di
 * memori satu instance membuat batas brute-force praktis tidak pernah tercapai.
 *
 * Tes ini menjalankan SQL SUNGGAH di Postgres asli (PGlite/WASM), bukan meniru.
 * SQL-nya diimpor langsung dari server/lib/rate-limit-store.ts — bukan ditulis
 * ulang di sini. Versi pertama tes ini menyalin SQL-nya, dan mutasi M25
 * (menghapus "mulai jendela baru setelah kedaluwarsa") TIDAK MENGGIGIT karena
 * itu. Sekarang kerusakan pada SQL produksi pasti terlihat.
 *
 * PGlite adalah devDependency; tidak ikut ke produksi.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import {
  INCREMENT_SQL,
  DECREMENT_SQL,
  RESET_KEY_SQL,
  RESET_ALL_SQL,
  CLEANUP_SQL,
} from './rate-limit-store';

// Tes ini ada di server/lib/, jadi root repo adalah dua tingkat di atas.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const migrationPath = path.join(root, 'db', 'migrations', '0007-rate-limit-store.sql');

/** DDL tabel dari blok runtime `ensureNeonSchema()`, dibaca dari sumbernya. */
function runtimeDdl(): string[] {
  const source = readFileSync(path.join(root, 'server', 'store.ts'), 'utf8');
  const start = source.indexOf('create table if not exists rate_limit_hits');
  assert.ok(start >= 0, 'ensureNeonSchema harus membuat rate_limit_hits juga');
  const tableEnd = source.indexOf('`)', start);
  const indexStart = source.indexOf('create index if not exists rate_limit_hits_reset_at_idx', start);
  assert.ok(indexStart >= 0, 'ensureNeonSchema harus membuat indeks rate_limit_hits');
  return [
    source.slice(start, tableEnd),
    source.slice(indexStart, source.indexOf('`)', indexStart)),
  ];
}

async function freshDb(): Promise<PGlite> {
  const db = await PGlite.create();
  for (const statement of runtimeDdl()) await db.query(statement);
  return db;
}

/** Jalankan INCREMENT_SQL produksi; kembalikan totalHits seperti store. */
async function increment(db: PGlite, key: string, windowMs: number) {
  const { rows } = await db.query<{ hits: number; reset_at: string }>(INCREMENT_SQL, [
    key,
    Math.round(windowMs / 1000),
  ]);
  return Number(rows[0].hits);
}

test('skema rate_limit_hits identik antara migrasi dan blok runtime', async () => {
  const migration = readFileSync(migrationPath, 'utf8');
  assert.match(migration, /create table if not exists rate_limit_hits/);

  const columnShape = async (db: PGlite) => {
    const { rows } = await db.query<{ column_name: string; data_type: string }>(
      `select column_name, data_type from information_schema.columns
        where table_name = 'rate_limit_hits' order by column_name`,
    );
    return rows.map((r) => `${r.column_name}:${r.data_type}`);
  };

  const migrated = await PGlite.create();
  await migrated.exec(migration);
  const fromMigration = await columnShape(migrated);

  assert.deepEqual(
    fromMigration,
    ['hits:integer', 'key:text', 'reset_at:timestamp with time zone', 'updated_at:timestamp with time zone'],
    'bentuk tabel dari migrasi 0007',
  );
  assert.deepEqual(
    await columnShape(await freshDb()),
    fromMigration,
    'bentuk tabel dari migrasi dan dari ensureNeonSchema harus identik',
  );

  // Idempoten.
  await migrated.exec(migration);
});

test('dua instance berbeda melihat hitungan yang sama', async () => {
  const db = await freshDb();

  // "Instance A" membuat 20 permintaan, "instance B" melanjutkannya. Kalau
  // store masih per-instance, instance B mulai dari 0 dan batas tidak pernah
  // tercapai — itulah cacat yang dijaga tes ini.
  for (let i = 1; i <= 20; i += 1) {
    assert.equal(await increment(db, 'rl:auth:1.2.3.4', 900_000), i);
  }
  assert.equal(
    await increment(db, 'rl:auth:1.2.3.4', 900_000),
    21,
    'instance lain harus melanjutkan hitungan, bukan mulai dari 1',
  );

  // Kunci berbeda tidak saling mengganggu.
  assert.equal(await increment(db, 'rl:auth:5.6.7.8', 900_000), 1);
});

test('increment bersamaan tidak kehilangan hitungan', async () => {
  const db = await freshDb();

  // 10 permintaan bersamaan. Kalau pernyataannya bukan satu operasi atomik,
  // hasil akhirnya kurang dari 10 (lost update).
  await Promise.all(Array.from({ length: 10 }, () => increment(db, 'rl:write:9.9.9.9', 600_000)));

  const { rows } = await db.query<{ hits: number }>(
    "select hits from rate_limit_hits where key = 'rl:write:9.9.9.9'",
  );
  assert.equal(Number(rows[0].hits), 10, 'semua 10 hit harus terhitung');
});

test('jendela yang sudah lewat dimulai dari 1 lagi', async () => {
  const db = await freshDb();

  await db.query(
    `insert into rate_limit_hits (key, hits, reset_at) values ($1, 15, now() - interval '1 minute')`,
    ['rl:auth:kedaluwarsa'],
  );

  assert.equal(
    await increment(db, 'rl:auth:kedaluwarsa', 900_000),
    1,
    'jendela baru harus mulai dari 1, bukan melanjutkan 15',
  );

  const { rows } = await db.query<{ future: boolean }>(
    `select reset_at > now() as future from rate_limit_hits where key = 'rl:auth:kedaluwarsa'`,
  );
  assert.equal(rows[0].future, true, 'reset_at harus digeser ke masa depan');
});

test('jendela yang masih berjalan TIDAK direset oleh increment', async () => {
  const db = await freshDb();

  await increment(db, 'rl:auth:aktif', 900_000);
  await increment(db, 'rl:auth:aktif', 900_000);

  const { rows } = await db.query<{ hits: number; reset_at: string }>(
    "select hits, reset_at from rate_limit_hits where key = 'rl:auth:aktif'",
  );
  // Kalau "mulai jendela baru" salah tempat, hitungan akan kembali ke 1.
  assert.equal(Number(rows[0].hits), 2, 'hitungan dalam jendela aktif harus bertambah');
});

test('TIDAK menghapus baris yang jendelanya masih berjalan saat dibersihkan', async () => {
  const db = await freshDb();

  await increment(db, 'rl:auth:masih-aktif', 900_000);
  await db.query(`insert into rate_limit_hits (key, hits, reset_at) values ($1, 5, now() - interval '1 hour')`, [
    'rl:auth:basi',
  ]);

  await db.query(CLEANUP_SQL);

  const { rows } = await db.query<{ key: string }>('select key from rate_limit_hits order by key');
  assert.deepEqual(
    rows.map((r) => r.key),
    ['rl:auth:masih-aktif'],
    'pembersihan hanya boleh menghapus jendela yang sudah lewat',
  );
});

test('decrement, resetKey, dan resetAll memakai SQL produksi', async () => {
  const db = await freshDb();

  await increment(db, 'rl:auth:a', 900_000);
  await increment(db, 'rl:auth:a', 900_000);
  await increment(db, 'rl:auth:b', 900_000);

  await db.query(DECREMENT_SQL, ['rl:auth:a']);
  const { rows: afterDecrement } = await db.query<{ hits: number }>(
    "select hits from rate_limit_hits where key = 'rl:auth:a'",
  );
  assert.equal(Number(afterDecrement[0].hits), 1, 'decrement harus mengurangi satu hit');

  await db.query(RESET_KEY_SQL, ['rl:auth:a']);
  assert.equal(await increment(db, 'rl:auth:a', 900_000), 1, 'resetKey harus menghapus hitungan');

  await db.query(RESET_ALL_SQL);
  const { rows: remaining } = await db.query<{ count: string }>('select count(*) from rate_limit_hits');
  assert.equal(Number(remaining[0].count), 0, 'resetAll harus mengosongkan tabel');
});

test('decrement tidak menurunkan hitungan di bawah nol', async () => {
  const db = await freshDb();

  // Baris dengan 0 hit lalu di-decrement: tanpa `greatest(..., 0)` hasilnya
  // -1, dan limiter akan memberi jatah ekstra pada permintaan berikutnya.
  await db.query(
    `insert into rate_limit_hits (key, hits, reset_at) values ($1, 0, now() + interval '5 minutes')`,
    ['rl:auth:nol'],
  );
  await db.query(DECREMENT_SQL, ['rl:auth:nol']);

  const { rows } = await db.query<{ hits: number }>(
    "select hits from rate_limit_hits where key = 'rl:auth:nol'",
  );
  assert.equal(Number(rows[0].hits), 0, 'hitungan tidak boleh negatif');
});
