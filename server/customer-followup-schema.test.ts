/**
 * Jurnal follow-up pelanggan punya DDL di dua tempat: migrasi
 * `db/migrations/0019-customer-followups.sql` (riwayat) dan `ensureNeonSchema()`
 * di `server/store.ts` (yang benar-benar membuat tabel di produksi).
 *
 * Tes ini menjalankan SQL nyata di PGlite: migrasi idempoten, constraint hasil
 * menolak nilai asing, rollback melepas tabel, dan bentuk kolom/indeks dari
 * kedua jalur identik.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const migrationSql = readFileSync(
  path.join(root, 'db', 'migrations', '0019-customer-followups.sql'),
  'utf8',
);
const downSql = readFileSync(
  path.join(root, 'db', 'migrations', '0019-customer-followups.down.sql'),
  'utf8',
);

async function columnsOf(db: PGlite) {
  const { rows } = await db.query<{ column_name: string; data_type: string; is_nullable: string }>(
    `select column_name, data_type, is_nullable
       from information_schema.columns
      where table_schema = 'public' and table_name = 'customer_follow_ups'
      order by ordinal_position`,
  );
  return rows.map((r) => `${r.column_name}:${r.data_type}:${r.is_nullable}`).join('\n');
}

async function fromRuntimeBlock() {
  const source = readFileSync(path.join(root, 'server', 'store.ts'), 'utf8');
  const start = source.indexOf('async function ensureNeonSchema(');
  assert.ok(start >= 0, 'ensureNeonSchema harus ada di server/store.ts');
  const end = source.indexOf('\nasync function ', start + 10);
  const body = source.slice(start, end < 0 ? undefined : end);
  const statements = [...body.matchAll(/sql\.query\(\s*(`[^`]*`|'[^']*')/g)]
    .map((m) => m[1].slice(1, -1))
    .filter((s) => s.includes('customer_follow_ups'));
  assert.ok(
    statements.length >= 3,
    `ensureNeonSchema harus membuat tabel + 2 indeks, ditemukan ${statements.length} statement`,
  );
  const db = await PGlite.create();
  for (const statement of statements) await db.query(statement);
  return db;
}

test('0019 dapat dijalankan dua kali dan menolak hasil follow-up asing', async () => {
  const db = await PGlite.create();
  try {
    await db.exec(migrationSql);
    await db.exec(migrationSql);

    await db.query(
      `insert into customer_follow_ups
         (id, customer_wa, outcome, note, next_follow_up_at, created_by)
       values ($1, $2, $3, $4, $5, $6)`,
      ['cfu-1', '6281200000011', 'minat', 'siap order', '2026-07-02T00:00:00Z', 'admin'],
    );
    const { rows } = await db.query<{ n: number }>(
      'select count(*)::int as n from customer_follow_ups',
    );
    assert.equal(rows[0].n, 1);

    await assert.rejects(
      db.query(
        `insert into customer_follow_ups (id, customer_wa, outcome)
         values ('cfu-2', '6281200000011', 'spam')`,
      ),
      /check constraint|violates/i,
      'outcome di luar empat nilai resmi harus ditolak database',
    );
  } finally {
    await db.close();
  }
});

test('rollback 0019 melepas tabel jurnal follow-up', async () => {
  const db = await PGlite.create();
  try {
    await db.exec(migrationSql);
    await db.exec(downSql);
    const { rows } = await db.query<{ table_name: string | null }>(
      "select to_regclass('public.customer_follow_ups')::text as table_name",
    );
    assert.equal(rows[0]?.table_name, null);
  } finally {
    await db.close();
  }
});

test('skema customer_follow_ups dari migrasi dan ensureNeonSchema identik', async () => {
  const migrated = await PGlite.create();
  const runtime = await fromRuntimeBlock();
  try {
    await migrated.exec(migrationSql);
    const [fromFile, fromCode] = [await columnsOf(migrated), await columnsOf(runtime)];
    assert.ok(fromFile.length > 0, 'migrasi harus membuat tabel customer_follow_ups');
    assert.equal(
      fromCode,
      fromFile,
      'DDL di ensureNeonSchema() menyimpang dari db/migrations/0019-customer-followups.sql',
    );

    for (const [label, db] of [
      ['migrasi', migrated],
      ['runtime', runtime],
    ] as const) {
      const { rows } = await db.query<{ indexname: string }>(
        "select indexname from pg_indexes where tablename = 'customer_follow_ups'",
      );
      const names = rows.map((r) => r.indexname);
      assert.ok(names.includes('customer_follow_ups_wa_created_idx'), `(${label}) indeks WA wajib ada`);
      assert.ok(names.includes('customer_follow_ups_next_idx'), `(${label}) indeks jadwal wajib ada`);
      await assert.rejects(
        db.query(
          `insert into customer_follow_ups (id, customer_wa, outcome)
           values ('bad-${label}', '6281200000011', 'spam')`,
        ),
        /check constraint|violates/i,
        `(${label}) check constraint outcome harus menolak nilai asing`,
      );
    }
  } finally {
    await migrated.close();
    await runtime.close();
  }
});
