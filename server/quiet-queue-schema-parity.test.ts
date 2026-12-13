/**
 * Antrean push jam tenang punya DDL di dua tempat: `db/migrations/0004` (riwayat)
 * dan `ensureNeonSchema()` di `server/store.ts` (yang benar-benar membuat tabel
 * di produksi — runner migrasi tidak dijalankan saat deploy).
 *
 * Repo ini sudah pernah kena masalah ini (audit F-1: `db/schema.sql` menyimpang
 * dari kenyataan). Uji ini membaca DDL runtime langsung dari sumbernya dan
 * membandingkannya dengan hasil migrasi, supaya penyimpangan gagal di CI, bukan
 * di produksi saat pelanggan pertama kena jam tenang.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function columnsOf(db: PGlite) {
  const { rows } = await db.query<{ column_name: string; data_type: string; is_nullable: string }>(
    `select column_name, data_type, is_nullable
       from information_schema.columns
      where table_schema = 'public' and table_name = 'quiet_push_queue'
      order by column_name`,
  );
  return rows.map((r) => `${r.column_name}:${r.data_type}:${r.is_nullable}`).join('\n');
}

async function fromMigrations() {
  const dir = path.join(root, 'db', 'migrations');
  const db = await PGlite.create();
  for (const name of readdirSync(dir)
    .filter((n) => n.endsWith('.sql') && !n.endsWith('.down.sql'))
    .sort()) {
    await db.exec(readFileSync(path.join(dir, name), 'utf8'));
  }
  return db;
}

/** Hanya statement yang menyentuh quiet_push_queue di `ensureNeonSchema()`. */
async function fromRuntimeBlock() {
  const source = readFileSync(path.join(root, 'server', 'store.ts'), 'utf8');
  const start = source.indexOf('async function ensureNeonSchema(');
  assert.ok(start >= 0, 'ensureNeonSchema harus ada di server/store.ts');
  const end = source.indexOf('\nasync function ', start + 10);
  const body = source.slice(start, end < 0 ? undefined : end);

  const statements = [...body.matchAll(/sql\.query\(\s*(`[^`]*`|'[^']*')/g)]
    .map((m) => m[1].slice(1, -1))
    .filter((s) => s.includes('quiet_push_queue'));
  assert.ok(
    statements.length >= 3,
    `ensureNeonSchema harus membuat tabel + 2 indeks quiet_push_queue, ditemukan ${statements.length} statement`,
  );

  const db = await PGlite.create();
  for (const statement of statements) await db.query(statement);
  return db;
}

test('skema quiet_push_queue dari migrasi dan dari ensureNeonSchema identik', async () => {
  const [a, b] = [await fromMigrations(), await fromRuntimeBlock()];
  try {
    const [fromFile, fromCode] = [await columnsOf(a), await columnsOf(b)];
    assert.ok(fromFile.length > 0, 'migrasi harus membuat tabel quiet_push_queue');
    assert.equal(
      fromCode,
      fromFile,
      'DDL di ensureNeonSchema() menyimpang dari db/migrations/0004-quiet-push-queue.sql',
    );
  } finally {
    await a.close();
    await b.close();
  }
});

test('indeks wajib ada di kedua sisi', async () => {
  for (const [label, db] of [
    ['migrasi', await fromMigrations()],
    ['runtime', await fromRuntimeBlock()],
  ] as const) {
    try {
      const { rows } = await db.query<{ indexname: string }>(
        "select indexname from pg_indexes where tablename = 'quiet_push_queue'",
      );
      const names = rows.map((r) => r.indexname);
      assert.ok(
        names.includes('quiet_push_queue_key_idx'),
        `(${label}) indeks unik (penerima, tag) wajib ada — tanpa itu upsert gagal`,
      );
      assert.ok(names.includes('quiet_push_queue_due_idx'), `(${label}) indeks jatuh tempo wajib ada`);
    } finally {
      await db.close();
    }
  }
});
