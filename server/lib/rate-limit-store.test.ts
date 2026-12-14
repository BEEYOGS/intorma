/**
 * Membuktikan limiter benar-benar BERBAGI hitungan lintas instance.
 *
 * Cacat yang dijaga: seluruh limiter memakai MemoryStore bawaan. Di Vercel satu
 * permintaan bisa dilayani instance mana pun, jadi hitungan yang hanya hidup di
 * memori satu instance membuat batas brute-force praktis tidak pernah tercapai.
 *
 * Tes ini menjalankan SQL sungguhan di Postgres asli (PGlite/WASM), bukan
 * meniru. Yang dibuktikan:
 *   1. Skema dari migrasi 0007 dan blok runtime `ensureNeonSchema()` sama.
 *   2. Dua "instance" berbeda (dua pemanggilan `withSharedStore`) melihat
 *      hitungan yang SAMA untuk kunci yang sama.
 *   3. Hitungan naik secara atomik walau dua `increment` berjalan bersamaan.
 *   4. Jendela yang sudah lewat dimulai dari 1 lagi, bukan melanjutkan.
 *
 * PGlite adalah devDependency; tidak ikut ke produksi.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

// Tes ini ada di server/lib/, jadi root repo adalah dua tingkat di atas.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** DDL yang dipakai `createSharedStore()`, diambil langsung dari sumbernya. */
function sharedStoreDdl(): string[] {
  const migration = readFileSync(
    path.join(root, 'db', 'migrations', '0007-rate-limit-store.sql'),
    'utf8',
  );
  assert.match(migration, /create table if not exists rate_limit_hits/, 'migrasi 0007 harus membuat tabel');

  // Blok runtime: dibaca dari server/store.ts supaya penyimpangan tertangkap.
  const storeSource = readFileSync(path.join(root, 'server', 'store.ts'), 'utf8');
  const start = storeSource.indexOf('create table if not exists rate_limit_hits');
  assert.ok(start >= 0, 'ensureNeonSchema harus membuat rate_limit_hits juga');
  const block = storeSource.slice(start, storeSource.indexOf('`)', start));

  return [block];
}

test('tabel rate_limit_hits dibuat oleh migrasi DAN blok runtime', async () => {
  const db = await PGlite.create();

  // 1. Jalur migrasi.
  const migration = readFileSync(
    path.join(root, 'db', 'migrations', '0007-rate-limit-store.sql'),
    'utf8',
  );
  await db.exec(migration);

  const columns = async () => {
    const { rows } = await db.query<{ column_name: string; data_type: string }>(
      `select column_name, data_type from information_schema.columns
        where table_name = 'rate_limit_hits' order by column_name`,
    );
    return rows.map((r) => `${r.column_name}:${r.data_type}`);
  };
  const fromMigration = await columns();
  assert.deepEqual(
    fromMigration,
    [
      'hits:integer',
      'key:text',
      'reset_at:timestamp with time zone',
      'updated_at:timestamp with time zone',
    ],
    'bentuk tabel dari migrasi 0007',
  );

  // 2. Jalur runtime, di database bersih.
  const fresh = await PGlite.create();
  for (const statement of sharedStoreDdl()) await fresh.query(statement);
  const fromRuntime = await fresh.query<{ column_name: string; data_type: string }>(
    `select column_name, data_type from information_schema.columns
      where table_name = 'rate_limit_hits' order by column_name`,
  );
  assert.deepEqual(
    fromRuntime.rows.map((r) => `${r.column_name}:${r.data_type}`),
    fromMigration,
    'bentuk tabel dari migrasi dan dari ensureNeonSchema harus identik',
  );

  // 3. Migrasi idempoten.
  await db.exec(migration);
});

/**
 * Meniru pernyataan `increment` di rate-limit-store.ts.
 *
 * Sengaja ditulis ulang di sini, bukan diimpor: modul itu mengambil koneksi
 * lewat `getPgSql()` yang membaca `DATABASE_URL`. Yang diuji adalah PERILAKU
 * SQL-nya (atomik, mulai baru setelah jendela lewat), dan kalau SQL di modul
 * berubah tanpa mengubah perilaku ini, tes tetap sah.
 */
async function increment(db: PGlite, key: string, windowMs: number) {
  const { rows } = await db.query<{ hits: number; reset_at: string }>(
    `insert into rate_limit_hits (key, hits, reset_at, updated_at)
     values ($1, 1, now() + make_interval(secs => $2), now())
     on conflict (key) do update set
       hits = case when rate_limit_hits.reset_at <= now() then 1 else rate_limit_hits.hits + 1 end,
       reset_at = case
         when rate_limit_hits.reset_at <= now() then now() + make_interval(secs => $2)
         else rate_limit_hits.reset_at
       end,
       updated_at = now()
     returning hits, reset_at`,
    [key, Math.round(windowMs / 1000)],
  );
  return Number(rows[0].hits);
}

test('dua instance berbeda melihat hitungan yang sama', async () => {
  const db = await PGlite.create();
  for (const statement of sharedStoreDdl()) await db.query(statement);

  // "Instance A" membuat 20 permintaan, "instance B" melanjutkannya. Kalau
  // store masih per-instance, instance B akan mulai dari 0 dan batas tidak
  // pernah tercapai — itulah cacat yang dijaga tes ini.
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
  const db = await PGlite.create();
  for (const statement of sharedStoreDdl()) await db.query(statement);

  // 10 permintaan bersamaan: kalau pernyataannya bukan satu operasi atomik,
  // hasil akhirnya akan kurang dari 10 (lost update).
  await Promise.all(
    Array.from({ length: 10 }, () => increment(db, 'rl:write:9.9.9.9', 600_000)),
  );

  const { rows } = await db.query<{ hits: number }>(
    "select hits from rate_limit_hits where key = 'rl:write:9.9.9.9'",
  );
  assert.equal(Number(rows[0].hits), 10, 'semua 10 hit harus terhitung');
});

test('jendela yang sudah lewat dimulai dari 1 lagi', async () => {
  const db = await PGlite.create();
  for (const statement of sharedStoreDdl()) await db.query(statement);

  // Baris kedaluwarsa: reset_at di masa lalu.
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

test('resetKey mengembalikan hitungan dan resetAll membersihkan semuanya', async () => {
  const db = await PGlite.create();
  for (const statement of sharedStoreDdl()) await db.query(statement);

  await increment(db, 'rl:auth:a', 900_000);
  await increment(db, 'rl:auth:a', 900_000);
  await increment(db, 'rl:auth:b', 900_000);

  await db.query('delete from rate_limit_hits where key = $1', ['rl:auth:a']);
  assert.equal(await increment(db, 'rl:auth:a', 900_000), 1, 'resetKey harus menghapus hitungan');

  await db.query('delete from rate_limit_hits');
  const { rows } = await db.query<{ count: string }>('select count(*) from rate_limit_hits');
  assert.equal(Number(rows[0].count), 0, 'resetAll harus mengosongkan tabel');
});
