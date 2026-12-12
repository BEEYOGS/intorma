/**
 * Eksekusi nyata berkas migrasi terhadap Postgres asli (PGlite/WASM).
 *
 * Sebelum ini, `server/migrations.test.ts` hanya memeriksa invarian statis
 * karena tidak ada Postgres di mesin pengembangan. Berkas ini menutup celah
 * itu: SQL-nya benar-benar dijalankan, dua kali (idempoten), dan data lama
 * dipastikan tidak terhapus.
 *
 * PGlite adalah devDependency; tidak ikut ke produksi.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'db', 'migrations');
const baselineName = '0001-baseline-skema.sql';
const downName = '0001-baseline-skema.down.sql';

async function freshDb(): Promise<PGlite> {
  return PGlite.create();
}

test('baseline dieksekusi Postgres dan idempoten', async () => {
  const db = await freshDb();
  const baseline = readFileSync(path.join(dir, baselineName), 'utf8');
  try {
    await db.exec(baseline);
    // Idempoten: menjalankan kedua kali tidak boleh melempar.
    await db.exec(baseline);

    const { rows } = await db.query<{ table_name: string }>(
      "select table_name from information_schema.tables where table_schema = 'public' order by table_name",
    );
    const tables = rows.map((r) => r.table_name);

    for (const required of [
      'orders',
      'customers',
      'admin_accounts',
      'order_messages',
      'order_proofs',
      'push_subscriptions',
      'schema_migrations',
    ]) {
      assert.ok(tables.includes(required), `tabel ${required} harus dibuat`);
    }
    assert.equal(tables.filter((t) => t === 'schema_migrations').length, 1);
    assert.ok(tables.length >= 20, `baseline harus membuat 20+ tabel, ditemukan ${tables.length}`);
  } finally {
    await db.close();
  }
});

test('kolom yang dipakai aplikasi benar-benar ada', async () => {
  const db = await freshDb();
  try {
    await db.exec(readFileSync(path.join(dir, baselineName), 'utf8'));

    async function columns(table: string) {
      const { rows } = await db.query<{ column_name: string }>(
        'select column_name from information_schema.columns where table_name = $1',
        [table],
      );
      return rows.map((r) => r.column_name);
    }

    const orders = await columns('orders');
    for (const col of ['code', 'name', 'wa', 'brief', 'status', 'created_at']) {
      assert.ok(orders.includes(col), `orders.${col} wajib ada`);
    }

    const messages = await columns('order_messages');
    for (const col of ['order_code', 'studio', 'body', 'read_at', 'created_at']) {
      assert.ok(messages.includes(col), `order_messages.${col} wajib ada`);
    }

    const subscriptions = await columns('push_subscriptions');
    for (const col of ['role', 'wa', 'endpoint', 'p256dh', 'auth']) {
      assert.ok(subscriptions.includes(col), `push_subscriptions.${col} wajib ada`);
    }
  } finally {
    await db.close();
  }
});

test('menjalankan baseline ulang tidak menghapus data', async () => {
  const db = await freshDb();
  const baseline = readFileSync(path.join(dir, baselineName), 'utf8');
  try {
    await db.exec(baseline);
    await db.query(
      "insert into orders (code, name, wa, brief) values ('INT-TEST001','Uji','6281234567890','brief')",
    );
    await db.exec(baseline);

    const { rows } = await db.query<{ n: number }>('select count(*)::int as n from orders');
    assert.equal(rows[0].n, 1, 'baseline tidak boleh menghapus data');
  } finally {
    await db.close();
  }
});

test('rollback 0001 melepas catatan versi tanpa menghapus tabel', async () => {
  const db = await freshDb();
  try {
    await db.exec(readFileSync(path.join(dir, baselineName), 'utf8'));
    await db.query(
      "insert into schema_migrations (version, checksum, applied_by) values ('0001','uji','test')",
    );
    await db.exec(readFileSync(path.join(dir, downName), 'utf8'));

    const { rows } = await db.query<{ n: number }>(
      "select count(*)::int as n from schema_migrations where version = '0001'",
    );
    assert.equal(rows[0].n, 0, 'catatan versi harus terlepas');

    const { rows: t } = await db.query<{ n: number }>(
      "select count(*)::int as n from information_schema.tables where table_schema='public' and table_name='orders'",
    );
    assert.equal(t[0].n, 1, 'tabel orders harus tetap ada');
  } finally {
    await db.close();
  }
});

test('setiap berkas migrasi dapat dieksekusi berurutan', async () => {
  const ups = readdirSync(dir).filter((n) => n.endsWith('.sql') && !n.endsWith('.down.sql')).sort();
  const db = await freshDb();
  try {
    for (const name of ups) {
      await db.exec(readFileSync(path.join(dir, name), 'utf8'));
    }
    const { rows } = await db.query<{ n: number }>(
      "select count(*)::int as n from information_schema.tables where table_schema='public'",
    );
    assert.ok(rows[0].n >= 20, `migrasi berurutan harus menghasilkan skema, ditemukan ${rows[0].n} tabel`);
  } finally {
    await db.close();
  }
});
