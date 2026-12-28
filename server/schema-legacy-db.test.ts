/**
 * Penjaga: tabel `rate_limit_hits` (migrasi 0007) dan `admin_sessions`
 * (migrasi 0008) WAJIB dibuat juga di database yang sudah berisi `orders`.
 *
 * BUG YANG DIJAGA (insiden produksi 2026-12-15, deploy `bdd82b8`):
 *   `ensureNeonSchema()` membuat kedua tabel itu DI DALAM `if (!hasOrders)`.
 *   Database produksi sudah punya `orders`, jadi blok itu dilewati dan kedua
 *   tabel tidak pernah dibuat lewat jalur startup. Rute berlimiter membalas
 *   500 (`relation "rate_limit_hits" does not exist`), dan pencabutan sesi
 *   admin tidak punya tabel untuk ditulis.
 *
 * Tes ini menjalankan `ensureNeonSchema()` SUNGGUHAN dengan koneksi tiruan yang
 * menjawab probe `to_regclass` seperti database produksi (orders ada), lalu
 * memeriksa pernyataan DDL yang benar-benar dikirim. Bila DDL dikembalikan ke
 * dalam `if (!hasOrders)`, tes pertama di berkas ini gagal.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { ensureNeonSchema } from './store';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Pola DDL yang wajib dikirim; nama tabel/indeks sama dengan migrasi 0007/0008. */
const DDL = {
  rateLimitTable: /^create table if not exists rate_limit_hits\b/i,
  rateLimitIndex: /^create index if not exists rate_limit_hits_reset_at_idx\b/i,
  adminSessionsTable: /^create table if not exists admin_sessions\b/i,
  adminSessionsIndex: /^create index if not exists admin_sessions_revoked_idx\b/i,
  webhookEventsTable: /^create table if not exists webhook_events\b/i,
  webhookEventsIndex: /^create index if not exists webhook_events_order_idx\b/i,
  customerFollowUpsTable: /^create table if not exists customer_follow_ups\b/i,
  customerFollowUpsWaIndex: /^create index if not exists customer_follow_ups_wa_created_idx\b/i,
  customerFollowUpsNextIndex: /^create index if not exists customer_follow_ups_next_idx\b/i,
} as const;

type Probe = Parameters<typeof ensureNeonSchema>[0];

/**
 * Koneksi tiruan yang meniru database berisi tabel. Semua pernyataan dicatat
 * (spasi dirapikan) supaya tes bisa memeriksa apa yang benar-benar dikirim.
 */
function fakeDb(options: { ordersExist: boolean; adminExists?: boolean }) {
  const statements: string[] = [];
  return {
    statements,
    async query(text: string): Promise<any[]> {
      const t = String(text).replace(/\s+/g, ' ').trim();
      statements.push(t);
      if (/^select to_regclass\('public\.orders'\)/i.test(t)) {
        return [
          {
            orders_tbl: options.ordersExist ? 'orders' : null,
            admin_tbl: options.adminExists === false ? null : 'admin_accounts',
          },
        ];
      }
      // Tabel services sudah berisi data: lewati seeding katalog.
      if (/^select count\(\*\)::int as total from services$/i.test(t)) return [{ total: 1 }];
      // `insert ... returning key` untuk migrasi katalog sekali jalan:
      // kosong berarti migrasi sudah pernah dijalankan.
      if (/returning key$/i.test(t)) return [];
      return [];
    },
  };
}

let urlCounter = 0;
function uniqueUrl(label: string): string {
  urlCounter += 1;
  // URL unik per tes: cache modul `schemaReadyForUrl` tidak boleh membuat
  // panggilan kedua diam-diam tidak mengirim DDL apa pun.
  return `postgres://tiruan/${label}-${Date.now()}-${urlCounter}`;
}

async function statementsFromEnsure(
  options: { ordersExist: boolean; adminExists?: boolean },
  label: string,
): Promise<string[]> {
  const fake = fakeDb(options);
  await ensureNeonSchema(fake as unknown as Probe, uniqueUrl(label));
  return fake.statements;
}

test('database produksi yang sudah punya orders tetap dibuatkan rate_limit_hits dan admin_sessions', async () => {
  const statements = await statementsFromEnsure({ ordersExist: true, adminExists: true }, 'produksi');

  // Bukti tes benar-benar berada di jalur database lama: blok bootstrap
  // `if (!hasOrders)` dilewati, jadi tabel bootstrap tidak boleh dibuat.
  assert.equal(
    statements.some((s) => /^create table if not exists services\b/i.test(s)),
    false,
    'bootstrap tidak boleh berjalan di database yang sudah punya orders',
  );
  assert.equal(
    statements.some((s) => /^create table if not exists orders\b/i.test(s)),
    false,
    'orders sudah ada, tidak dibuat ulang',
  );

  assert.equal(
    statements.filter((s) => DDL.rateLimitTable.test(s)).length,
    1,
    'rate_limit_hits harus dibuat walau orders sudah ada',
  );
  assert.ok(
    statements.some((s) => DDL.rateLimitIndex.test(s)),
    'indeks rate_limit_hits_reset_at_idx harus dibuat',
  );
  assert.equal(
    statements.filter((s) => DDL.adminSessionsTable.test(s)).length,
    1,
    'admin_sessions harus dibuat walau orders sudah ada',
  );
  assert.ok(
    statements.some((s) => DDL.adminSessionsIndex.test(s)),
    'indeks admin_sessions_revoked_idx harus dibuat',
  );
  assert.equal(
    statements.filter((s) => DDL.webhookEventsTable.test(s)).length,
    1,
    'webhook_events harus dibuat walau orders sudah ada',
  );
  assert.ok(
    statements.some((s) => DDL.webhookEventsIndex.test(s)),
    'indeks webhook_events_order_idx harus dibuat',
  );
  assert.equal(
    statements.filter((s) => DDL.customerFollowUpsTable.test(s)).length,
    1,
    'customer_follow_ups harus dibuat walau orders sudah ada',
  );
  assert.ok(
    statements.some((s) => DDL.customerFollowUpsWaIndex.test(s)),
    'indeks customer_follow_ups_wa_created_idx harus dibuat',
  );
  assert.ok(
    statements.some((s) => DDL.customerFollowUpsNextIndex.test(s)),
    'indeks customer_follow_ups_next_idx harus dibuat',
  );
});

test('database baru tetap mendapat semua tabel bersama tabel bootstrap lain', async () => {
  const statements = await statementsFromEnsure({ ordersExist: false, adminExists: false }, 'baru');

  assert.ok(
    statements.some((s) => /^create table if not exists services\b/i.test(s)),
    'bootstrap harus tetap jalan di database kosong',
  );
  assert.equal(statements.filter((s) => DDL.rateLimitTable.test(s)).length, 1);
  assert.ok(statements.some((s) => DDL.rateLimitIndex.test(s)));
  assert.equal(statements.filter((s) => DDL.adminSessionsTable.test(s)).length, 1);
  assert.ok(statements.some((s) => DDL.adminSessionsIndex.test(s)));
  assert.equal(statements.filter((s) => DDL.webhookEventsTable.test(s)).length, 1);
  assert.ok(statements.some((s) => DDL.webhookEventsIndex.test(s)));
  assert.equal(statements.filter((s) => DDL.customerFollowUpsTable.test(s)).length, 1);
  assert.ok(statements.some((s) => DDL.customerFollowUpsWaIndex.test(s)));
  assert.ok(statements.some((s) => DDL.customerFollowUpsNextIndex.test(s)));
});

test('DDL yang dikirim di jalur produksi sama bentuknya dengan migrasi 0007/0008/0013', async () => {
  const statements = await statementsFromEnsure({ ordersExist: true, adminExists: true }, 'paritas');

  const runtime = await PGlite.create();
  for (const statement of statements) {
    // Hanya DDL tabel-tabel ini yang dijalankan; query lain butuh tabel yang
    // tidak dibuat di PGlite kosong.
    const isOurDdl =
      DDL.rateLimitTable.test(statement) ||
      DDL.rateLimitIndex.test(statement) ||
      DDL.adminSessionsTable.test(statement) ||
      DDL.adminSessionsIndex.test(statement) ||
      DDL.webhookEventsTable.test(statement) ||
      DDL.webhookEventsIndex.test(statement) ||
      DDL.customerFollowUpsTable.test(statement) ||
      DDL.customerFollowUpsWaIndex.test(statement) ||
      DDL.customerFollowUpsNextIndex.test(statement);
    if (isOurDdl) await runtime.exec(statement);
  }

  const migrated = await PGlite.create();
  await migrated.exec(readFileSync(path.join(root, 'db', 'migrations', '0007-rate-limit-store.sql'), 'utf8'));
  await migrated.exec(readFileSync(path.join(root, 'db', 'migrations', '0008-admin-sessions.sql'), 'utf8'));
  await migrated.exec(readFileSync(path.join(root, 'db', 'migrations', '0013-webhook-events.sql'), 'utf8'));
  await migrated.exec(readFileSync(path.join(root, 'db', 'migrations', '0019-customer-followups.sql'), 'utf8'));

  const columnsOf = async (db: PGlite, table: string) => {
    const { rows } = await db.query<{ column_name: string; data_type: string; is_nullable: string }>(
      `select column_name, data_type, is_nullable
         from information_schema.columns
        where table_name = $1
        order by ordinal_position`,
      [table],
    );
    return rows;
  };

  for (const table of ['rate_limit_hits', 'admin_sessions', 'webhook_events', 'customer_follow_ups']) {
    assert.deepEqual(
      await columnsOf(runtime, table),
      await columnsOf(migrated, table),
      `bentuk ${table} dari ensureNeonSchema harus sama dengan migrasinya`,
    );
  }
});
