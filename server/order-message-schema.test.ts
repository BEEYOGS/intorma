/**
 * Penjaga paritas skema lampiran `order_messages` (migrasi 0018) antara berkas
 * migrasi dan `ensureNeonSchema()`.
 *
 * Seperti `chat-schema-parity.test.ts`: kolom lampiran harus dibuat di kedua
 * jalur. Tanpa DDL di `ensureNeonSchema()`, database produksi yang sudah ada
 * tidak punya kolom attachment_* sehingga `createOrderMessage` gagal.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { ensureNeonSchema, type PgCompatSql } from './store';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const attachmentColumns = [
  ['attachment_code', 'text'],
  ['attachment_name', 'text'],
  ['attachment_mime', 'text'],
  ['attachment_size', 'bigint'],
] as const;

type Probe = Parameters<typeof ensureNeonSchema>[0];

let counter = 0;
async function runtimeStatements(): Promise<string[]> {
  const statements: string[] = [];
  const fake = {
    async query(text: string): Promise<any[]> {
      const t = String(text).replace(/\s+/g, ' ').trim();
      statements.push(t);
      if (/^select to_regclass\('public\.orders'\)/i.test(t)) {
        return [{ orders_tbl: 'orders', admin_tbl: 'admin_accounts' }];
      }
      if (/^select count\(\*\)::int as total from services$/i.test(t)) return [{ total: 1 }];
      return [];
    },
  };
  counter += 1;
  await ensureNeonSchema(
    fake as unknown as Probe,
    `postgres://tiruan/order-attachments-${counter}-${Date.now()}`,
  );
  return statements;
}

async function attachmentColumnsOf(db: PGlite, table = 'order_messages') {
  const { rows } = await db.query<{ column_name: string; data_type: string }>(
    `select column_name, data_type
       from information_schema.columns
      where table_name = $1
        and column_name in ('attachment_code', 'attachment_name', 'attachment_mime', 'attachment_size')
      order by column_name`,
    [table],
  );
  return rows;
}

test('ensureNeonSchema menambahkan kolom lampiran order_messages walau orders sudah ada', async () => {
  const statements = await runtimeStatements();
  for (const [column, type] of attachmentColumns) {
    const found = statements.find((s) =>
      new RegExp(
        `^alter table order_messages add column if not exists ${column} ${type}$`,
        'i',
      ).test(s),
    );
    assert.ok(found, `DDL ${column} harus dikirim ensureNeonSchema (dapat: ${statements.filter((s) => s.includes('order_messages')).join(' | ')})`);
  }
});

test('migrasi 0018 mengonvergensi bentuk lama 0001 tanpa menghapus data', async () => {
  const db = await PGlite.create();
  try {
    await db.exec(`create table order_messages (
      id serial primary key,
      order_code text not null,
      studio boolean not null default false,
      body text not null,
      read_at timestamptz,
      created_at timestamptz not null default now()
    )`);
    await db.exec(`
      insert into order_messages (order_code, studio, body, read_at) values
        ('ORD-OLD-1', false, 'pesan pelanggan belum dibaca', null),
        ('ORD-OLD-1', false, 'pesan pelanggan sudah dibaca', '2026-01-02T03:04:05Z'),
        ('ORD-OLD-1', true,  'balasan studio sudah dibaca', '2026-01-02T04:00:00Z')
    `);
    const migration = readFileSync(
      path.join(root, 'db', 'migrations', '0018-order-message-attachments.sql'),
      'utf8',
    );
    await db.exec(migration);
    await db.exec(migration); // idempoten bila dijalankan ulang

    const { rows } = await db.query<{
      studio: boolean;
      body: string;
      sender: string | null;
      read_by_customer_at: Date | null;
      read_by_studio_at: Date | null;
    }>(
      `select studio, body, sender, read_by_customer_at, read_by_studio_at
         from order_messages order by id`,
    );
    assert.equal(rows.length, 3, 'tidak boleh ada baris hilang');
    assert.equal(rows[0].sender, 'customer');
    assert.equal(rows[0].read_by_studio_at, null);
    assert.equal(rows[1].sender, 'customer');
    assert.ok(rows[1].read_by_studio_at, 'read_at pelanggan terisi ke read_by_studio_at');
    assert.equal(rows[1].read_by_customer_at, null);
    assert.equal(rows[2].sender, 'studio');
    assert.ok(rows[2].read_by_customer_at, 'read_at studio terisi ke read_by_customer_at');
    assert.equal(rows[2].read_by_studio_at, null);

    const cols = await attachmentColumnsOf(db);
    assert.equal(cols.length, attachmentColumns.length, 'kolom lampiran ikut dibuat');
  } finally {
    await db.close();
  }
});

test('DDL lampiran order_messages dari runtime valid dan sama dengan migrasi 0018', async () => {
  const statements = (await runtimeStatements()).filter((s) =>
    /^alter table order_messages add column if not exists attachment_/i.test(s),
  );

  const runtime = await PGlite.create();
  const migrated = await PGlite.create();
  try {
    const stub = `create table order_messages (
      id bigserial primary key,
      order_code text not null,
      sender text not null,
      body text not null,
      created_at timestamptz not null default now()
    )`;
    await runtime.exec(stub);
    for (const statement of statements) await runtime.query(statement);

    await migrated.exec(stub);
    await migrated.exec(
      readFileSync(path.join(root, 'db', 'migrations', '0018-order-message-attachments.sql'), 'utf8'),
    );

    const runtimeCols = await attachmentColumnsOf(runtime);
    const migratedCols = await attachmentColumnsOf(migrated);
    assert.equal(runtimeCols.length, attachmentColumns.length);
    assert.deepEqual(runtimeCols, migratedCols);
  } finally {
    await runtime.close();
    await migrated.close();
  }
});
