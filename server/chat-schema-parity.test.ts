/**
 * Menjaga DDL chat di dua tempat tetap sama.
 *
 * Repo ini punya kebiasaan buruk: `db/schema.sql` menyimpang dari
 * `ensureNeonSchema()` di server/store.ts (audit F-1). Skema chat sengaja
 * punya dua salinan — berkas migrasi (sumber yang diuji) dan blok saat start
 * (agar lingkungan baru tidak perlu langkah manual) — jadi penyimpangan harus
 * ditangkap otomatis, bukan ditemukan saat produksi.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Nama tabel + kolom dari information_schema, bentuk yang bisa dibandingkan. */
async function schemaOf(db: PGlite) {
  const { rows } = await db.query<{ table_name: string; column_name: string; data_type: string }>(
    `select table_name, column_name, data_type
       from information_schema.columns
      where table_schema = 'public'
        and table_name in ('conversations', 'conversation_members', 'chat_messages')
      order by table_name, column_name`,
  );
  return rows.map((r) => `${r.table_name}.${r.column_name}:${r.data_type}`).join('\n');
}

/** Terapkan seluruh berkas migrasi. */
async function fromMigrations() {
  const dir = path.join(root, 'db', 'migrations');
  const db = await PGlite.create();
  const { readdirSync } = await import('node:fs');
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.sql') && !n.endsWith('.down.sql')).sort()) {
    await db.exec(readFileSync(path.join(dir, name), 'utf8'));
  }
  return db;
}

/**
 * Jalankan blok DDL dari server/store.ts. Blok itu memakai template literal
 * multi-baris, jadi dibaca langsung dari sumbernya agar test ini gagal bila
 * salah satu sisi berubah.
 */
async function fromRuntimeBlock() {
  const source = readFileSync(path.join(root, 'server', 'store.ts'), 'utf8');
  const start = source.indexOf('async function ensureChatSchema(');
  assert.ok(start >= 0, 'blok ensureChatSchema harus ada di server/store.ts');
  const end = source.indexOf('\nasync function getReadySql(', start);
  const body = source.slice(start, end < 0 ? undefined : end);

  const statements = [...body.matchAll(/sql\.query\(\s*(`[^`]*`|'[^']*')/g)].map((m) =>
    m[1].startsWith('`') ? m[1].slice(1, -1) : m[1].slice(1, -1),
  );
  assert.ok(statements.length >= 8, `harus menemukan DDL di blok runtime, ditemukan ${statements.length}`);

  const db = await PGlite.create();
  for (const statement of statements) await db.query(statement);
  return db;
}

test('skema chat dari migrasi dan dari blok runtime identik', async () => {
  const [a, b] = [await fromMigrations(), await fromRuntimeBlock()];
  try {
    const [fromFile, fromCode] = [await schemaOf(a), await schemaOf(b)];
    assert.ok(fromFile.length > 0, 'skema migrasi tidak boleh kosong');
    assert.equal(fromCode, fromFile, 'blok runtime di server/store.ts menyimpang dari db/migrations/0002-chat.sql');
  } finally {
    await a.close();
    await b.close();
  }
});

test('indeks unik idempotensi ada di kedua sisi', async () => {
  for (const [label, db] of [
    ['migrasi', await fromMigrations()],
    ['runtime', await fromRuntimeBlock()],
  ] as const) {
    try {
      const { rows } = await db.query<{ indexname: string }>(
        "select indexname from pg_indexes where tablename = 'chat_messages'",
      );
      const names = rows.map((r) => r.indexname);
      assert.ok(names.includes('chat_messages_client_id_idx'), `(${label}) indeks idempotensi wajib ada`);
      assert.ok(names.includes('chat_messages_conversation_created_idx'), `(${label}) indeks paginasi wajib ada`);
    } finally {
      await db.close();
    }
  }
});
